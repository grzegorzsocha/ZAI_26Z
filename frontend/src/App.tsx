import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { api, setUnauthorizedHandler } from "./api/client";
import { AdminPanel } from "./components/AdminPanel";
import { AppShell } from "./components/AppShell";
import { toDatetimeLocalValue } from "./format";
import { useEventSource } from "./hooks/useEventSource";
import { MonitoringContext, useMonitoring, type MonitoringContextValue } from "./monitoring";
import { LoginPage } from "./pages/LoginPage";
import { MeasurementsPage } from "./pages/MeasurementsPage";
import type { Measurement, Sensor, Series } from "./types/api";

const TOKEN_KEY = "adminToken";

function withinRange(timestamp: string, dateFrom: string, dateTo: string): boolean {
  const value = new Date(timestamp).getTime();
  if (dateFrom && value < new Date(dateFrom).getTime()) {
    return false;
  }
  if (dateTo && value > new Date(dateTo).getTime()) {
    return false;
  }
  return true;
}

function AdminRoute() {
  const { token, series, sensors, refreshSeries, refreshSensors } = useMonitoring();
  if (!token) {
    return <Navigate to="/login" replace state={{ from: "/admin" }} />;
  }
  return (
    <AdminPanel token={token} series={series} sensors={sensors} onSeriesChanged={refreshSeries} onSensorsChanged={refreshSensors} />
  );
}

