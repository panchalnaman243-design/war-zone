const http = require("http");
const WebSocket = require("ws");

const PORT = 3000;

const rooms = new Map();

const server = http.createServer((req, res) => {
    res.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8"
    });

    res.end("WAR ZONE Multiplayer Server is running!");
});

const wss = new WebSocket.Server({ server });

function makeRoomCode() {
    return Math.random()
        .toString(36)
        .substring(2, 8)
        .toUpperCase();
}

function send(ws, data) {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
    }
}

function broadcast(room, data, except = null) {
    room.players.forEach(player => {
        if (player.ws !== except) {
            send(player.ws, data);
        }
    });
}

function createPlayer(ws, name) {
    return {
        id: Math.random().toString(36).substring(2, 10),
        name: String(name || "Player").substring(0, 16),

        x: 300 + Math.random() * 500,
        y: 200 + Math.random() * 400,

        angle: 0,

        health: 100,
        score: 0,
        kills: 0,
        coins: 0,

        ws: ws
    };
}

function getPlayerData(player) {
    return {
        id: player.id,
        name: player.name,
        x: player.x,
        y: player.y,
        angle: player.angle,
        health: player.health,
        score: player.score,
        kills: player.kills,
        coins: player.coins
    };
}

wss.on("connection", ws => {

    console.log("New player connected.");

    ws.room = null;
    ws.player = null;

    send(ws, {
        type: "CONNECTED"
    });

    ws.on("message", message => {

        let data;

        try {
            data = JSON.parse(message.toString());
        } catch (error) {
            send(ws, {
                type: "ERROR",
                message: "Invalid data received."
            });

            return;
        }

        if (data.type === "CREATE_ROOM") {

            let code;

            do {
                code = makeRoomCode();
            } while (rooms.has(code));

            const room = {
                code: code,
                players: new Map()
            };

            const player = createPlayer(
                ws,
                data.name
            );

            room.players.set(
                player.id,
                player
            );

            rooms.set(
                code,
                room
            );

            ws.room = room;
            ws.player = player;

            send(ws, {
                type: "ROOM_CREATED",
                room: code,
                playerId: player.id
            });

            send(ws, {
                type: "PLAYERS",
                players: [...room.players.values()]
                    .map(getPlayerData)
            });

            console.log(
                "Room created:",
                code
            );

            return;
        }

        if (data.type === "JOIN_ROOM") {

            const code = String(
                data.room || ""
            ).trim().toUpperCase();

            const room = rooms.get(code);

            if (!room) {

                send(ws, {
                    type: "ERROR",
                    message: "Room not found."
                });

                return;
            }

            if (room.players.size >= 8) {

                send(ws, {
                    type: "ERROR",
                    message: "Room is full."
                });

                return;
            }

            const player = createPlayer(
                ws,
                data.name
            );

            room.players.set(
                player.id,
                player
            );

            ws.room = room;
            ws.player = player;

            send(ws, {
                type: "ROOM_JOINED",
                room: code,
                playerId: player.id
            });

            broadcast(
                room,
                {
                    type: "PLAYER_JOINED",
                    player: getPlayerData(player)
                },
                ws
            );

            send(ws, {
                type: "PLAYERS",
                players: [...room.players.values()]
                    .map(getPlayerData)
            });

            console.log(
                player.name,
                "joined room",
                code
            );

            return;
        }

        if (!ws.room || !ws.player) {
            return;
        }

        const room = ws.room;
        const player = ws.player;

        if (data.type === "PLAYER_UPDATE") {

            if (typeof data.x === "number") {
                player.x = data.x;
            }

            if (typeof data.y === "number") {
                player.y = data.y;
            }

            if (typeof data.angle === "number") {
                player.angle = data.angle;
            }

            broadcast(
                room,
                {
                    type: "PLAYER_UPDATE",
                    player: getPlayerData(player)
                },
                ws
            );

            return;
        }

        if (data.type === "SHOOT") {

            broadcast(
                room,
                {
                    type: "REMOTE_SHOOT",
                    playerId: player.id,
                    x: player.x,
                    y: player.y,
                    angle: player.angle
                }
            );

            return;
        }

        if (data.type === "SCORE") {

            const amount =
                Number(data.amount) || 0;

            player.score += amount;

            broadcast(
                room,
                {
                    type: "PLAYER_SCORE",
                    playerId: player.id,
                    score: player.score
                }
            );

            return;
        }

        if (data.type === "LEAVE_ROOM") {

            removePlayer(ws);

            return;
        }

    });

    ws.on("close", () => {

        console.log("Player disconnected.");

        removePlayer(ws);

    });

});


function removePlayer(ws) {

    const room = ws.room;
    const player = ws.player;

    if (!room || !player) {
        return;
    }

    room.players.delete(
        player.id
    );

    broadcast(
        room,
        {
            type: "PLAYER_LEFT",
            playerId: player.id
        }
    );

    console.log(
        player.name,
        "left room",
        room.code
    );

    if (room.players.size === 0) {

        rooms.delete(
            room.code
        );

        console.log(
            "Room deleted:",
            room.code
        );
    }

    ws.room = null;
    ws.player = null;
}


server.listen(PORT, () => {

    console.log("");
    console.log("==============================");
    console.log("      WAR ZONE SERVER");
    console.log("==============================");
    console.log(
        "Server: http://localhost:" + PORT
    );
    console.log(
        "WebSocket: ws://localhost:" + PORT
    );
    console.log("==============================");
    console.log("");

});