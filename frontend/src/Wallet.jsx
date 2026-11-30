import { useRef, useState } from "react";
import { parseCents } from "./money.js";

export default function Wallet({ onDeposit }) {
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(null);

  async function addMoney(event) {
    event.preventDefault();
    const cents = parseCents(amount);
    if (!cents) {
      setError("Enter a positive dollar amount with up to two decimal places.");
      return;
    }
    requestId.current ??= Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount_cents: cents, request_id: requestId.current }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      onDeposit(data);
      setAmount("");
      requestId.current = null;
    } catch (problem) {
      setError(problem.message || "Unable to add funds.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="profile-form" onSubmit={addMoney}>
      <h2>Money</h2>
      <div className="profile-fields">
        <label>Amount to add ($)
          <input type="number" min="0.01" max="1000000" step="0.01" required
            value={amount} disabled={saving} onChange={(event) => {
              setAmount(event.target.value);
              requestId.current = null;
            }} />
        </label>
      </div>
      {error && <p className="feedback feedback--error" role="alert">{error}</p>}
      <div className="profile-actions">
        <button className="profile-save" disabled={saving}>
          {saving ? "Adding…" : "Add money"}
        </button>
      </div>
    </form>
  );
}
