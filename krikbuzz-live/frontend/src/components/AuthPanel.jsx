import { useState } from "react";
import { useAuth } from "../context/AuthContext";

export default function AuthPanel() {
  const { user, login, signup, logout } = useAuth();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return (
    <div className="user-pill">
      <span>{user.name} <small>({user.role})</small></span>
      <button className="button button-ghost" onClick={logout}>Log out</button>
    </div>
  );

  async function submit(e) {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      if (mode === "login") await login({ email: form.email, password: form.password });
      else await signup(form);
    } catch (err) {
      setError(err.response?.data?.message || "Could not authenticate. Check the backend.");
    } finally { setBusy(false); }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <div className="auth-switch">
        <button type="button" className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Login</button>
        <button type="button" className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>Sign up</button>
      </div>
      {mode === "signup" && <input required placeholder="Your name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />}
      <input required type="email" placeholder="Email address" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
      <input required minLength="8" type="password" placeholder="Password (8+ characters)" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button button-primary" disabled={busy}>{busy ? "Please wait..." : mode === "login" ? "Log in" : "Create fan account"}</button>
    </form>
  );
}
