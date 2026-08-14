import { useEffect, useState } from "react";
import { api, connectWallet, shortAddress } from "./api.js";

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
  const [plans, setPlans] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [activePlanId, setActivePlanId] = useState("starter");

  useEffect(() => {
    api
      .plans()
      .then((data) => setPlans(data.plans))
      .catch(() => setPlans([]));
  }, []);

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
    <div className="dashboard">
      <header className="dash-header">
        <div className="dash-user">
          <div className="avatar">{initials}</div>
          <div>
            <h1>Hi, {user.name.split(" ")[0]} 👋</h1>
            <p className="subtitle">{user.email}</p>
          </div>
        </div>
        <button className="btn secondary compact" onClick={logout} disabled={busy}>
          {busy ? "Signing out…" : "Sign out"}
        </button>
      </header>

      <section className="plans">
        <div className="plans-heading">
          <h2>Choose your plan</h2>
          <p className="subtitle">
            AI-powered market research & on-chain analytics. Cancel anytime.
          </p>
        </div>

        <div className="plans-grid">
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              isActive={plan.id === activePlanId}
              onSelect={() => plan.priceUsd > 0 && setSelectedPlan(plan)}
            />
          ))}
        </div>
      </section>

      {selectedPlan && (
        <SubscriptionModal
          plan={selectedPlan}
          onClose={() => setSelectedPlan(null)}
          onSuccess={() => setActivePlanId(selectedPlan.id)}
        />
      )}
    </div>
  );
}

