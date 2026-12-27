#!/usr/bin/env node
/* Zero-dependency static server for local testing:  npm run dev  ->  http://localhost:8080 */
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "www"), port = Number(process.env.PORT) || 8080;
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json",
    ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };
http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if(p.endsWith("/")) p += "index.html";
    const file = path.join(root, path.normalize(p));
    if(!file.startsWith(root)){ res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
        if(err){ res.writeHead(404); return res.end("Not found"); }
        res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
        res.end(data);
    });
}).listen(port, () => console.log(`WAR ZONE dev server: http://localhost:${port}`));
