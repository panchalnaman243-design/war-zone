"use strict";
/* Minimal RFC 6455 WebSocket server, no dependencies.
   Text frames only (JSON). Handles masking, fragmentation-free frames,
   ping/pong and close. Rejects oversized frames. */
const crypto = require("crypto");

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

function acceptKey(key){
    return crypto.createHash("sha1").update(key + GUID).digest("base64");
}

function encodeFrame(opcode, payload){
    const len = payload.length;
    let header;
    if(len < 126){
        header = Buffer.from([0x80 | opcode, len]);
    }else if(len < 65536){
        header = Buffer.alloc(4); header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(len, 2);
    }else{
        header = Buffer.alloc(10); header[0] = 0x80 | opcode; header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2);
    }
    return Buffer.concat([header, payload]);
}

/* Connection wrapper around an upgraded socket */
class Connection {
    constructor(socket, { maxPayload = 4096, onMessage, onClose }){
        this.socket = socket; this.maxPayload = maxPayload;
        this.onMessage = onMessage; this.onClose = onClose;
        this.buf = Buffer.alloc(0); this.closed = false; this.alive = true;
        socket.on("data", chunk => this._data(chunk));
        socket.on("error", () => this._close());
        socket.on("close", () => this._close());
    }
    send(obj){
        if(this.closed) return;
        this.socket.write(encodeFrame(0x1, Buffer.from(JSON.stringify(obj))));
    }
    close(){ this._close(); }
    _close(){
        if(this.closed) return;
        this.closed = true;
        try{ this.socket.destroy(); }catch(e){}
        this.onClose && this.onClose();
    }
    _data(chunk){
        this.alive = true;
        this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
        while(true){
            if(this.buf.length < 2) return;
            const b0 = this.buf[0], b1 = this.buf[1];
            const opcode = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
            let len = b1 & 0x7f, off = 2;
            if(len === 126){ if(this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
            else if(len === 127){ if(this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
            if(len > this.maxPayload){ this._close(); return; }
            if(masked){ if(this.buf.length < off + 4) return; }
            const maskOff = off; if(masked) off += 4;
            if(this.buf.length < off + len) return;
            let payload = Buffer.from(this.buf.subarray(off, off + len));
            if(masked){
                const mask = this.buf.subarray(maskOff, maskOff + 4);
                for(let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
            }
            this.buf = this.buf.subarray(off + len);
            if(opcode === 0x1){ this.onMessage && this.onMessage(payload.toString("utf8")); }
            else if(opcode === 0x9){ this.socket.write(encodeFrame(0xa, payload)); }
            else if(opcode === 0xa){ /* pong */ }
            else if(opcode === 0x8){ this.socket.write(encodeFrame(0x8, Buffer.alloc(0))); this._close(); return; }
            // binary and continuation frames are ignored: the game only speaks JSON text
        }
    }
}

/* Attach WebSocket upgrade handling to an http server */
function attach(httpServer, { path = "/ws", maxPayload = 4096, onConnection }){
    httpServer.on("upgrade", (req, socket) => {
        const key = req.headers["sec-websocket-key"];
        if(!key || req.url.split("?")[0] !== path){ socket.destroy(); return; }
        socket.write(
            "HTTP/1.1 101 Switching Protocols\r\n" +
            "Upgrade: websocket\r\nConnection: Upgrade\r\n" +
            "Sec-WebSocket-Accept: " + acceptKey(key) + "\r\n\r\n");
        socket.setNoDelay(true);
        const conn = new Connection(socket, { maxPayload, onMessage: null, onClose: null });
        onConnection(conn);
    });
}

module.exports = { attach, acceptKey, encodeFrame, Connection };
