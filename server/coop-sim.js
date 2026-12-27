/* =========================================================
   WAR ZONE  -  co-op wave simulation (server authority)
   ---------------------------------------------------------
   Pure logic, no network and no dependencies, so it can be
   tested with `node server/test/coop-sim.test.js`.

   The server owns every zombie, bullet and kill. Clients only
   send "fire at angle" and "move to x,y". Kill credit and wave
   rewards are decided here, never by a client.

   World units are abstract: x 0..WORLD.w, y 0..WORLD.h.
========================================================= */
"use strict";

const WORLD = { w: 1000, h: 600 };
const TICK_MS = 50;                       // server step size
const PLAYER_REACH = 46;                  // zombies must be this close to bite
const WAVE_BREAK_MS = 900;                // pause between waves
const MAX_PLAYERS = 8;
const MAX_STEP = 16;                      // max distance a player may move per move message

const WEAPON = { damage: 30, fireDelayMs: 260, mag: 12, reloadMs: 1400, speed: 26 };
const ZOMBIE = { hp: 60, speed: 1.1, dmg: 7, atkCdMs: 750, hitR: 26 };
const REWARD_PER_WAVE = 10;
const KILL_REWARD = 0.5;                   // coins per zombie kill, credited to its killer
const BOSS_REWARD = 50;                   // coins per boss kill, credited to its killer

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function createRoom(code){
    return {
        code, phase: "lobby", wave: 0, need: 0, spawned: 0, killsWave: 0,
        spawnT: 0, breakT: 0, bossWave: false,
        players: new Map(), zombies: [], bullets: [], tick: 0,
        rewards: new Map(),                 // accountId -> coins earned in this room
        kills: new Map()                    // accountId -> kills in this room
    };
}

function addPlayer(room, { id, accountId, name, character, skin }){
    if(room.players.size >= MAX_PLAYERS) return { ok: false, error: "Room is full." };
    if(room.phase === "over") return { ok: false, error: "Match is over." };
    const p = {
        id, accountId, name: String(name || "Player").slice(0, 16),
        character: String(character || "civilian").slice(0, 16), skin: String(skin || "").slice(0, 32),
        x: 120 + room.players.size * 40, y: WORLD.h * .62,
        hp: 100, alive: true, ammo: WEAPON.mag, reloadT: 0, cooldownT: 0, facing: 1
    };
    room.players.set(id, p);
    if(!room.rewards.has(accountId)) room.rewards.set(accountId, 0);
    if(!room.kills.has(accountId)) room.kills.set(accountId, 0);
    return { ok: true, player: p };
}

function removePlayer(room, id){
    room.players.delete(id);
}

function startMatch(room){
    if(room.phase !== "lobby" || room.players.size === 0) return false;
    room.phase = "playing";
    beginWave(room, 1);
    return true;
}

function beginWave(room, n){
    room.wave = n;
    const alive = aliveCount(room);
    // more players = more zombies, so co-op is not easier per person
    room.need = Math.round((4 + n * 2) * (1 + (alive - 1) * .5));
    room.killsWave = 0; room.spawned = 0; room.spawnT = 500;
    room.bossWave = n % 5 === 0;
    if(room.bossWave) spawnBoss(room);
}

/* every 5th wave: one big boss, scaled by how many players are alive */
function spawnBoss(room){
    const hp = (500 + room.wave * 60) * (1 + (aliveCount(room) - 1) * .5);
    room.zombies.push({ id: 900000 + room.wave, x: -80, y: WORLD.h * .6, hp, maxhp: hp,
        atkCd: 0, dying: false, owner: null, boss: true, dmg: 22, speed: .75, r: 44 });
}

const aliveCount = room => [...room.players.values()].filter(p => p.alive).length;

function nearestAlive(room, z){
    let best = null, bd = Infinity;
    for(const p of room.players.values()){
        if(!p.alive) continue;
        const d = Math.hypot(p.x - z.x, (p.y - z.y) * 1.5);
        if(d < bd){ bd = d; best = p; }
    }
    return best;
}

/* player input: move to a point (clamped to the arena) */
function moveTo(room, id, x, y){
    const p = room.players.get(id);
    if(!p || !p.alive || room.phase !== "playing") return;
    const tx = clamp(Number(x) || 0, 0, WORLD.w), ty = clamp(Number(y) || 0, WORLD.h * .3, WORLD.h);
    p.x += clamp(tx - p.x, -MAX_STEP, MAX_STEP);
    p.y += clamp(ty - p.y, -MAX_STEP, MAX_STEP);
    p.facing = tx >= p.x ? 1 : -1;
}

/* player input: fire one shot at an angle (radians) */
function fire(room, id, angle){
    const p = room.players.get(id);
    if(!p || !p.alive || room.phase !== "playing") return false;
    if(p.reloadT > 0 || p.cooldownT > 0) return false;
    if(p.ammo <= 0){ p.reloadT = WEAPON.reloadMs; return false; }
    const a = Number.isFinite(angle) ? angle : 0;
    p.ammo--; p.cooldownT = WEAPON.fireDelayMs;
    room.bullets.push({
        x: p.x, y: p.y - 60, vx: Math.cos(a) * WEAPON.speed, vy: Math.sin(a) * WEAPON.speed,
        dmg: WEAPON.damage, owner: p.accountId, life: 0
    });
    return true;
}

