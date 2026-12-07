import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, setUnauthorizedHandler } from "./api/client";
import { AdminPanel } from "./components/AdminPanel";
import { FilterBar } from "./components/FilterBar";
import { Header } from "./components/Header";
import { LoginModal } from "./components/LoginModal";
import { MeasurementChart } from "./components/MeasurementChart";
import { MeasurementTable } from "./components/MeasurementTable";
import { toDatetimeLocalValue } from "./format";
import { useEventSource } from "./hooks/useEventSource";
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

export function App() {
  const [series, setSeries] = useState<Series[]>([]);
  const [visibleSeriesIds, setVisibleSeriesIds] = useState<Set<number>>(new Set());
  const [seriesReady, setSeriesReady] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<number | null>(null);
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem(TOKEN_KEY));
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [loginOpen, setLoginOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const chartSectionRef = useRef<HTMLElement | null>(null);
  const visibleRef = useRef(visibleSeriesIds);
  const fromRef = useRef(dateFrom);
  const toRef = useRef(dateTo);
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
    setLoading(true);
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

  async function logout() {
    if (token) {
      try {
        await api("/api/auth/logout", { method: "POST", token });
      } catch {
        /* lokalna sesja i tak zostaje wyczyszczona */
      }
    }
    persistToken(null);
    setSensors([]);
  }

  function selectMeasurement(id: number) {
    setSelectedMeasurementId(id);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    chartSectionRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }

  function applyQuickRange(hours: number | null) {
    if (hours == null) {
      setDateFrom("");
      setDateTo("");
      return;
    }
    const end = new Date();
    const start = new Date(end.getTime() - hours * 60 * 60 * 1000);
    setDateFrom(toDatetimeLocalValue(start));
    setDateTo(toDatetimeLocalValue(end));
  }

  return (
    <>
      <a className="skip-link" href="#tresc">
        Przejdź do treści
      </a>
      <div className="container">
        <Header status={connectionStatus} token={token} onLogin={() => setLoginOpen(true)} onLogout={logout} />
        <main id="tresc">
          {loading ? (
            <p className="muted" role="status">
              Ładowanie danych…
            </p>
          ) : null}
          {error ? (
            <p className="alert" role="alert">
              {error}
            </p>
          ) : null}
          <FilterBar
            series={series}
            visibleSeriesIds={visibleSeriesIds}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onToggleSeries={(id) => {
              setVisibleSeriesIds((current) => {
                const next = new Set(current);
                if (next.has(id)) {
                  next.delete(id);
                } else {
                  next.add(id);
                }
                return next;
              });
            }}
            onShowAll={() => setVisibleSeriesIds(new Set(series.map((item) => item.id)))}
            onClearSeries={() => setVisibleSeriesIds(new Set())}
            onDateFrom={setDateFrom}
            onDateTo={setDateTo}
            onQuickRange={applyQuickRange}
            onReset={() => {
              setVisibleSeriesIds(new Set(series.map((item) => item.id)));
              setDateFrom("");
              setDateTo("");
            }}
          />
          <MeasurementChart
            series={series}
            visibleSeriesIds={[...visibleSeriesIds]}
            measurements={measurements}
            selectedMeasurementId={selectedMeasurementId}
            chartSectionRef={chartSectionRef}
          />
          <MeasurementTable
            series={series}
            measurements={measurements}
            sensors={sensors}
            selectedMeasurementId={selectedMeasurementId}
            onSelect={selectMeasurement}
          />
          {token ? (
            <AdminPanel
              token={token}
              series={series}
              sensors={sensors}
              onSeriesChanged={async () => {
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
              }}
              onSensorsChanged={async () => {
                const list = await api<Sensor[]>("/api/sensors", { token });
                setSensors(list);
                const params = new URLSearchParams();
                if (visibleSeriesIds.size > 0) {
                  params.set("series", [...visibleSeriesIds].join(","));
                }
                params.set("sort", "timestamp");
                params.set("limit", "2000");
                if (dateFrom) {
                  params.set("from", new Date(dateFrom).toISOString());
                }
                if (dateTo) {
                  params.set("to", new Date(dateTo).toISOString());
                }
                if (visibleSeriesIds.size > 0) {
                  setMeasurements(await api<Measurement[]>(`/api/measurements?${params.toString()}`));
                }
              }}
            />
          ) : null}
        </main>
        <footer className="site-footer">
          <p>System Monitoringu IoT — Serie pomiarowe. Wydruk korzysta z tego samego widoku, bez osobnej strony.</p>
        </footer>
      </div>
      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={(value) => {
          persistToken(value);
          setLoginOpen(false);
        }}
      />
    </>
  );
}
