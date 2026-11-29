import { useEffect, useState } from "react";
import { parseSnapshot, type CoachSnapshot } from "./snapshot";

export type CoachStatus = "connecting" | "open" | "offline";

export interface CoachState {
  status: CoachStatus;
  snapshot: CoachSnapshot | null;
}

/** The coach's event stream at `url` (Caddy serves it at /coach/events on the Pi). EventSource reconnects by itself. */
export function useCoach(url = "/coach/events"): CoachState {
  const [state, setState] = useState<CoachState>({ status: "connecting", snapshot: null });
  useEffect(() => {
    const source = new EventSource(url);
    source.onopen = () => setState((s) => ({ ...s, status: "open" }));
    source.onerror = () => setState((s) => ({ ...s, status: "offline" }));
    source.onmessage = (e: MessageEvent<string>) => {
      try {
        const snapshot = parseSnapshot(JSON.parse(e.data));
        setState({ status: "open", snapshot });
      } catch (err) {
        console.error("coach:", err);
      }
    };
    return () => source.close();
  }, [url]);
  return state;
}
