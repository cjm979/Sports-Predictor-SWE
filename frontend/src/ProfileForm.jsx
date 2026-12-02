import { useState } from "react";


function ProfileForm({ user, onSaved }) {
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submitProfile(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const response = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to update profile");
      }

      onSaved(data.user);
    } catch (profileError) {
      setError(profileError.message || "Unable to update profile");
    } finally {
      setSaving(false);
    }
  }

  function resetProfile() {
    setUsername(user.username);
    setEmail(user.email);
    setError("");
  }

  /* ######################### Profile Fields ######################### */

  return (
    <form className="profile-form" onSubmit={submitProfile}>
      <div className="profile-fields">
        <label htmlFor="profile-username">
          Username
          <input
            id="profile-username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </label>
        <label htmlFor="profile-email">
          Email
          <input
            id="profile-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
      </div>

      {error && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}

      <div className="profile-actions">
        <button className="secondary-button" type="button" onClick={resetProfile} disabled={saving}>
          Reset
        </button>
        <button className="profile-save" type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save profile"}
        </button>
      </div>
    </form>
  );
}


export default ProfileForm;
