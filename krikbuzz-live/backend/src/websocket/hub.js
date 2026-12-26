import { WebSocketServer, WebSocket } from "ws";
import { URL } from "node:url";
import Ball from "../models/Ball.js";

let wss;

function send(client, payload) {
  if (client.readyState !== WebSocket.OPEN) return false;
  if (client.bufferedAmount > 1_000_000) {
    client.close(1013, "Client too slow");
    return false;
  }
  client.send(JSON.stringify(payload));
  return true;
}

export function broadcastBall(ball) {
  if (!wss) return;
  for (const client of wss.clients) {
    if (client.matchId !== ball.matchId || client.readyState !== WebSocket.OPEN) continue;
    if (client.replaying) {
      client.pending.set(ball.seq, ball);
    } else if (ball.seq > client.lastSeq) {
      if (send(client, { type: "ball", ...ball })) client.lastSeq = ball.seq;
    }
  }
}

export function broadcastChat(message) {
  if (!wss) return;
  for (const client of wss.clients) {
    if (client.matchId === message.matchId) send(client, { type: "chat", message });
  }
}

export function initWebSocket(server) {
  wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
  server.on("upgrade", (request, socket, head) => {
    let url;
    try {
      url = new URL(request.url, `http://${request.headers.host}`);
    } catch {
      socket.destroy();
      return;
    }
    if (url.pathname !== "/ws") return socket.destroy();
    const matchId = url.searchParams.get("matchId");
    const sinceRaw = url.searchParams.get("since");
    const since = Number(sinceRaw);
    if (!matchId || sinceRaw === null || !Number.isSafeInteger(since) || since < 0) {
      return socket.destroy();
    }
    wss.handleUpgrade(request, socket, head, ws => {
      wss.emit("connection", ws, { matchId, since });
    });
  });

  wss.on("connection", async (client, { matchId, since }) => {
    client.matchId = matchId;
    client.lastSeq = since;
    client.replaying = true;
    client.pending = new Map();
    try {
      let cursor = since;
      // Bounded batches prevent loading an unbounded history into memory.
      while (client.readyState === WebSocket.OPEN) {
        const batch = await Ball.find({ matchId, seq: { $gt: cursor } })
          .sort({ seq: 1 }).limit(500).lean();
        if (!batch.length) break;
        for (const ball of batch) {
          if (client.readyState !== WebSocket.OPEN) return;
          if (ball.seq > client.lastSeq && send(client, { type: "ball", ...ball })) {
            client.lastSeq = ball.seq;
          }
          cursor = ball.seq;
        }
        if (batch.length < 500) break;
      }
      // Drain queued live events in order; repeat in case new events arrive while draining.
      while (client.readyState === WebSocket.OPEN && client.pending.size) {
        const pending = [...client.pending.values()].sort((a, b) => a.seq - b.seq);
        client.pending.clear();
        for (const ball of pending) {
          if (ball.seq > client.lastSeq && send(client, { type: "ball", ...ball })) {
            client.lastSeq = ball.seq;
          }
        }
      }
      client.replaying = false;
    } catch (error) {
      console.error("WebSocket replay failed:", error);
      client.close(1011, "Replay failed");
    }
  });
  console.log("WebSocket hub ready at /ws");
}
