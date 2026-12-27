"use strict";
/* Server-side accounts and wallets. The wallet here is the source of
   truth for online play. Stored as a JSON file, no dependencies. */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const START_COINS = 100;

function createStore(file){
    let data = { accounts: {} };
    try{
        if(fs.existsSync(file)) data = JSON.parse(fs.readFileSync(file, "utf8"));
    }catch(e){ console.error("accounts file unreadable, starting empty:", e.message); }
    if(!data.accounts) data.accounts = {};

    let saveT = null;
    function save(){                       // debounced write, atomic rename
        clearTimeout(saveT);
        saveT = setTimeout(() => {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            const tmp = file + ".tmp";
            fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
            fs.renameSync(tmp, file);
        }, 200);
    }

    const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString("hex");

    return {
        register(id, pw){
            id = String(id || "").trim().toUpperCase();
            if(!/^[A-Z0-9]{3,16}$/.test(id)) return { ok: false, error: "ID must be 3-16 letters or numbers." };
            if(typeof pw !== "string" || pw.length < 4 || pw.length > 32) return { ok: false, error: "Password must be 4-32 characters." };
            if(data.accounts[id]) return { ok: false, error: "That ID is already taken." };
            const salt = crypto.randomBytes(16).toString("hex");
            data.accounts[id] = { salt, pw: hash(pw, salt), coins: START_COINS, bestWave: 0, bestScore: 0, matches: 0 };
            save();
            return { ok: true };
        },
        login(id, pw){
            id = String(id || "").trim().toUpperCase();
            const a = data.accounts[id];
            if(!a || typeof pw !== "string") return { ok: false, error: "Wrong ID or password." };
            const h = hash(pw, a.salt);
            const same = crypto.timingSafeEqual(Buffer.from(h, "hex"), Buffer.from(a.pw, "hex"));
            return same ? { ok: true, id, coins: a.coins } : { ok: false, error: "Wrong ID or password." };
        },
        coins(id){ return data.accounts[id] ? data.accounts[id].coins : 0; },
        // Only the match settlement calls this. Clients never send a coin amount.
        credit(id, amount, wave, kills = 0){
            const a = data.accounts[id]; if(!a) return 0;
            a.coins += Math.max(0, Math.floor(amount));
            a.matches++;
            if(wave > a.bestWave) a.bestWave = wave;
            a.bestScore = Math.max(a.bestScore || 0, Math.floor(kills) || 0);
            save();
            return a.coins;
        },
        // public leaderboard: no coins, no passwords
        board(){
            return Object.entries(data.accounts)
                .map(([id, a]) => ({ id, bestScore: a.bestScore || 0, bestWave: a.bestWave || 0 }))
                .sort((x, y) => y.bestScore - x.bestScore || y.bestWave - x.bestWave)
                .slice(0, 200);
        },
        flush(){ /* tests call this to force a write */
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, JSON.stringify(data, null, 2));
        }
    };
}

module.exports = { createStore, START_COINS };