export function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [series, setSeries] = useState<Series[]>([]);
  const [visibleSeriesIds, setVisibleSeriesIds] = useState<Set<number>>(new Set());
  const [seriesReady, setSeriesReady] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<number | null>(null);
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem(TOKEN_KEY));
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const chartSectionRef = useRef<HTMLElement | null>(null);
  const visibleRef = useRef(visibleSeriesIds);
  const fromRef = useRef(dateFrom);
  const toRef = useRef(dateTo);
  const hasLoadedMeasurements = useRef(false);
  visibleRef.current = visibleSeriesIds;
  fromRef.current = dateFrom;
  toRef.current = dateTo;

  const persistToken = useCallback((value: string | null) => {
    if (value) {
      sessionStorage.setItem(TOKEN_KEY, value);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
    }
    setToken(value);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      sessionStorage.removeItem(TOKEN_KEY);
      setToken(null);
      setSensors([]);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    setLoading(true);
    api<Series[]>("/api/series")
      .then((list) => {
        setError(null);
        setSeries(list);
        setVisibleSeriesIds(new Set(list.map((item) => item.id)));
        setSeriesReady(true);
      })
      .catch(() => {
        setError("Nie udało się pobrać listy serii.");
        setLoading(false);
      });
  }, []);

  const visibleKey = useMemo(() => [...visibleSeriesIds].sort((a, b) => a - b).join(","), [visibleSeriesIds]);

  useEffect(() => {
    if (!seriesReady) {
      return;
    }
    if (visibleSeriesIds.size === 0) {
      setMeasurements([]);
      setSelectedMeasurementId(null);
      setLoading(false);
      return;
    }
    if (!hasLoadedMeasurements.current) {
      setLoading(true);
    }
    const params = new URLSearchParams();
    params.set("series", [...visibleSeriesIds].join(","));
    params.set("sort", "timestamp");
    params.set("limit", "2000");
    if (dateFrom) {
      params.set("from", new Date(dateFrom).toISOString());
    }
    if (dateTo) {
      params.set("to", new Date(dateTo).toISOString());
    }
    let cancelled = false;
    api<Measurement[]>(`/api/measurements?${params.toString()}`)
      .then((list) => {
        if (cancelled) {
          return;
        }
        setError(null);
        setMeasurements(list);
        hasLoadedMeasurements.current = true;
        setSelectedMeasurementId((current) => (current != null && list.some((item) => item.id === current) ? current : null));
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Nie udało się pobrać pomiarów.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [seriesReady, visibleKey, dateFrom, dateTo, visibleSeriesIds]);

  useEffect(() => {
    if (!token) {
      setSensors([]);
      return;
    }
    api<Sensor[]>("/api/sensors", { token })
      .then(setSensors)
      .catch(() => setSensors([]));
  }, [token]);

  const connectionStatus = useEventSource((measurement) => {
    if (!visibleRef.current.has(measurement.seriesId)) {
      return;
    }
    if (!withinRange(measurement.timestamp, fromRef.current, toRef.current)) {
      return;
    }
    setMeasurements((current) => (current.some((item) => item.id === measurement.id) ? current : [...current, measurement]));
  });

  const logout = useCallback(async () => {
    const current = sessionStorage.getItem(TOKEN_KEY);
    if (current) {
      try {
        await api("/api/auth/logout", { method: "POST", token: current });
      } catch {
        /* lokalna sesja i tak zostaje wyczyszczona */
      }
    }
    persistToken(null);
    setSensors([]);
    navigate("/");
  }, [navigate, persistToken]);

  const login = useCallback(
    (value: string) => {
      persistToken(value);
    },
    [persistToken],
  );

  const toggleSeries = useCallback((id: number) => {
    setVisibleSeriesIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const showAllSeries = useCallback(() => {
    setVisibleSeriesIds(new Set(series.map((item) => item.id)));
  }, [series]);

  const clearSeries = useCallback(() => {
    setVisibleSeriesIds(new Set());
  }, []);

  const applyQuickRange = useCallback((hours: number | null) => {
    if (hours == null) {
      setDateFrom("");
      setDateTo("");
      return;
    }
    const end = new Date();
    const start = new Date(end.getTime() - hours * 60 * 60 * 1000);
    setDateFrom(toDatetimeLocalValue(start));
    setDateTo(toDatetimeLocalValue(end));
  }, []);

  const resetFilters = useCallback(() => {
    setVisibleSeriesIds(new Set(series.map((item) => item.id)));
    setDateFrom("");
    setDateTo("");
  }, [series]);

  const selectMeasurement = useCallback(
    (id: number) => {
      setSelectedMeasurementId(id);
      if (location.pathname === "/tabela") {
        return;
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.requestAnimationFrame(() => {
        chartSectionRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
      });
    },
    [location.pathname],
  );

  const refreshSeries = useCallback(async () => {
    const list = await api<Series[]>("/api/series");
    setSeries((current) => {
      const known = new Set(current.map((item) => item.id));
      setVisibleSeriesIds((visible) => {
        const next = new Set([...visible].filter((id) => list.some((item) => item.id === id)));
        for (const item of list) {
          if (!known.has(item.id)) {
            next.add(item.id);
          }
        }
        return next;
      });
      return list;
    });
  }, []);

  const refreshSensors = useCallback(async () => {
    if (!token) {
      return;
    }
    const list = await api<Sensor[]>("/api/sensors", { token });
    setSensors(list);
    if (visibleSeriesIds.size === 0) {
      return;
    }
    const params = new URLSearchParams();
    params.set("series", [...visibleSeriesIds].join(","));
    params.set("sort", "timestamp");
    params.set("limit", "2000");
    if (dateFrom) {
      params.set("from", new Date(dateFrom).toISOString());
    }
    if (dateTo) {
      params.set("to", new Date(dateTo).toISOString());
    }
    setMeasurements(await api<Measurement[]>(`/api/measurements?${params.toString()}`));
  }, [dateFrom, dateTo, token, visibleSeriesIds]);

  const value = useMemo<MonitoringContextValue>(
    () => ({
      series,
      visibleSeriesIds,
      dateFrom,
      dateTo,
      measurements,
      selectedMeasurementId,
      sensors,
      token,
      error,
      loading,
      connectionStatus,
      chartSectionRef,
      toggleSeries,
      showAllSeries,
      clearSeries,
      setDateFrom,
      setDateTo,
      applyQuickRange,
      resetFilters,
      selectMeasurement,
      login,
      logout,
      refreshSeries,
      refreshSensors,
    }),
    [
      series,
      visibleSeriesIds,
      dateFrom,
      dateTo,
      measurements,
      selectedMeasurementId,
      sensors,
      token,
      error,
      loading,
      connectionStatus,
      toggleSeries,
      showAllSeries,
      clearSeries,
      applyQuickRange,
      resetFilters,
      selectMeasurement,
      login,
      logout,
      refreshSeries,
      refreshSensors,
    ],
  );

  return (
    <MonitoringContext.Provider value={value}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppShell />}>
          <Route element={<MeasurementsPage />}>
            <Route path="/" />
            <Route path="/wykres" />
            <Route path="/tabela" />
          </Route>
          <Route path="/admin" element={<AdminRoute />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </MonitoringContext.Provider>
  );
}