function spawnZombie(room){
    const hp = ZOMBIE.hp * (1 + room.wave * .08);
    room.zombies.push({ id: room.spawned + room.wave * 1000, x: -40, y: WORLD.h * (.35 + Math.random() * .6),
                        hp, maxhp: hp, atkCd: 0, dying: false, owner: null });
    room.spawned++;
}

function credit(room, accountId, coins){
    if(!accountId) return;
    room.rewards.set(accountId, (room.rewards.get(accountId) || 0) + coins);
}

function killZombie(room, z, ownerAccount){
    z.dying = true;
    room.killsWave++;
    credit(room, ownerAccount, z.boss ? BOSS_REWARD : KILL_REWARD);
    if(ownerAccount) room.kills.set(ownerAccount, (room.kills.get(ownerAccount) || 0) + 1);
}

/* advance the simulation by dtMs (call every TICK_MS) */
function step(room, dtMs = TICK_MS){
    if(room.phase !== "playing") return;
    room.tick++;

    for(const p of room.players.values()){
        if(!p.alive) continue;
        p.cooldownT = Math.max(0, p.cooldownT - dtMs);
        if(p.reloadT > 0){ p.reloadT -= dtMs; if(p.reloadT <= 0){ p.reloadT = 0; p.ammo = WEAPON.mag; } }
    }

    // spawning
    if(room.spawned < room.need){
        room.spawnT -= dtMs;
        const liveZ = room.zombies.filter(z => !z.dying).length;
        if(room.spawnT <= 0 && liveZ < 36){
            room.spawnT = Math.max(260, 900 - room.wave * 45);
            spawnZombie(room);
        }
    }

    // zombies move and bite
    for(const z of room.zombies){
        if(z.dying) continue;
        const p = nearestAlive(room, z);
        if(!p) continue;
        z.atkCd = Math.max(0, z.atkCd - dtMs);
        const dx = p.x - z.x, dy = (p.y - z.y) * 1.5, d = Math.hypot(dx, dy);
        if(d > PLAYER_REACH){
            const sp = (z.speed || 1) * ZOMBIE.speed * (1 + room.wave * .03) * dtMs / 16.667;
            z.x += dx / d * sp; z.y += clamp(p.y - z.y, -sp * .8, sp * .8);
        }else if(z.atkCd <= 0){
            z.atkCd = ZOMBIE.atkCdMs;
            p.hp -= z.dmg || ZOMBIE.dmg;
            if(p.hp <= 0){ p.hp = 0; p.alive = false; }
        }
    }

    // bullets
    for(const b of room.bullets){
        b.x += b.vx * dtMs / 16.667; b.y += b.vy * dtMs / 16.667; b.life += dtMs;
        if(b.hit) continue;
        for(const z of room.zombies){
            if(z.dying) continue;
            if(Math.hypot(b.x - z.x, (b.y - (z.y - 30)) * 1.4) < (z.r || ZOMBIE.hitR)){
                b.hit = true;
                z.hp -= b.dmg;
                if(z.hp <= 0){ killZombie(room, z, b.owner); }
                break;
            }
        }
    }
    room.bullets = room.bullets.filter(b => !b.hit && b.life < 2500 && b.x > -60 && b.x < WORLD.w + 60);
    room.zombies = room.zombies.filter(z => !z.dying || (z.deadT = (z.deadT || 0) + dtMs) < 900);

    // wave flow
    if(room.killsWave >= room.need && room.zombies.every(z => z.dying)){
        room.breakT += dtMs;
        if(room.breakT >= WAVE_BREAK_MS){
            room.breakT = 0;
            // everyone still standing gets the wave reward
            for(const p of room.players.values()) if(p.alive) credit(room, p.accountId, REWARD_PER_WAVE);
            room.zombies = [];
            beginWave(room, room.wave + 1);
        }
    }

    if(aliveCount(room) === 0){ endMatch(room); }
}

function endMatch(room){
    if(room.phase === "over") return;
    room.phase = "over";
    room.zombies = []; room.bullets = [];
}

/* what a client should see (no hidden state) */
function snapshot(room){
    return {
        phase: room.phase, wave: room.wave, need: room.need, killsWave: room.killsWave,
        players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, character: p.character, skin: p.skin, x: p.x, y: p.y, hp: p.hp, alive: p.alive, ammo: p.ammo, facing: p.facing })),
        zombies: room.zombies.filter(z => !z.dying).map(z => ({ id: z.id, type: z.boss ? "boss" : "normal", x: z.x, y: z.y, hp: z.hp, maxhp: z.maxhp })),
        bullets: room.bullets.map(b => ({ x: b.x, y: b.y, a: Math.atan2(b.vy, b.vx) }))
    };
}

module.exports = {
    WORLD, TICK_MS, MAX_PLAYERS, MAX_STEP, BOSS_REWARD, KILL_REWARD, WEAPON, ZOMBIE, REWARD_PER_WAVE,
    createRoom, addPlayer, removePlayer, startMatch, moveTo, fire, step, snapshot, aliveCount, endMatch
};
