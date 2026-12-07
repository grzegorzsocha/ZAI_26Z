import { useEffect, useRef, useState } from "react";
import type { Measurement } from "../types/api";

export type ConnectionStatus = "connecting" | "open" | "error";

export function useEventSource(onMeasurement: (measurement: Measurement) => void): ConnectionStatus {
  const handlerRef = useRef(onMeasurement);
  handlerRef.current = onMeasurement;
  const [status, setStatus] = useState<ConnectionStatus>("connecting");

  useEffect(() => {
    const source = new EventSource("/api/measurements/stream");
    setStatus("connecting");
    source.onopen = () => setStatus("open");
    source.onerror = () => {
      setStatus(source.readyState === EventSource.CLOSED ? "error" : "connecting");
    };
    const onEvent = (event: Event) => {
      const message = event as MessageEvent<string>;
      try {
        handlerRef.current(JSON.parse(message.data) as Measurement);
      } catch {
        /* a malformed frame does not close the stream */
      }
    };
    source.addEventListener("measurement", onEvent);
    return () => {
      source.removeEventListener("measurement", onEvent);
      source.close();
    };
  }, []);

  return status;
}
