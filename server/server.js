"use strict";
/* =========================================================
   WAR ZONE  -  online co-op server
   ---------------------------------------------------------
   Run:   node server/server.js            (port 3000, or PORT=...)
   Needs: nothing installed (Node 18+; uses built-in crypto/http)

   The server is authoritative:
   - It runs every zombie, bullet and kill (server/coop-sim.js).
   - It owns the wallet (server/accounts.js). Clients never send
     a coin amount; coins are only credited at match end.
   - Clients send only: MOVE {x,y} and FIRE {angle}.
========================================================= */
const http = require("http");
const path = require("path");
const crypto = require("crypto");
const WS = require("./ws.js");
const Sim = require("./coop-sim.js");
const { createStore } = require("./accounts.js");

const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = process.env.WZ_DATA || path.join(__dirname, "data", "accounts.json");
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // no look-alikes
const RATE_PER_SEC = 60;
const IDLE_MS = 30000;
const ROOM_CLOSE_MS = 15000;

const store = createStore(DATA_FILE);
const rooms = new Map();          // code -> room (room.conns: playerId -> connection)
const conns = new Set();

const newCode = () => {
    let c; do{
        c = ""; for(let i = 0; i < 6; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    }while(rooms.has(c));
    return c;
};

function sendLobby(room){
    const players = [...room.players.values()].map(p => ({ id: p.id, name: p.name, character: p.character, skin: p.skin }));
    for(const c of room.conns.values()){
        c.send({ type: "LOBBY", code: room.code, host: room.host, players });
    }
}

function leaveRoom(conn){
    const room = conn.room;
    if(!room) return;
    // leaving mid-match: pay out what this player earned so far, once
    if(room.phase === "playing" && !room.settled && room.rewards.has(conn.acct)){
        const coins = room.rewards.get(conn.acct);
        const wallet = store.credit(conn.acct, coins, room.wave, room.kills.get(conn.acct) || 0);
        room.rewards.delete(conn.acct);
        conn.send({ type: "MATCH_OVER", wave: room.wave, left: true,
                    result: { coins: Math.floor(coins), wallet, kills: room.kills.get(conn.acct) || 0 } });
    }
    room.conns.delete(conn.playerId);
    Sim.removePlayer(room, conn.playerId);
    conn.room = null; conn.playerId = null;
    if(room.conns.size === 0){ rooms.delete(room.code); return; }
    if(room.host === conn.acct){
        room.host = [...room.players.values()][0].accountId;
    }
    if(room.phase === "lobby") sendLobby(room);
}

function joinRoom(conn, room, m){
    if([...room.players.values()].some(p => p.accountId === conn.acct)){
        return conn.send({ type: "ERROR", message: "You are already in this room." });
    }
    const playerId = crypto.randomBytes(6).toString("hex");
    const r = Sim.addPlayer(room, { id: playerId, accountId: conn.acct, name: conn.acct,
                                    character: m.character, skin: m.skin });
    if(!r.ok) return conn.send({ type: "ERROR", message: r.error });
    conn.room = room; conn.playerId = playerId;
    room.conns.set(playerId, conn);
    conn.send({ type: "JOINED", code: room.code, playerId, host: room.host === conn.acct });
    sendLobby(room);
}

function settle(room){
    room.settled = true;
    const results = {};
    for(const [acc, coins] of room.rewards){
        const wallet = store.credit(acc, coins, room.wave, room.kills.get(acc) || 0);
        results[acc] = { coins: Math.floor(coins), wallet, kills: room.kills.get(acc) || 0 };
    }
    for(const c of room.conns.values()){
        c.send({ type: "MATCH_OVER", wave: room.wave,
                 result: results[c.acct] || { coins: 0, wallet: store.coins(c.acct), kills: 0 } });
    }
    room.closeAt = Date.now() + ROOM_CLOSE_MS;
}

function handle(conn, raw){
    const now = Date.now();
    conn.lastSeen = now;
    if(now - conn.rateStart > 1000){ conn.rateStart = now; conn.rateCount = 0; }
    if(++conn.rateCount > RATE_PER_SEC) return;

    let m;
    try{ m = JSON.parse(raw); }catch(e){ return conn.send({ type: "ERROR", message: "Bad message." }); }
    if(!m || typeof m.type !== "string") return;

    switch(m.type){
        case "PING": return conn.send({ type: "PONG" });

        case "REGISTER": {
            const r = store.register(m.id, m.pw);
            return r.ok ? conn.send({ type: "REGISTERED" }) : conn.send({ type: "ERROR", message: r.error });
        }
        case "LOGIN": {
            if(conn.acct) return;
            const r = store.login(m.id, m.pw);
            if(!r.ok) return conn.send({ type: "ERROR", message: r.error });
            conn.acct = r.id;
            return conn.send({ type: "AUTHED", id: r.id, coins: r.coins });
        }
        case "CREATE_ROOM": {
            if(!conn.acct || conn.room) return;
            const room = Sim.createRoom(newCode());
            room.host = conn.acct; room.conns = new Map(); room.settled = false;
            rooms.set(room.code, room);
            return joinRoom(conn, room, m);
        }
        case "JOIN_ROOM": {
            if(!conn.acct || conn.room) return;
            const room = rooms.get(String(m.code || "").trim().toUpperCase());
            if(!room) return conn.send({ type: "ERROR", message: "Room not found." });
            if(room.phase !== "lobby") return conn.send({ type: "ERROR", message: "That match has already started." });
            return joinRoom(conn, room, m);
        }
        case "START": {
            const room = conn.room;
            if(!room || room.host !== conn.acct) return;
            if(!Sim.startMatch(room)) return conn.send({ type: "ERROR", message: "Cannot start yet." });
            for(const c of room.conns.values()) c.send({ type: "MATCH_START" });
            return;
        }
        case "MOVE": {
            if(conn.room && conn.playerId) Sim.moveTo(conn.room, conn.playerId, m.x, m.y);
            return;
        }
        case "FIRE": {
            if(conn.room && conn.playerId) Sim.fire(conn.room, conn.playerId, m.angle);
            return;
        }
        case "LEADERBOARD": return conn.send({ type: "BOARD", rows: store.board() });
        case "LEAVE": return leaveRoom(conn);
        default: return;
    }
}

const httpServer = http.createServer((req, res) => {
    if(req.url === "/health"){
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true, rooms: rooms.size, connections: conns.size }));
    }
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("WAR ZONE online server is running. Connect to /ws");
});

