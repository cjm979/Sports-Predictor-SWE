import { useEffect, useState } from "react";


export default function useKickoffTime(games) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const updateTime = () => setNow(Date.now());
    const nextKickoff = Math.min(...games
      .map((game) => Date.parse(game.starts_at))
      .filter((startsAt) => startsAt > now));
    const timer = Number.isFinite(nextKickoff)
      ? setTimeout(updateTime, Math.min(Math.max(nextKickoff - Date.now(), 0), 2147483647))
      : undefined;

    window.addEventListener("focus", updateTime);
    document.addEventListener("visibilitychange", updateTime);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", updateTime);
      document.removeEventListener("visibilitychange", updateTime);
    };
  }, [games, now]);

  return now;
}
