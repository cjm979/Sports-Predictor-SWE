import { useState } from "react";


const emptyForm = {
  username: "",
  password: "",
};


function LoginForm({ onLogin }) {
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function submitForm(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to log in");
      }

      setForm(emptyForm);
      onLogin(data.user);
    } catch (loginError) {
      setError(loginError.message || "Unable to log in");
    } finally {
      setSubmitting(false);
    }
  }

  /* ######################### Login Panel ######################### */

  return (
    <form className="auth-form" onSubmit={submitForm}>
      <div>
        <h1>Sign in</h1>
        <p>Enter your account details to continue.</p>
      </div>

      <label>
        Username
        <input
          name="username"
          value={form.username}
          onChange={updateField}
          autoComplete="username"
          required
        />
      </label>

      <label>
        Password
        <input
          name="password"
          type="password"
          value={form.password}
          onChange={updateField}
          autoComplete="current-password"
          required
        />
      </label>

      <button type="submit" disabled={submitting}>
        {submitting ? "Signing in..." : "Sign in"}
      </button>

      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}


export default LoginForm;
