import { createContext, useContext, type RefObject } from "react";
import type { ConnectionStatus } from "./hooks/useEventSource";
import type { Measurement, Sensor, Series } from "./types/api";

export type MeasurementView = "all" | "chart" | "table";

export interface MonitoringContextValue {
  series: Series[];
  visibleSeriesIds: Set<number>;
  dateFrom: string;
  dateTo: string;
  measurements: Measurement[];
  selectedMeasurementId: number | null;
  sensors: Sensor[];
  token: string | null;
  error: string | null;
  loading: boolean;
  connectionStatus: ConnectionStatus;
  chartSectionRef: RefObject<HTMLElement | null>;
  toggleSeries: (id: number) => void;
  showAllSeries: () => void;
  clearSeries: () => void;
  setDateFrom: (value: string) => void;
  setDateTo: (value: string) => void;
  applyQuickRange: (hours: number | null) => void;
  resetFilters: () => void;
  selectMeasurement: (id: number) => void;
  login: (token: string) => void;
  logout: () => Promise<void>;
  refreshSeries: () => Promise<void>;
  refreshSensors: () => Promise<void>;
}

export const MonitoringContext = createContext<MonitoringContextValue | null>(null);

export function useMonitoring(): MonitoringContextValue {
  const value = useContext(MonitoringContext);
  if (!value) {
    throw new Error("Brak kontekstu monitoringu.");
  }
  return value;
}
