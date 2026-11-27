import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Headphones } from "lucide-react";
import { ApiError } from "../api/client";
import { ErrorBanner } from "../components/FeedbackStates";
import { useAuth } from "../context/AuthContext";

const DEMO_USERS = [
  { label: "Customer (Alice)", email: "alice@example.com", pass: "Customer123!" },
  { label: "Support Agent (Priya)", email: "agent@shopassist.com", pass: "Agent123!" },
  { label: "Admin (Rohan)", email: "admin@shopassist.com", pass: "Admin123!" },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submitCredentials(targetEmail: string, targetPass: string) {
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(targetEmail, targetPass);
      navigate(user.role === "customer" ? "/dashboard" : "/support");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
      return;
    }
    void submitCredentials(email, password);
  }

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", marginBottom: "1rem" }}>
          <span className="brand-badge">
            <Headphones size={18} />
          </span>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.3rem" }}>Sign in to ShopAssist</h1>
            <div className="muted">AI E-Commerce Customer Support & Refunds</div>
          </div>
        </div>

        <ErrorBanner message={error} />

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              className="input"
              placeholder="alice@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              className="input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div style={{ marginTop: "1.15rem", paddingTop: "1rem", borderTop: "1px solid var(--border)" }}>
          <div className="muted" style={{ marginBottom: "0.5rem", fontWeight: 600 }}>
            Quick Demo Accounts
          </div>
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            {DEMO_USERS.map((demo) => (
              <button
                key={demo.email}
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={submitting}
                onClick={() => {
                  setEmail(demo.email);
                  setPassword(demo.pass);
                  void submitCredentials(demo.email, demo.pass);
                }}
              >
                {demo.label}
              </button>
            ))}
          </div>
        </div>

        <p className="muted" style={{ marginTop: "1rem", textAlign: "center", marginBottom: 0 }}>
          New customer?{" "}
          <Link to="/register" style={{ color: "var(--primary)", fontWeight: 600 }}>
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
