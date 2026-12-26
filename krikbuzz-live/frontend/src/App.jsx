import { useLiveMatch } from "./hooks/useLiveMatch";
import { useAuth } from "./context/AuthContext";
import AuthPanel from "./components/AuthPanel";
import MatchCentre from "./components/MatchCentre";

export default function App() {
  const { match, balls, connection, refresh } = useLiveMatch("demo");
  const { user } = useAuth();

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">K</span><span>KRIK<span className="brand-accent">BUZZ</span><small>LIVE CRICKET CENTRE</small></span></a>
        <nav><a href="#live">Live match</a><a href="#predictions">Predictions</a><a href="#community">Community</a></nav>
        <AuthPanel />
      </header>
      <section className="hero">
        <div className="hero-copy"><span className="hero-kicker">THE GAME. EVERY BALL. LIVE.</span><h1>Cricket is better<br/><em>when we're together.</em></h1><p>Follow every delivery, back your prediction and talk cricket with fans.</p></div>
        <div className="hero-ball">🏏<span>LIVE</span></div>
      </section>
      <div className="page-wrap" id="live">
        <div className="page-title"><div><p className="eyebrow">MATCH CENTRE</p><h2>Today’s featured match</h2></div><span className="demo-label">● DEMO SIMULATION</span></div>
        <MatchCentre match={match} balls={balls} connection={connection} refresh={refresh}/>
      </div>
      <footer>© {new Date().getFullYear()} Krikbuzz Live · Built for cricket fans, ball by ball.</footer>
    </div>
  );
}
