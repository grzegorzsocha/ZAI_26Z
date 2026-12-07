import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "../api/client";
import type { TokenResponse } from "../types/api";

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string) => void;
}

export function LoginModal({ open, onClose, onSuccess }: LoginModalProps) {
  const titleId = useId();
  const errorId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    usernameRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) {
        return;
      }
      const nodes = [...dialogRef.current.querySelectorAll<HTMLElement>("button, input, [href], select, textarea")].filter(
        (element) => !element.hasAttribute("disabled"),
      );
      if (nodes.length === 0) {
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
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
      onSuccess(result.accessToken);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "Nieprawidłowa nazwa użytkownika lub hasło." : "Nie udało się zalogować.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={error ? errorId : undefined}
        ref={dialogRef}
      >
        <h2 id={titleId}>Logowanie administratora</h2>
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-username">Nazwa użytkownika</label>
            <input
              id="login-username"
              ref={usernameRef}
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Hasło</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          {error ? (
            <p id={errorId} className="alert" role="alert">
              {error}
            </p>
          ) : null}
          <div className="button-row">
            <button type="submit" disabled={pending} aria-busy={pending}>
              {pending ? "Logowanie…" : "Zaloguj"}
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Anuluj
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