WS.attach(httpServer, {
    path: "/ws",
    maxPayload: 4096,
    onConnection(conn){
        conn.acct = null; conn.room = null; conn.playerId = null;
        conn.lastSeen = Date.now(); conn.rateStart = Date.now(); conn.rateCount = 0;
        conns.add(conn);
        conn.onMessage = raw => { try{ handle(conn, raw); }catch(e){ console.error("handler:", e); } };
        conn.onClose = () => { conns.delete(conn); leaveRoom(conn); };
        conn.send({ type: "HELLO", version: 1 });
    }
});

// one loop: simulate, broadcast, settle, clean up
const TICK = Sim.TICK_MS;
let frame = 0;
const loop = setInterval(() => {
    frame++;
    for(const room of [...rooms.values()]){
        if(room.closeAt && Date.now() > room.closeAt){
            for(const c of room.conns.values()){ c.room = null; c.playerId = null; }
            rooms.delete(room.code);
            continue;
        }
        if(room.phase === "playing") Sim.step(room, TICK);
        if(room.phase === "over" && !room.settled) settle(room);
        if(room.phase === "playing" && frame % 2 === 0){
            const state = { type: "STATE", s: Sim.snapshot(room) };
            for(const c of room.conns.values()) c.send(state);
        }
    }
    if(frame % 200 === 0){
        for(const c of [...conns]){ if(Date.now() - c.lastSeen > IDLE_MS) c.close(); }
    }
}, TICK);
loop.unref();

if(require.main === module){
    httpServer.listen(PORT, () => console.log(`WAR ZONE online server on port ${PORT} (ws path /ws)`));
}

module.exports = { httpServer, rooms, store };
