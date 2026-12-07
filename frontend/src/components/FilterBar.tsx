import type { Series } from "../types/api";
import { shapeLabel, shapeSymbol } from "../shapes";

interface FilterBarProps {
  series: Series[];
  visibleSeriesIds: Set<number>;
  dateFrom: string;
  dateTo: string;
  onToggleSeries: (id: number) => void;
  onShowAll: () => void;
  onClearSeries: () => void;
  onDateFrom: (value: string) => void;
  onDateTo: (value: string) => void;
  onQuickRange: (hours: number | null) => void;
  onReset: () => void;
}

export function FilterBar({
  series,
  visibleSeriesIds,
  dateFrom,
  dateTo,
  onToggleSeries,
  onShowAll,
  onClearSeries,
  onDateFrom,
  onDateTo,
  onQuickRange,
  onReset,
}: FilterBarProps) {
  return (
    <section className="card no-print" aria-labelledby="filters-heading">
      <h2 id="filters-heading">Filtry</h2>
      <div className="filters-grid">
        <div>
          <h3>Serie</h3>
          {series.length === 0 ? (
            <p>Brak serii pomiarowych.</p>
          ) : (
            <ul className="series-list">
              {series.map((item) => (
                <li key={item.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={visibleSeriesIds.has(item.id)}
                      onChange={() => onToggleSeries(item.id)}
                    />
                    <span className="swatch" style={{ background: item.color }} aria-hidden="true" />
                    <span>
                      <span aria-hidden="true">{shapeSymbol(item.icon)} </span>
                      {item.name}
                      {item.unit ? ` (${item.unit})` : ""}
                      <span className="muted"> — znacznik: {shapeLabel(item.icon)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="button-row">
            <button type="button" className="secondary" onClick={onShowAll}>
              Wszystkie
            </button>
            <button type="button" className="secondary" onClick={onClearSeries}>
              Wyczyść
            </button>
          </div>
        </div>
        <div>
          <h3>Zakres czasu</h3>
          <div className="field">
            <label htmlFor="filter-from">Od</label>
            <input
              id="filter-from"
              type="datetime-local"
              value={dateFrom}
              onChange={(event) => onDateFrom(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="filter-to">Do</label>
            <input id="filter-to" type="datetime-local" value={dateTo} onChange={(event) => onDateTo(event.target.value)} />
          </div>
          <div className="button-row">
            <button type="button" className="secondary" onClick={() => onQuickRange(1)}>
              Ostatnia 1h
            </button>
            <button type="button" className="secondary" onClick={() => onQuickRange(24)}>
              Ostatnie 24h
            </button>
            <button type="button" className="secondary" onClick={() => onQuickRange(24 * 7)}>
              Ostatnie 7 dni
            </button>
            <button type="button" className="secondary" onClick={() => onQuickRange(null)}>
              Cały zakres
            </button>
            <button type="button" onClick={onReset}>
              Resetuj filtry
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
