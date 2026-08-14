async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    credentials: "include",
    headers: { "content-type": "application/json" },
    ...options,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    // no body
  }

  if (!res.ok) {
    throw new Error(data?.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  me: () => request("/me"),
  register: (payload) =>
    request("/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) =>
    request("/login", { method: "POST", body: JSON.stringify(payload) }),
  logout: () => request("/logout", { method: "POST" }),
  plans: () => request("/plans"),
  validateReferral: (code) =>
    request("/referral/validate", { method: "POST", body: JSON.stringify({ code }) }),
  checkout: (payload) =>
    request("/subscription/checkout", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

// Connect a browser wallet (EIP-1193 / window.ethereum) when available,
// otherwise fall back to a deterministic simulated address so the flow is
// fully demoable without a wallet extension installed.
export async function connectWallet() {
  const eth = typeof window !== "undefined" ? window.ethereum : undefined;
  if (eth?.request) {
    try {
      const accounts = await eth.request({ method: "eth_requestAccounts" });
      if (accounts?.[0]) {
        return { address: accounts[0], provider: "injected" };
      }
    } catch (err) {
      throw new Error(
        err?.code === 4001
          ? "Wallet connection was rejected."
          : err?.message ?? "Could not connect to your wallet.",
      );
    }
  }

  // Simulated wallet: random but valid-looking checksum-free address.
  const hex = Array.from({ length: 40 }, () =>
    Math.floor(Math.random() * 16).toString(16),
  ).join("");
  return { address: `0x${hex}`, provider: "simulated" };
}

export function shortAddress(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}
