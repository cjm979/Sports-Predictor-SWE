import { useEffect, useState } from "react";

import RegisterForm from "./RegisterForm.jsx";


const labels = {
  checking: "Checking backend...",
  connected: "Backend connected",
  unavailable: "Backend unavailable",
};


function App() {
  const [backendStatus, setBackendStatus] = useState("checking");

  useEffect(() => {
    fetch("/api/health")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend request failed");
        }
        return response.json();
      })
      .then((data) => {
        setBackendStatus(data.status === "ok" ? "connected" : "unavailable");
      })
      .catch(() => setBackendStatus("unavailable"));
  }, []);

  return (
    <main className="page">
      <section className="card">
        <p className="eyebrow">Sports Predictor</p>
        <h1>Make your picks. Track your results.</h1>
        <p className="intro">
          Browse upcoming games, submit predictions, and review your history.
        </p>
        <p className={`status status--${backendStatus}`}>
          <span aria-hidden="true" />
          {labels[backendStatus]}
        </p>
        <RegisterForm />
      </section>
    </main>
  );
}


export default App;
