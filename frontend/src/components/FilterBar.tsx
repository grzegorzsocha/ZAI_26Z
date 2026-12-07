import type { ReactNode } from "react";
import Paper from "@mui/material/Paper";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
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
    <Paper component="section" className="no-print" aria-labelledby="filters-heading" sx={{ p: 2, mb: 2 }} variant="outlined">
      <Typography id="filters-heading" component="h2" variant="h2" sx={{ mb: 2 }}>
        Filtry
      </Typography>
      <BoxGrid>
        <div>
          <Typography component="h3" variant="subtitle1" sx={{ mb: 1 }}>
            Serie
          </Typography>
          {series.length === 0 ? (
            <Typography>Brak serii pomiarowych.</Typography>
          ) : (
            <Stack component="ul" sx={{ listStyle: "none", m: 0, p: 0, gap: 0.5 }}>
              {series.map((item) => (
                <li key={item.id}>
                  <FormControlLabel
                    control={<Checkbox checked={visibleSeriesIds.has(item.id)} onChange={() => onToggleSeries(item.id)} />}
                    label={
                      <span>
                        <span className="swatch" style={{ background: item.color }} aria-hidden="true" />
                        <span aria-hidden="true">{shapeSymbol(item.icon)} </span>
                        {item.name}
                        {item.unit ? ` (${item.unit})` : ""}
                        <Typography component="span" color="text.secondary">
                          {" "}
                          — znacznik: {shapeLabel(item.icon)}
                        </Typography>
                      </span>
                    }
                  />
                </li>
              ))}
            </Stack>
          )}
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mt: 1 }}>
            <Button type="button" variant="outlined" onClick={onShowAll}>
              Wszystkie
            </Button>
            <Button type="button" variant="outlined" onClick={onClearSeries}>
              Wyczyść
            </Button>
          </Stack>
        </div>
        <div>
          <Typography component="h3" variant="subtitle1" sx={{ mb: 1 }}>
            Zakres czasu
          </Typography>
          <Stack spacing={1.5}>
            <TextField
              id="filter-from"
              label="Od"
              type="datetime-local"
              value={dateFrom}
              onChange={(event) => onDateFrom(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              fullWidth
            />
            <TextField
              id="filter-to"
              label="Do"
              type="datetime-local"
              value={dateTo}
              onChange={(event) => onDateTo(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              fullWidth
            />
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mt: 1.5 }}>
            <Button type="button" variant="outlined" onClick={() => onQuickRange(1)}>
              Ostatnia 1h
            </Button>
            <Button type="button" variant="outlined" onClick={() => onQuickRange(24)}>
              Ostatnie 24h
            </Button>
            <Button type="button" variant="outlined" onClick={() => onQuickRange(24 * 7)}>
              Ostatnie 7 dni
            </Button>
            <Button type="button" variant="outlined" onClick={() => onQuickRange(null)}>
              Cały zakres
            </Button>
            <Button type="button" variant="contained" onClick={onReset}>
              Resetuj filtry
            </Button>
          </Stack>
        </div>
      </BoxGrid>
    </Paper>
  );
}

function BoxGrid({ children }: { children: ReactNode }) {
  return (
    <div className="filters-grid">
      {children}
    </div>
  );
}
