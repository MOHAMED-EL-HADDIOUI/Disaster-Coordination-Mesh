import { useEffect, useState } from 'react';

// One ticking clock for any time-derived UI (TTL countdowns, "last observed"
// freshness). Owners who need a live value call this instead of spawning their
// own interval; the tick re-renders the page at most once per second.
export function useSimClock(running = true, stepMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), stepMs);
    return () => clearInterval(t);
  }, [running, stepMs]);
  return now;
}
