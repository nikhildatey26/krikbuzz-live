import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";

export function useLiveMatch(matchId = "demo") {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [connection, setConnection] = useState("connecting");
  const lastSeq = useRef(0);

  const load = useCallback(async () => {
    const { data } = await api.get(`/api/matches/${matchId}/balls?since=${lastSeq.current}`);
    for (const ball of data.balls) {
      if (ball.seq > lastSeq.current) {
        lastSeq.current = ball.seq;
        setBalls(prev => [...prev.slice(-39), ball]);
      }
    }
    const matches = await api.get("/api/matches");
    setMatch(matches.data.find(item => item.matchId === matchId) || null);
  }, [matchId]);

  useEffect(() => {
    let socket;
    let retryTimer;
    let stopped = false;
    let retry = 1000;

    async function connect() {
      try { await load(); } catch { /* displayed via connection state */ }
      if (stopped) return;
      const base = import.meta.env.VITE_WS_URL || "ws://localhost:5000";
      socket = new WebSocket(`${base}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeq.current}`);
      socket.onopen = () => { retry = 1000; setConnection("live"); };
      socket.onmessage = event => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === "ball" && message.seq > lastSeq.current) {
            lastSeq.current = message.seq;
            setBalls(prev => [...prev.slice(-39), message]);
            setMatch(current => current ? {
              ...current,
              runs: current.runs + message.runs,
              wickets: current.wickets + (message.wicket ? 1 : 0),
              legalBalls: current.legalBalls + (message.isLegal ? 1 : 0),
              seq: message.seq
            } : current);
          }
          if (message.type === "chat") {
            window.dispatchEvent(new CustomEvent("krikbuzz-chat", { detail: message.message }));
          }
        } catch { /* ignore malformed frame */ }
      };
      socket.onclose = () => {
        setConnection("reconnecting");
        if (!stopped) {
          retryTimer = setTimeout(connect, retry);
          retry = Math.min(retry * 2, 10000);
        }
      };
      socket.onerror = () => socket.close();
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      socket?.close();
    };
  }, [load, matchId]);

  return { match, balls, connection, refresh: load };
}