function PlanCard({ plan, isActive, onSelect }) {
  const isFree = plan.priceUsd === 0;
  return (
    <div className={`plan-card${plan.highlighted ? " highlighted" : ""}`}>
      {plan.highlighted && <div className="plan-badge">Most popular</div>}
      <h3>{plan.name}</h3>
      <p className="plan-tagline">{plan.tagline}</p>
      <div className="plan-price">
        {isFree ? (
          <span className="amount">Free</span>
        ) : (
          <>
            <span className="amount">${plan.priceUsd}</span>
            <span className="per">/{plan.period}</span>
          </>
        )}
      </div>
      <ul className="plan-features">
        {plan.features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      {isActive ? (
        <button className="btn ghost" disabled>
          Current plan
        </button>
      ) : isFree ? (
        <button className="btn ghost" disabled>
          Included
        </button>
      ) : (
        <button
          className={`btn ${plan.highlighted ? "primary" : "secondary"}`}
          onClick={onSelect}
        >
          Subscribe
        </button>
      )}
    </div>
  );
}

const STEPS = ["Referral", "Wallet", "Payment"];

function SubscriptionModal({ plan, onClose, onSuccess }) {
  const [step, setStep] = useState(0);
  const [referralInput, setReferralInput] = useState("");
  const [referral, setReferral] = useState(null); // { code, discountPercent, label }
  const [referralError, setReferralError] = useState("");
  const [checkingCode, setCheckingCode] = useState(false);
  const [wallet, setWallet] = useState(null); // { address, provider }
  const [walletError, setWalletError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [receipt, setReceipt] = useState(null);

  const discountPercent = referral?.discountPercent ?? 0;
  const finalPrice = Math.round(plan.priceUsd * (1 - discountPercent / 100) * 100) / 100;

  const applyReferral = async () => {
    setReferralError("");
    if (!referralInput.trim()) return;
    setCheckingCode(true);
    try {
      const data = await api.validateReferral(referralInput.trim());
      setReferral({
        code: data.code,
        discountPercent: data.discountPercent,
        label: data.label,
      });
    } catch (err) {
      setReferral(null);
      setReferralError(err.message);
    } finally {
      setCheckingCode(false);
    }
  };

  const doConnectWallet = async () => {
    setWalletError("");
    setConnecting(true);
    try {
      const w = await connectWallet();
      setWallet(w);
    } catch (err) {
      setWalletError(err.message);
    } finally {
      setConnecting(false);
    }
  };

  const pay = async () => {
    setPayError("");
    setPaying(true);
    try {
      const data = await api.checkout({
        planId: plan.id,
        referralCode: referral?.code ?? null,
        walletAddress: wallet.address,
      });
      setReceipt(data.subscription);
      onSuccess?.();
      setStep(3);
    } catch (err) {
      setPayError(err.message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        {step < 3 && (
          <>
            <div className="modal-head">
              <h2>Subscribe to {plan.name}</h2>
              <p className="subtitle">
                {STEPS[step] === "Referral" && "Step 1 · Apply a referral code (optional)"}
                {STEPS[step] === "Wallet" && "Step 2 · Connect your wallet"}
                {STEPS[step] === "Payment" && "Step 3 · Review & pay"}
              </p>
            </div>

            <div className="stepper">
              {STEPS.map((label, i) => (
                <div
                  key={label}
                  className={`step${i === step ? " current" : ""}${i < step ? " done" : ""}`}
                >
                  <span className="step-dot">{i < step ? "✓" : i + 1}</span>
                  <span className="step-label">{label}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {step === 0 && (
          <div className="modal-body">
            <label className="field">
              <span>Referral code</span>
              <div className="inline-input">
                <input
                  type="text"
                  value={referralInput}
                  placeholder="e.g. WELCOME10"
                  onChange={(e) => {
                    setReferralInput(e.target.value.toUpperCase());
                    setReferralError("");
                  }}
                  disabled={!!referral}
                />
                {referral ? (
                  <button
                    className="btn ghost compact"
                    onClick={() => {
                      setReferral(null);
                      setReferralInput("");
                    }}
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    className="btn secondary compact"
                    onClick={applyReferral}
                    disabled={checkingCode || !referralInput.trim()}
                  >
                    {checkingCode ? "Checking…" : "Apply"}
                  </button>
                )}
              </div>
            </label>

            {referralError && (
              <div className="error" role="alert">
                {referralError}
              </div>
            )}
            {referral && (
              <div className="success-chip">
                🎉 {referral.discountPercent}% discount applied
                {referral.label ? ` (${referral.label})` : ""}
              </div>
            )}

            <button className="btn primary full" onClick={() => setStep(1)}>
              {referral ? "Continue" : "Continue without a code"}
            </button>
          </div>
        )}

        {step === 1 && (
          <div className="modal-body">
            {wallet ? (
              <div className="wallet-connected">
                <div className="wallet-icon">👛</div>
                <div>
                  <strong>Wallet connected</strong>
                  <div className="mono">{shortAddress(wallet.address)}</div>
                  <div className="muted-note">
                    {wallet.provider === "injected"
                      ? "Connected via browser wallet"
                      : "Simulated wallet (no extension detected)"}
                  </div>
                </div>
              </div>
            ) : (
              <p className="subtitle center">
                Connect a wallet to pay for your subscription on-chain (USDC).
              </p>
            )}

            {walletError && (
              <div className="error" role="alert">
                {walletError}
              </div>
            )}

            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setStep(0)}>
                Back
              </button>
              {wallet ? (
                <button className="btn primary" onClick={() => setStep(2)}>
                  Continue
                </button>
              ) : (
                <button className="btn primary" onClick={doConnectWallet} disabled={connecting}>
                  {connecting ? "Connecting…" : "Connect wallet"}
                </button>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="modal-body">
            <div className="summary">
              <div className="summary-row">
                <span>{plan.name} plan</span>
                <span>${plan.priceUsd.toFixed(2)}</span>
              </div>
              {discountPercent > 0 && (
                <div className="summary-row discount">
                  <span>Referral discount ({referral.code})</span>
                  <span>−${(plan.priceUsd - finalPrice).toFixed(2)}</span>
                </div>
              )}
              <div className="summary-row total">
                <span>Total due</span>
                <span>${finalPrice.toFixed(2)} USDC</span>
              </div>
              <div className="summary-row wallet-line">
                <span>Paying from</span>
                <span className="mono">{shortAddress(wallet.address)}</span>
              </div>
            </div>

            {payError && (
              <div className="error" role="alert">
                {payError}
              </div>
            )}

            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setStep(1)} disabled={paying}>
                Back
              </button>
              <button className="btn primary" onClick={pay} disabled={paying}>
                {paying ? "Confirming…" : `Pay $${finalPrice.toFixed(2)}`}
              </button>
            </div>
          </div>
        )}

        {step === 3 && receipt && (
          <div className="modal-body success-view">
            <div className="success-mark">✓</div>
            <h2>You're subscribed!</h2>
            <p className="subtitle center">
              Welcome to {plan.name}. Your payment was confirmed on-chain.
            </p>
            <div className="summary">
              <div className="summary-row">
                <span>Plan</span>
                <strong>{plan.name}</strong>
              </div>
              <div className="summary-row">
                <span>Paid</span>
                <strong>${receipt.finalPriceUsd.toFixed(2)} USDC</strong>
              </div>
              {receipt.referralCode && (
                <div className="summary-row">
                  <span>Referral</span>
                  <strong>
                    {receipt.referralCode} (−{receipt.discountPercent}%)
                  </strong>
                </div>
              )}
              <div className="summary-row">
                <span>Tx hash</span>
                <span className="mono">{shortAddress(receipt.txHash)}</span>
              </div>
            </div>
            <button className="btn primary full" onClick={onClose}>
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
