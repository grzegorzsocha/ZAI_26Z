import { useState, type FormEvent } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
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
    <>
    <Typography component="p" className="print-only">
      Raport z wykresem i tabelą jest na stronie Przegląd. Panel administratora nie zawiera wyników do wydruku.
    </Typography>
    <Stack spacing={2} className="no-print" component="section" aria-labelledby="admin-heading">
      <Typography id="admin-heading" component="h1" variant="h1">
        Panel administratora
      </Typography>

      <Paper component="section" variant="outlined" sx={{ p: 2 }} aria-labelledby="series-admin-heading">
        <Typography id="series-admin-heading" component="h2" variant="h2" sx={{ mb: 2 }}>
          {editingId == null ? "Nowa seria" : `Edycja serii #${editingId}`}
        </Typography>
        <form onSubmit={saveSeries}>
          <div className="form-grid">
            <TextField id="series-name" label="Nazwa serii" value={seriesForm.name} onChange={(event) => setSeriesForm({ ...seriesForm, name: event.target.value })} required fullWidth />
            <TextField id="series-min" label="Wartość minimalna" type="number" value={seriesForm.minValue} onChange={(event) => setSeriesForm({ ...seriesForm, minValue: event.target.value })} required fullWidth slotProps={{ htmlInput: { step: "any" } }} />
            <TextField id="series-max" label="Wartość maksymalna" type="number" value={seriesForm.maxValue} onChange={(event) => setSeriesForm({ ...seriesForm, maxValue: event.target.value })} required fullWidth slotProps={{ htmlInput: { step: "any" } }} />
            <TextField id="series-color" label="Kolor" type="color" value={seriesForm.color} onChange={(event) => setSeriesForm({ ...seriesForm, color: event.target.value })} fullWidth slotProps={{ inputLabel: { shrink: true } }} />
            <TextField id="series-icon" select label="Kształt punktu" value={seriesForm.icon} onChange={(event) => setSeriesForm({ ...seriesForm, icon: event.target.value })} fullWidth>
              {POINT_STYLES.map((style) => (
                <MenuItem key={style} value={style}>
                  {shapeLabel(style)} ({style})
                </MenuItem>
              ))}
            </TextField>
            <TextField id="series-unit" label="Jednostka" slotProps={{ htmlInput: { maxLength: 20 } }} value={seriesForm.unit} onChange={(event) => setSeriesForm({ ...seriesForm, unit: event.target.value })} fullWidth />
          </div>
          {seriesError ? (
            <Alert severity="error" sx={{ mt: 2 }}>
              {seriesError}
            </Alert>
          ) : null}
          {seriesMessage ? (
            <Alert severity="success" role="status" sx={{ mt: 2 }}>
              {seriesMessage}
            </Alert>
          ) : null}
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mt: 2 }}>
            <Button type="submit" variant="contained" disabled={busy} aria-busy={pending === "series"}>
              {pending === "series" ? "Zapisywanie…" : editingId == null ? "Utwórz serię" : "Zapisz zmiany"}
            </Button>
            {editingId != null ? (
              <Button
                type="button"
                variant="outlined"
                onClick={() => {
                  setEditingId(null);
                  setSeriesForm(EMPTY_SERIES);
                }}
              >
                Anuluj edycję
              </Button>
            ) : null}
          </Stack>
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
                      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                        <Button type="button" variant="outlined" onClick={() => editSeries(item)}>
                          Edytuj
                        </Button>
                        <Button type="button" color="error" variant="contained" onClick={() => removeSeries(item)}>
                          Usuń
                        </Button>
                      </Stack>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Paper>

      <Paper component="section" variant="outlined" sx={{ p: 2 }} aria-labelledby="sensor-admin-heading">
        <Typography id="sensor-admin-heading" component="h2" variant="h2" sx={{ mb: 2 }}>
          Czujniki
        </Typography>
        <form onSubmit={registerSensor}>
          <div className="form-grid">
            <TextField id="sensor-name" label="Nazwa czujnika" value={sensorName} onChange={(event) => setSensorName(event.target.value)} required fullWidth />
            <TextField id="sensor-series" select label="Seria pomiarowa" value={sensorSeriesId} onChange={(event) => setSensorSeriesId(event.target.value)} required fullWidth>
              <MenuItem value="">Wybierz serię</MenuItem>
              {series.map((item) => (
                <MenuItem key={item.id} value={String(item.id)}>
                  {item.name}
                </MenuItem>
              ))}
            </TextField>
          </div>
          {sensorError ? (
            <Alert severity="error" sx={{ mt: 2 }}>
              {sensorError}
            </Alert>
          ) : null}
          <Button type="submit" variant="contained" sx={{ mt: 2 }} disabled={busy || series.length === 0} aria-busy={pending === "sensor"}>
            {pending === "sensor" ? "Rejestrowanie…" : "Zarejestruj czujnik"}
          </Button>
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
                      <Button type="button" color="error" variant="outlined" onClick={() => removeSensor(sensor)}>
                        Wyrejestruj
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Typography sx={{ mt: 2 }}>Brak zarejestrowanych czujników.</Typography>
        )}
      </Paper>

      <Paper component="section" variant="outlined" sx={{ p: 2 }} aria-labelledby="password-heading">
        <Typography id="password-heading" component="h2" variant="h2" sx={{ mb: 2 }}>
          Zmiana hasła
        </Typography>
        <form onSubmit={changePassword}>
          <Stack spacing={2} sx={{ maxWidth: 480 }}>
            <TextField id="current-password" label="Obecne hasło" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required fullWidth />
            <TextField id="new-password" label="Nowe hasło" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required fullWidth slotProps={{ htmlInput: { minLength: 8 } }} />
            <TextField id="repeat-password" label="Powtórz nowe hasło" type="password" autoComplete="new-password" value={repeatPassword} onChange={(event) => setRepeatPassword(event.target.value)} required fullWidth slotProps={{ htmlInput: { minLength: 8 } }} />
            {passwordError ? <Alert severity="error">{passwordError}</Alert> : null}
            {passwordSuccess ? (
              <Alert severity="success" role="status">
                {passwordSuccess}
              </Alert>
            ) : null}
            <Button type="submit" variant="contained" disabled={busy} aria-busy={pending === "password"} sx={{ alignSelf: "flex-start" }}>
              {pending === "password" ? "Zapisywanie…" : "Zmień hasło"}
            </Button>
          </Stack>
        </form>
      </Paper>

      <Dialog open={apiKey != null} onClose={() => setApiKey(null)} aria-labelledby="apikey-title" fullWidth maxWidth="sm">
        <DialogTitle id="apikey-title">Jednorazowy klucz API</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>Zapisz ten klucz teraz. Nie będzie już nigdy ponownie wyświetlony.</Typography>
          <TextField id="api-key-value" label="Klucz API" value={apiKey ?? ""} slotProps={{ htmlInput: { readOnly: true } }} fullWidth />
          {copied ? (
            <Typography role="status" sx={{ mt: 1 }}>
              Skopiowano!
            </Typography>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button type="button" variant="contained" onClick={copyKey}>
            Kopiuj klucz
          </Button>
          <Button type="button" variant="outlined" onClick={() => setApiKey(null)}>
            Zamknij
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
    </>
  );
}
