// src/Login.jsx
import React, { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { login } from "../api";


function Login({ setToken, setRole }) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true; setBusy(true);
    setError(""); // clear previous error

    try {
      // FastAPI expects form-data for /auth/token
      const res = await login(username, password);

      const token = res.access_token;


      // Decode JWT to extract role
      const decoded = jwtDecode(token);
      const role = decoded?.role;
      if (!["teacher", "admin"].includes(role) || !Number.isFinite(decoded.exp) || decoded.exp * 1000 <= Date.now()) throw new Error("Invalid or expired login response.");
      localStorage.setItem("token", token);

      // Update App state
      setToken(token);
      setRole(role);

      // Redirect based on role
      if (role === "teacher") {
        navigate("/teacher");
      } else if (role === "admin") {
        navigate("/admin");
      } else {
        navigate("/login");
      }
    } catch (err) {
      console.error("❌ Login error:", err);

      // ✅ Improved error handling: show backend message if available
      const msg =
        err.message || err.response?.data?.detail ||
        err.response?.data?.msg ||
        "❌ Invalid username or password";
      setError(msg);
    } finally { pending.current = false; setBusy(false); }
  }

  return (
    <main className="auth-page">
      <h2>Login</h2>
      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="login-username">Username</label>
          <input
            id="login-username"
            disabled={busy}
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
        </div>
        <div>
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            disabled={busy}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>
        <button type="submit" disabled={busy}>{busy ? "Signing in…" : "Login"}</button>
      </form>

      {error && <p role="alert" style={{ color: "red" }}>{error}</p>}

      <p>
        Don’t have an account? <Link to="/signup">Sign up here</Link>
      </p>
    </main>
  );
}

export default Login;
