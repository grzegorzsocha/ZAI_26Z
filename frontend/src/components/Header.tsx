import type { ConnectionStatus } from "../hooks/useEventSource";

interface HeaderProps {
  status: ConnectionStatus;
  token: string | null;
  onLogin: () => void;
  onLogout: () => void;
}

const STATUS_TEXT: Record<ConnectionStatus, string> = {
  connecting: "Łączenie ze strumieniem na żywo",
  open: "Na żywo (SSE)",
  error: "Brak połączenia na żywo",
};

export function Header({ status, token, onLogin, onLogout }: HeaderProps) {
  return (
    <header className="card header-bar">
      <div>
        <h1>System Monitoringu IoT — Serie pomiarowe</h1>
        <p className="muted">Podgląd szeregów czasowych z czujników. Wyników nie da się edytować ani usuwać pojedynczo.</p>
      </div>
      <div className="header-actions no-print">
        <p className={`status-pill ${status}`} aria-live="polite">
          <span className="status-dot" aria-hidden="true" />
          <span>{STATUS_TEXT[status]}</span>
        </p>
        <button type="button" className="secondary" onClick={() => window.print()}>
          Drukuj raport
        </button>
        {token ? (
          <button type="button" className="secondary" onClick={onLogout}>
            Wyloguj
          </button>
        ) : (
          <button type="button" onClick={onLogin}>
            Zaloguj jako administrator
          </button>
        )}
      </div>
    </header>
  );
}
