import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";

function overs(legalBalls = 0) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export default function MatchCentre({ match, balls, connection, refresh }) {
  const { user } = useAuth();
  const [bucket, setBucket] = useState("6-10");
  const [predictionMessage, setPredictionMessage] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [chat, setChat] = useState([]);
  const [chatText, setChatText] = useState("");
  const [chatError, setChatError] = useState("");
  const [leaderboard, setLeaderboard] = useState([]);

  async function loadSideData() {
    try {
      const [chatRes, boardRes] = await Promise.all([
        api.get("/api/matches/demo/chat"),
        api.get("/api/matches/demo/leaderboard")
      ]);
      setChat(chatRes.data.messages || []);
      setLeaderboard(boardRes.data.leaderboard || []);
    } catch { /* main match remains usable */ }
  }

  useEffect(() => { loadSideData(); }, []);

  useEffect(() => {
    const handler = event => setChat(prev => [...prev.slice(-49), event.detail]);
    window.addEventListener("krikbuzz-chat", handler);
    return () => window.removeEventListener("krikbuzz-chat", handler);
  }, []);

  async function predict() {
    if (!user) return setPredictionMessage("Log in to make a prediction.");
    if (!match) return;
    try {
      await api.post("/api/matches/demo/predictions", {
        innings: match.innings, over: Math.floor(match.legalBalls / 6), bucket
      });
      setPredictionMessage("Prediction saved for the next over!");
    } catch (err) {
      setPredictionMessage(err.response?.data?.message || "Prediction failed");
    }
  }

  async function ask(e) {
    e.preventDefault(); setAnswer("Thinking...");
    try {
      const { data } = await api.post("/api/matches/demo/ask", { question });
      setAnswer(data.answer);
    } catch (err) { setAnswer(err.response?.data?.message || "Could not answer right now."); }
  }

  async function sendChat(e) {
    e.preventDefault(); setChatError("");
    if (!user) return setChatError("Log in to chat.");
    try {
      await api.post("/api/matches/demo/chat", { text: chatText });
      setChatText("");
      loadSideData();
    } catch (err) { setChatError(err.response?.data?.message || "Message failed"); }
  }

  async function simulate() {
    try { await api.post("/api/matches/demo/simulate"); await refresh(); }
    catch (err) { setPredictionMessage(err.response?.data?.message || "Admin action failed"); }
  }

  if (!match) return <section className="panel loading">Loading demo match… If this stays here, check the backend and MongoDB connection.</section>;

  return (
    <div className="content-grid">
      <main className="main-column">
        <section className="score-card panel">
          <div className="section-top">
            <span className="live-dot">● LIVE MATCH</span>
            <span className={`connection ${connection}`}>{connection}</span>
          </div>
          <p className="eyebrow">DEMO MATCH · INNINGS {match.innings}</p>
          <div className="teams-score">
            <div><span className="team-flag">🇮🇳</span><strong>{match.team1}</strong></div>
            <div className="score">{match.runs}<span>/{match.wickets}</span></div>
            <div className="overs">({overs(match.legalBalls)} overs)</div>
            <div className="vs">VS</div>
            <div><span className="team-flag">🇦🇺</span><strong>{match.team2}</strong></div>
          </div>
          <div className="score-stats">
            <div><span>Run rate</span><strong>{match.runRate ?? (match.legalBalls ? (match.runs / (match.legalBalls / 6)).toFixed(2) : "0.00")}</strong></div>
            <div><span>Legal balls</span><strong>{match.legalBalls}</strong></div>
            <div><span>Ball sequence</span><strong>#{match.seq}</strong></div>
          </div>
          {user?.role === "admin" && <button className="button button-outline" onClick={simulate}>Admin: simulate one ball</button>}
        </section>

        <section className="panel">
          <div className="panel-heading"><div><p className="eyebrow">LIVE FEED</p><h2>Ball-by-ball commentary</h2></div><span className="muted">Newest first</span></div>
          <div className="ball-list">
            {[...balls].reverse().map(ball => (
              <article className="ball-row" key={ball.seq}>
                <span className="ball-number">{ball.over}.{ball.ballInOver} <small>#{ball.seq}</small></span>
                <span className={`run-chip ${ball.wicket ? "wicket" : ball.batRuns >= 4 ? "boundary" : ""}`}>{ball.wicket ? "W" : ball.runs}</span>
                <div className="ball-copy">
                  <strong>{ball.wicket ? "Wicket!" : ball.extraType ? ball.extraType : `${ball.runs} run${ball.runs === 1 ? "" : "s"}`}</strong>
                  <p>{ball.commentary || `${ball.batsman} faces ${ball.bowler}`}</p>
                </div>
              </article>
            ))}
            {!balls.length && <p className="muted">Waiting for the first delivery…</p>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading"><div><p className="eyebrow">FAN GAME</p><h2>Predict the next over</h2></div></div>
          <p className="muted">Choose the total runs bucket before the over begins. Correct: 10 points · Adjacent: 3 points.</p>
          <div className="bucket-row">
            {["0-5", "6-10", "11+"].map(item => <button key={item} className={`bucket ${bucket === item ? "selected" : ""}`} onClick={() => setBucket(item)}>{item}</button>)}
          </div>
          <button className="button button-primary" onClick={predict}>Submit prediction</button>
          {predictionMessage && <p className="helper" role="status">{predictionMessage}</p>}
        </section>

        <section className="panel">
          <div className="panel-heading"><div><p className="eyebrow">AI ASSISTANT</p><h2>Ask the match</h2></div><span className="ai-tag">✦ GEMINI</span></div>
          <form className="inline-form" onSubmit={ask}>
            <input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Who is the top scorer?" required />
            <button className="button button-primary">Ask</button>
          </form>
          {answer && <p className="answer-box" aria-live="polite">{answer}</p>}
        </section>
      </main>

      <aside className="side-column">
        <section className="panel">
          <div className="panel-heading"><div><p className="eyebrow">COMMUNITY</p><h2>Fan chat</h2></div><span className="live-dot">LIVE</span></div>
          <div className="chat-list" aria-live="polite">
            {chat.map((message, index) => <div className="chat-message" key={message.id || `${message.createdAt}-${index}`}><strong>{message.name}</strong><p>{message.text}</p></div>)}
            {!chat.length && <p className="muted">Be the first to chat.</p>}
          </div>
          <form className="chat-form" onSubmit={sendChat}>
            <input value={chatText} onChange={e => setChatText(e.target.value)} maxLength="500" placeholder="Say something…" />
            <button className="button button-primary">Send</button>
          </form>
          {chatError && <p className="error">{chatError}</p>}
        </section>
        <section className="panel">
          <div className="panel-heading"><div><p className="eyebrow">TOP FANS</p><h2>Leaderboard</h2></div><span>🏆</span></div>
          {leaderboard.length ? leaderboard.map((item, index) => <div className="leader-row" key={item.userId}><span className="rank">{index + 1}</span><strong>{item.name}</strong><b>{item.points} pts</b></div>) : <p className="muted">Predictions will appear here after they are scored.</p>}
        </section>
      </aside>
    </div>
  );
}
