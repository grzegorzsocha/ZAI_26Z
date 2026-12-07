import { useState, type FormEvent } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Link as RouterLink, Navigate, useLocation, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { useMonitoring } from "../monitoring";
import type { TokenResponse } from "../types/api";

export function LoginPage() {
  const { token, login } = useMonitoring();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || "/admin";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (token) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const result = await api<TokenResponse>("/api/auth/login", {
        method: "POST",
        body: { username, password },
      });
      setPassword("");
      login(result.accessToken);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "Nieprawidłowa nazwa użytkownika lub hasło." : "Nie udało się zalogować.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", bgcolor: "background.default" }}>
      <Box
        sx={{
          display: { xs: "none", md: "flex" },
          flex: 1,
          flexDirection: "column",
          justifyContent: "space-between",
          p: 6,
          color: "primary.contrastText",
          background: "linear-gradient(160deg, #0f3d68 0%, #155e75 100%)",
        }}
      >
        <Typography variant="overline" sx={{ letterSpacing: "0.14em", opacity: 0.85 }}>
          System Monitoringu IoT
        </Typography>
        <Box>
          <Typography component="p" variant="h3" sx={{ fontWeight: 700, fontSize: "2.4rem", lineHeight: 1.2, mb: 2 }}>
            Serie pomiarowe w jednym miejscu.
          </Typography>
          <Typography sx={{ maxWidth: 420, fontSize: "1.05rem", lineHeight: 1.6 }}>
            Podgląd publiczny jest dostępny bez logowania. Konto administratora służy do zarządzania seriami i czujnikami.
          </Typography>
        </Box>
        <Typography variant="body2" sx={{ opacity: 0.8 }}>
          Wyników pomiarów nie da się edytować ani usuwać pojedynczo.
        </Typography>
      </Box>
      <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", p: { xs: 2, sm: 4 } }}>
        <Paper elevation={2} sx={{ width: "100%", maxWidth: 440, p: { xs: 3, sm: 4 } }}>
          <Typography variant="overline" color="text.secondary" sx={{ display: { md: "none" } }}>
            System Monitoringu IoT
          </Typography>
          <Typography component="h1" variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
            Logowanie administratora
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            Zaloguj się, aby tworzyć serie, rejestrować czujniki i zmienić hasło.
          </Typography>
          <Box component="form" onSubmit={handleSubmit} noValidate={false}>
            <Stack spacing={2}>
              <TextField
                id="login-username"
                label="Nazwa użytkownika"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
                autoFocus
                fullWidth
              />
              <TextField
                id="login-password"
                label="Hasło"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                fullWidth
              />
              {error ? <Alert severity="error">{error}</Alert> : null}
              <Button type="submit" variant="contained" size="large" disabled={pending} aria-busy={pending}>
                {pending ? "Logowanie…" : "Zaloguj"}
              </Button>
              <Link component={RouterLink} to="/" underline="hover">
                Wróć do podglądu publicznego
              </Link>
            </Stack>
          </Box>
        </Paper>
      </Box>
    </Box>
  );
}
