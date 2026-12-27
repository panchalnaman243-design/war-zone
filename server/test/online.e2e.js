"use strict";
// Run: node server/test/online.e2e.js   (starts its own server on a free port)
const { spawn } = require("child_process");
const path = require("path");
const os = require("os");
const fs = require("fs");
const assert = require("assert");

const PORT = 3100 + Math.floor(Math.random() * 500);
const DATA = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wz-")), "accounts.json");
const srv = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    env: { ...process.env, PORT: String(PORT), WZ_DATA: DATA }, stdio: ["ignore", "pipe", "pipe"]
});
let srvErr = ""; srv.stderr.on("data", d => srvErr += d);

function client(name){
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    const inbox = []; const waiters = [];
    ws.onmessage = e => {
        const m = JSON.parse(e.data); inbox.push(m);
        for(let i = waiters.length - 1; i >= 0; i--){
            if(waiters[i].pred(m)){ waiters[i].res(m); waiters.splice(i, 1); }
        }
    };
    const c = {
        name, ws, inbox,
        send: o => ws.send(JSON.stringify(o)),
        next: (pred, ms = 8000) => new Promise((res, rej) => {
            const hit = inbox.find(pred); if(hit) return res(hit);
            const t = setTimeout(() => rej(new Error(name + " timed out. last messages: " + inbox.slice(-4).map(x => x.type + (x.message ? ":" + x.message : "")).join(", "))), ms);
            waiters.push({ pred, res: m => { clearTimeout(t); res(m); } });
        }),
        ready: () => new Promise(r => ws.readyState === 1 ? r() : ws.addEventListener("open", r))
    };
    return c;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    await sleep(600);
    const a = client("A"), b = client("B");
    await a.ready(); await b.ready();
    await a.next(m => m.type === "HELLO");

    // accounts: register, then reject a wrong password
    a.send({ type: "REGISTER", id: "alice", pw: "pass1234" });
    await a.next(m => m.type === "REGISTERED" || m.type === "ERROR");
    b.send({ type: "REGISTER", id: "bob", pw: "pass5678" });
    await b.next(m => m.type === "REGISTERED" || m.type === "ERROR");
    b.send({ type: "REGISTER", id: "bob", pw: "pass5678" });
    assert.strictEqual((await b.next(m => m.type === "ERROR")).message, "That ID is already taken.");
    a.send({ type: "LOGIN", id: "ALICE", pw: "wrong" });
    assert.strictEqual((await a.next(m => m.type === "ERROR" && /Wrong/.test(m.message))).type, "ERROR");

    // login, create, join
    a.send({ type: "LOGIN", id: "ALICE", pw: "pass1234" });
    const authA = await a.next(m => m.type === "AUTHED");
    assert.strictEqual(authA.coins, 100, "new accounts start with 100 coins");
    b.send({ type: "LOGIN", id: "bob", pw: "pass5678" });
    await b.next(m => m.type === "AUTHED");

    a.send({ type: "CREATE_ROOM", character: "soldier", skin: "" });
    const joinedA = await a.next(m => m.type === "JOINED");
    assert.strictEqual(joinedA.host, true);
    const code = joinedA.code;
    b.send({ type: "JOIN_ROOM", code: code.toLowerCase(), character: "cowboy" });
    await b.next(m => m.type === "JOINED");
    const lobby = await a.next(m => m.type === "LOBBY" && m.players.length === 2);
    assert(lobby.players.some(p => p.character === "cowboy"), "lobby shows the other player's character");

    // a second join from the same account is refused
    const c = client("A2"); await c.ready();
    c.send({ type: "LOGIN", id: "alice", pw: "pass1234" }); await c.next(m => m.type === "AUTHED");
    c.send({ type: "JOIN_ROOM", code });
    assert.strictEqual((await c.next(m => m.type === "ERROR")).message, "You are already in this room.");

    // only the host can start
    b.send({ type: "START" });
    await sleep(150);
    assert(!b.inbox.some(m => m.type === "MATCH_START"), "non-host cannot start");
    a.send({ type: "START" });
    await a.next(m => m.type === "MATCH_START");
    await b.next(m => m.type === "MATCH_START");

    // both play: aim at the nearest zombie from the server's state and fire
    function bot(cl){
        let last = null;
        return setInterval(() => {
            const st = [...cl.inbox].reverse().find(m => m.type === "STATE");
            if(!st) return;
            last = st.s;
            const me = st.s.players.find(p => p.id === cl.playerId);
            if(!me || !me.alive) return;
            cl.send({ type: "MOVE", x: me.x + 4, y: me.y });
            let best = null, bd = Infinity;
            for(const z of st.s.zombies){ const d = Math.hypot(z.x - me.x, z.y - me.y); if(d < bd){ bd = d; best = z; } }
            const angle = best ? Math.atan2(best.y - 30 - (me.y - 60), best.x - me.x) : 0;
            cl.send({ type: "FIRE", angle });
        }, 120);
    }
    a.playerId = a.inbox.find(m => m.type === "JOINED").playerId;
    b.playerId = b.inbox.find(m => m.type === "JOINED").playerId;
    const ta = bot(a), tb = bot(b);

    // alice plays 20 seconds, then leaves: she must be paid out right away
    await sleep(20000);
    a.send({ type: "LEAVE" });
    clearInterval(ta);
    const leftA = await a.next(m => m.type === "MATCH_OVER" && m.left === true, 3000);
    assert(leftA.wave >= 1);
    assert.strictEqual(leftA.result.wallet, 100 + leftA.result.coins, "leaver is paid out on leaving");
    // bob stops playing and dies to the zombies: the match settles for him
    clearInterval(tb);
    const over = await b.next(m => m.type === "MATCH_OVER" && m.left !== true, 90000);
    assert(over.wave >= 1);
    assert(over.result.wallet === 100 + over.result.coins, "bob's wallet = start + earned, server-side");
    assert(over.wave >= leftA.wave, "match wave never goes backwards");
    console.log("alice left at wave", leftA.wave, "paid", leftA.result.coins, "| bob's match over at wave", over.wave, "kills", over.result.kills, "wallet", over.result.wallet);

    // stats persist to the account file
    await sleep(400);
    const stored = JSON.parse(fs.readFileSync(DATA, "utf8")).accounts.ALICE;
    assert.strictEqual(stored.coins, leftA.result.wallet, "alice's coins saved to her account");

    // a client cannot set its own coin amount
    a.send({ type: "SET_COINS", coins: 999999 });
    await sleep(300);
    const stored2 = JSON.parse(fs.readFileSync(DATA, "utf8")).accounts.ALICE;
    assert.strictEqual(stored2.coins, leftA.result.wallet, "client coin messages are ignored");

    a.ws.close(); b.ws.close(); c.ws.close();
    console.log("ONLINE E2E PASSED");
    srv.kill();
    process.exit(0);
})().catch(e => {
    console.error("E2E FAILED:", e.message);
    if(srvErr) console.error("server stderr:", srvErr);
    srv.kill(); process.exit(1);
});
