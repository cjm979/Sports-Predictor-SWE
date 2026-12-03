import { useState } from "react";


const emptyForm = {
  username: "",
  email: "",
  password: "",
};


function RegisterForm() {
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function submitForm(event) {
    event.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create account");
      }

      setForm(emptyForm);
      setFeedback({
        type: "success",
        message: `Account created for ${data.user.username}.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        message: error.message || "Unable to create account",
      });
    } finally {
      setSubmitting(false);
    }
  }

  /* ######################### Register Fields ######################### */

  return (
    <form className="auth-form" onSubmit={submitForm}>
      <div>
        <h1>Create account</h1>
        <p>Set up an account to save your predictions.</p>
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
        Email
        <input
          name="email"
          type="email"
          value={form.email}
          onChange={updateField}
          autoComplete="email"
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
          autoComplete="new-password"
          required
        />
      </label>

      /* ######################### Register Button ######################### */

      <button type="submit" disabled={submitting}>
        {submitting ? "Creating account..." : "Create account"}
      </button>

      {feedback && (
        <p className={`feedback feedback--${feedback.type}`} aria-live="polite">
          {feedback.message}
        </p>
      )}
    </form>
  );
}


export default RegisterForm;
