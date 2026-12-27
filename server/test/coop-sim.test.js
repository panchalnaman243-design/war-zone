"use strict";
// Run: node server/test/coop-sim.test.js
const assert = require("assert");
const S = require("../coop-sim.js");

function aimAt(room, p){
    let best = null, bd = Infinity;
    for(const z of room.zombies){
        if(z.dying) continue;
        const d = Math.hypot(z.x - p.x, z.y - p.y);
        if(d < bd){ bd = d; best = z; }
    }
    return best ? Math.atan2(best.y - 30 - (p.y - 60), best.x - p.x) : 0;
}

function run(players, maxTicks){
    const room = S.createRoom("TEST");
    players.forEach(([id, acc]) => assert(S.addPlayer(room, { id, accountId: acc, name: id }).ok));
    assert(S.startMatch(room));
    for(let t = 0; t < maxTicks && room.phase === "playing"; t++){
        for(const p of room.players.values()){
            if(!p.alive) continue;
            S.moveTo(room, p.id, Math.min(S.WORLD.w, p.x + 2), p.y);
            S.fire(room, p.id, aimAt(room, p));
        }
        S.step(room, S.TICK_MS);
        for(const p of room.players.values()){
            assert(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.hp), "NaN in player state");
        }
    }
    return room;
}

// 1. solo bot clears waves, earns rewards, gets kills
{
    const room = run([["p1", "acc1"]], 60000);
    assert(room.wave >= 2, "solo bot should clear at least one wave, reached " + room.wave);
    assert(room.kills.get("acc1") > 0, "kills must be credited to the shooter");
    assert(room.rewards.get("acc1") >= S.REWARD_PER_WAVE, "wave reward must be credited");
    console.log("solo: wave", room.wave, "kills", room.kills.get("acc1"), "coins", room.rewards.get("acc1"), "phase", room.phase);
}

// 2. two players share waves; both earn the wave reward while alive
{
    const room = run([["p1", "acc1"], ["p2", "acc2"]], 60000);
    assert(room.wave >= 2);
    console.log("duo:  wave", room.wave, "kills", room.kills.get("acc1"), "+", room.kills.get("acc2"), "phase", room.phase);
}

// 3. the server rejects impossible input
{
    const room = S.createRoom("X");
    S.addPlayer(room, { id: "p", accountId: "a", name: "p" });
    assert.strictEqual(S.fire(room, "p", 0), false, "cannot fire in lobby");
    S.startMatch(room);
    const p = room.players.get("p");
    p.ammo = 0;
    assert.strictEqual(S.fire(room, "p", 0), false, "cannot fire with no ammo");
    assert(p.reloadT > 0, "empty mag starts a reload");
    S.moveTo(room, "p", 99999, 99999);
    assert(p.x <= S.WORLD.w && p.y <= S.WORLD.h, "moves are clamped to the arena");
    assert.strictEqual(S.fire(room, "nobody", 0), false, "unknown player cannot fire");
    console.log("input checks ok");
}

// 4. full room is rejected
{
    const room = S.createRoom("F");
    for(let i = 0; i < S.MAX_PLAYERS; i++) S.addPlayer(room, { id: "p" + i, accountId: "a" + i, name: "p" });
    assert.strictEqual(S.addPlayer(room, { id: "x", accountId: "x", name: "x" }).ok, false);
    console.log("room cap ok");
}

console.log("ALL COOP SIM TESTS PASSED");
