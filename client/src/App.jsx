import { useEffect, useState } from "react";
import { api } from "./api.js";

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .me()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="page">
        <div className="spinner" aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className="page">
      {user ? (
        <Dashboard user={user} onLogout={() => setUser(null)} />
      ) : (
        <AuthCard onAuthed={setUser} />
      )}
    </div>
  );
}

function AuthCard({ onAuthed }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isLogin = mode === "login";

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = isLogin
        ? await api.login({ email: form.email, password: form.password })
        : await api.register(form);
      onAuthed(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div className="brand">
        <div className="brand-mark">🔐</div>
        <h1>{isLogin ? "Welcome back" : "Create your account"}</h1>
        <p className="subtitle">
          {isLogin
            ? "Sign in to continue to your dashboard."
            : "Join us — it only takes a moment."}
        </p>
      </div>

      <form onSubmit={submit} className="form">
        {!isLogin && (
          <label className="field">
            <span>Name</span>
            <input
              type="text"
              value={form.name}
              onChange={update("name")}
              placeholder="Ada Lovelace"
              autoComplete="name"
              required
            />
          </label>
        )}

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            value={form.email}
            onChange={update("email")}
            placeholder="you@example.com"
            autoComplete="email"
            required
          />
        </label>

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={form.password}
            onChange={update("password")}
            placeholder={isLogin ? "Your password" : "At least 8 characters"}
            autoComplete={isLogin ? "current-password" : "new-password"}
            required
          />
        </label>

        {error && <div className="error" role="alert">{error}</div>}

        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? "Please wait…" : isLogin ? "Sign in" : "Create account"}
        </button>
      </form>

      <p className="switch">
        {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
        <button
          type="button"
          className="link"
          onClick={() => {
            setMode(isLogin ? "register" : "login");
            setError("");
          }}
        >
          {isLogin ? "Sign up" : "Sign in"}
        </button>
      </p>
    </div>
  );
}

function Dashboard({ user, onLogout }) {
  const [busy, setBusy] = useState(false);

  const logout = async () => {
    setBusy(true);
    try {
      await api.logout();
      onLogout();
    } finally {
      setBusy(false);
    }
  };

  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="card">
      <div className="avatar">{initials}</div>
      <h1>Hi, {user.name.split(" ")[0]} 👋</h1>
      <p className="subtitle">You are signed in.</p>

      <div className="details">
        <div className="detail-row">
          <span>Name</span>
          <strong>{user.name}</strong>
        </div>
        <div className="detail-row">
          <span>Email</span>
          <strong>{user.email}</strong>
        </div>
        <div className="detail-row">
          <span>Member since</span>
          <strong>{user.createdAt}</strong>
        </div>
      </div>

      <button className="btn secondary" onClick={logout} disabled={busy}>
        {busy ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
