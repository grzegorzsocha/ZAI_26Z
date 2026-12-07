import { useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import { formatTimestamp } from "../format";
import { POINT_STYLES, shapeLabel } from "../shapes";
import type { Sensor, SensorCreated, Series, SeriesInput } from "../types/api";

interface AdminPanelProps {
  token: string;
  series: Series[];
  sensors: Sensor[];
  onSeriesChanged: () => Promise<void>;
  onSensorsChanged: () => Promise<void>;
}

const EMPTY_SERIES = {
  name: "",
  minValue: "0",
  maxValue: "100",
  color: "#1d4ed8",
  icon: "circle",
  unit: "",
};

export function AdminPanel({ token, series, sensors, onSeriesChanged, onSensorsChanged }: AdminPanelProps) {
  const [seriesForm, setSeriesForm] = useState(EMPTY_SERIES);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [seriesMessage, setSeriesMessage] = useState<string | null>(null);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [sensorName, setSensorName] = useState("");
  const [sensorSeriesId, setSensorSeriesId] = useState<string>("");
  const [sensorError, setSensorError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState<null | "series" | "sensor" | "password">(null);
  const busy = pending !== null;

  function payload(): SeriesInput | null {
    const name = seriesForm.name.trim();
    const minValue = Number(seriesForm.minValue);
    const maxValue = Number(seriesForm.maxValue);
    if (!name) {
      setSeriesError("Nazwa serii nie może być pusta.");
      return null;
    }
    if (!Number.isFinite(minValue) || !Number.isFinite(maxValue) || minValue >= maxValue) {
      setSeriesError("Wartość minimalna musi być mniejsza od maksymalnej.");
      return null;
    }
    setSeriesError(null);
    return {
      name,
      minValue,
      maxValue,
      color: seriesForm.color,
      icon: seriesForm.icon || null,
      unit: seriesForm.unit.trim() || null,
    };
  }

  async function saveSeries(event: FormEvent) {
    event.preventDefault();
    const body = payload();
    if (!body) {
      return;
    }
    setPending("series");
    setSeriesMessage(null);
    try {
      if (editingId == null) {
        await api<Series>("/api/series", { method: "POST", token, body });
        setSeriesMessage("Seria została utworzona.");
      } else {
        await api<Series>(`/api/series/${editingId}`, { method: "PUT", token, body });
        setSeriesMessage("Seria została zaktualizowana.");
      }
      setSeriesForm(EMPTY_SERIES);
      setEditingId(null);
      await onSeriesChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setSeriesError(err.detail || "W bazie istnieją pomiary wykraczające poza nowy przedział.");
      } else {
        setSeriesError(err instanceof ApiError ? err.detail || err.message : "Nie udało się zapisać serii.");
      }
    } finally {
      setPending(null);
    }
  }

  async function removeSeries(item: Series) {
    const confirmed = window.confirm(
      `Usunąć serię „${item.name}”? Zostaną usunięte także przypisane czujniki i wszystkie pomiary tej serii.`,
    );
    if (!confirmed) {
      return;
    }
    setSeriesError(null);
    try {
      await api(`/api/series/${item.id}`, { method: "DELETE", token });
      if (editingId === item.id) {
        setEditingId(null);
        setSeriesForm(EMPTY_SERIES);
      }
      setSeriesMessage("Seria została usunięta.");
      await onSeriesChanged();
      await onSensorsChanged();
    } catch (err) {
      setSeriesError(err instanceof ApiError ? err.detail || err.message : "Nie udało się usunąć serii.");
    }
  }

  function editSeries(item: Series) {
    setEditingId(item.id);
    setSeriesForm({
      name: item.name,
      minValue: String(item.minValue),
      maxValue: String(item.maxValue),
      color: item.color,
      icon: item.icon || "circle",
      unit: item.unit || "",
    });
    setSeriesError(null);
    setSeriesMessage(null);
  }

  async function registerSensor(event: FormEvent) {
    event.preventDefault();
    if (!sensorName.trim()) {
      setSensorError("Nazwa czujnika nie może być pusta.");
      return;
    }
    if (!sensorSeriesId) {
      setSensorError("Wybierz serię pomiarową.");
      return;
    }
    setPending("sensor");
    setSensorError(null);
    try {
      const created = await api<SensorCreated>("/api/sensors", {
        method: "POST",
        token,
        body: { name: sensorName.trim(), seriesId: Number(sensorSeriesId) },
      });
      setSensorName("");
      setApiKey(created.apiKey);
      setCopied(false);
      await onSensorsChanged();
    } catch (err) {
      setSensorError(err instanceof ApiError ? err.detail || err.message : "Nie udało się zarejestrować czujnika.");
    } finally {
      setPending(null);
    }
  }

  async function copyKey() {
    if (!apiKey) {
      return;
    }
    try {
      await navigator.clipboard.writeText(apiKey);
      setCopied(true);
    } catch {
      setCopied(false);
      setSensorError("Nie udało się skopiować klucza. Zaznacz go ręcznie i skopiuj.");
    }
  }

  async function removeSensor(sensor: Sensor) {
    const confirmed = window.confirm(
      `Wyrejestrować czujnik „${sensor.name}”? Klucz API przestanie działać, ale zebrane pomiary pozostaną.`,
    );
    if (!confirmed) {
      return;
    }
    try {
      await api(`/api/sensors/${sensor.id}`, { method: "DELETE", token });
      await onSensorsChanged();
    } catch (err) {
      setSensorError(err instanceof ApiError ? err.detail || err.message : "Nie udało się wyrejestrować czujnika.");
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);
    if (newPassword.length < 8) {
      setPasswordError("Nowe hasło musi mieć co najmniej 8 znaków.");
      return;
    }
    if (newPassword !== repeatPassword) {
      setPasswordError("Powtórzone hasło nie jest zgodne z nowym hasłem.");
      return;
    }
    setPending("password");
    try {
      await api("/api/auth/password", {
        method: "PUT",
        token,
        body: { currentPassword, newPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setRepeatPassword("");
      setPasswordSuccess("Hasło zostało zmienione.");
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setPasswordError("Obecne hasło jest nieprawidłowe.");
      } else {
        setPasswordError(err instanceof ApiError ? err.detail || err.message : "Nie udało się zmienić hasła.");
      }
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="card no-print" aria-labelledby="admin-heading">
      <h2 id="admin-heading">Panel administratora</h2>

      <section aria-labelledby="series-admin-heading">
        <h3 id="series-admin-heading">{editingId == null ? "Nowa seria" : `Edycja serii #${editingId}`}</h3>
        <form onSubmit={saveSeries}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="series-name">Nazwa serii</label>
              <input id="series-name" value={seriesForm.name} onChange={(event) => setSeriesForm({ ...seriesForm, name: event.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="series-min">Wartość minimalna</label>
              <input id="series-min" type="number" step="any" value={seriesForm.minValue} onChange={(event) => setSeriesForm({ ...seriesForm, minValue: event.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="series-max">Wartość maksymalna</label>
              <input id="series-max" type="number" step="any" value={seriesForm.maxValue} onChange={(event) => setSeriesForm({ ...seriesForm, maxValue: event.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="series-color">Kolor</label>
              <input id="series-color" type="color" value={seriesForm.color} onChange={(event) => setSeriesForm({ ...seriesForm, color: event.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="series-icon">Kształt punktu</label>
              <select id="series-icon" value={seriesForm.icon} onChange={(event) => setSeriesForm({ ...seriesForm, icon: event.target.value })}>
                {POINT_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {shapeLabel(style)} ({style})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="series-unit">Jednostka</label>
              <input id="series-unit" maxLength={20} value={seriesForm.unit} onChange={(event) => setSeriesForm({ ...seriesForm, unit: event.target.value })} />
            </div>
          </div>
          {seriesError ? (
            <p className="alert" role="alert">
              {seriesError}
            </p>
          ) : null}
          {seriesMessage ? (
            <p className="success" role="status">
              {seriesMessage}
            </p>
          ) : null}
          <div className="button-row">
            <button type="submit" disabled={busy} aria-busy={pending === "series"}>
              {pending === "series" ? "Zapisywanie…" : editingId == null ? "Utwórz serię" : "Zapisz zmiany"}
            </button>
            {editingId != null ? (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setEditingId(null);
                  setSeriesForm(EMPTY_SERIES);
                }}
              >
                Anuluj edycję
              </button>
            ) : null}
          </div>
        </form>
        {series.length > 0 ? (
          <div className="table-wrapper">
            <table>
              <caption className="muted">Istniejące serie</caption>
              <thead>
                <tr>
                  <th scope="col">Nazwa</th>
                  <th scope="col">Zakres</th>
                  <th scope="col">Akcje</th>
                </tr>
              </thead>
              <tbody>
                {series.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>
                      {item.minValue} – {item.maxValue}
                      {item.unit ? ` ${item.unit}` : ""}
                    </td>
                    <td>
                      <div className="button-row">
                        <button type="button" className="secondary" onClick={() => editSeries(item)}>
                          Edytuj
                        </button>
                        <button type="button" className="danger" onClick={() => removeSeries(item)}>
                          Usuń
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="sensor-admin-heading">
        <h3 id="sensor-admin-heading">Czujniki</h3>
        <form onSubmit={registerSensor}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="sensor-name">Nazwa czujnika</label>
              <input id="sensor-name" value={sensorName} onChange={(event) => setSensorName(event.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="sensor-series">Seria pomiarowa</label>
              <select id="sensor-series" value={sensorSeriesId} onChange={(event) => setSensorSeriesId(event.target.value)} required>
                <option value="">Wybierz serię</option>
                {series.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {sensorError ? (
            <p className="alert" role="alert">
              {sensorError}
            </p>
          ) : null}
          <button type="submit" disabled={busy || series.length === 0} aria-busy={pending === "sensor"}>
            {pending === "sensor" ? "Rejestrowanie…" : "Zarejestruj czujnik"}
          </button>
        </form>
        {sensors.length > 0 ? (
          <div className="table-wrapper">
            <table>
              <caption className="muted">Zarejestrowane czujniki</caption>
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Nazwa</th>
                  <th scope="col">Seria</th>
                  <th scope="col">Data rejestracji</th>
                  <th scope="col">Ostatni pomiar</th>
                  <th scope="col">Akcje</th>
                </tr>
              </thead>
              <tbody>
                {sensors.map((sensor) => (
                  <tr key={sensor.id}>
                    <td>{sensor.id}</td>
                    <td>{sensor.name}</td>
                    <td>{series.find((item) => item.id === sensor.seriesId)?.name || sensor.seriesId}</td>
                    <td>{sensor.createdAt ? formatTimestamp(sensor.createdAt) : "—"}</td>
                    <td>{sensor.lastMeasurementAt ? formatTimestamp(sensor.lastMeasurementAt) : "Brak"}</td>
                    <td>
                      <button type="button" className="danger" onClick={() => removeSensor(sensor)}>
                        Wyrejestruj
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Brak zarejestrowanych czujników.</p>
        )}
      </section>

      <section aria-labelledby="password-heading">
        <h3 id="password-heading">Zmiana hasła</h3>
        <form onSubmit={changePassword}>
          <div className="field">
            <label htmlFor="current-password">Obecne hasło</label>
            <input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="new-password">Nowe hasło</label>
            <input id="new-password" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="repeat-password">Powtórz nowe hasło</label>
            <input id="repeat-password" type="password" autoComplete="new-password" minLength={8} value={repeatPassword} onChange={(event) => setRepeatPassword(event.target.value)} required />
          </div>
          {passwordError ? (
            <p className="alert" role="alert">
              {passwordError}
            </p>
          ) : null}
          {passwordSuccess ? (
            <p className="success" role="status">
              {passwordSuccess}
            </p>
          ) : null}
          <button type="submit" disabled={busy} aria-busy={pending === "password"}>
            {pending === "password" ? "Zapisywanie…" : "Zmień hasło"}
          </button>
        </form>
      </section>

      {apiKey ? (
        <div className="modal-backdrop">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="apikey-title">
            <h3 id="apikey-title">Jednorazowy klucz API</h3>
            <p>Zapisz ten klucz teraz. Nie będzie już nigdy ponownie wyświetlony.</p>
            <div className="field">
              <label htmlFor="api-key-value">Klucz API</label>
              <input id="api-key-value" readOnly value={apiKey} />
            </div>
            <div className="button-row">
              <button type="button" onClick={copyKey}>
                Kopiuj klucz
              </button>
              <button type="button" className="secondary" onClick={() => setApiKey(null)}>
                Zamknij
              </button>
            </div>
            {copied ? <p role="status">Skopiowano!</p> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
