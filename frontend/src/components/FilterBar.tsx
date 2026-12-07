import { useEffect, useState } from "react";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { Series } from "../types/api";
import { ShapeIcon } from "./ShapeIcon";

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

type RangePreset = "all" | "1" | "24" | "168" | "custom";

export function FilterBar({
  series,
  visibleSeriesIds,
  dateFrom,
  dateTo,
  onToggleSeries,
  onShowAll,
  onDateFrom,
  onDateTo,
  onQuickRange,
  onReset,
}: FilterBarProps) {
  const [preset, setPreset] = useState<RangePreset>("all");

  useEffect(() => {
    if (!dateFrom && !dateTo) {
      setPreset("all");
    }
  }, [dateFrom, dateTo]);

  function chooseRange(value: RangePreset) {
    setPreset(value);
    if (value === "custom") {
      return;
    }
    onQuickRange(value === "all" ? null : Number(value));
  }

  return (
    <Paper component="section" className="no-print" aria-labelledby="filters-heading" variant="outlined" sx={{ p: 1.5, mb: 2 }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} useFlexGap sx={{ alignItems: { sm: "center" }, flexWrap: "wrap" }}>
        <Typography id="filters-heading" component="h2" variant="subtitle1" sx={{ fontWeight: 700, minWidth: "max-content" }}>
          Filtry
        </Typography>
        <TextField
          select
          size="small"
          label="Zakres czasu"
          value={preset}
          onChange={(event) => chooseRange(event.target.value as RangePreset)}
          sx={{ minWidth: 220 }}
        >
          <MenuItem value="all">Cały zakres</MenuItem>
          <MenuItem value="1">Ostatnia godzina</MenuItem>
          <MenuItem value="24">Ostatnie 24 godziny</MenuItem>
          <MenuItem value="168">Ostatnie 7 dni</MenuItem>
          <MenuItem value="custom">Własny zakres</MenuItem>
        </TextField>
        {preset === "custom" ? (
          <>
            <TextField
              id="filter-from"
              size="small"
              label="Od"
              type="datetime-local"
              value={dateFrom}
              onChange={(event) => onDateFrom(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ minWidth: 210 }}
            />
            <TextField
              id="filter-to"
              size="small"
              label="Do"
              type="datetime-local"
              value={dateTo}
              onChange={(event) => onDateTo(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ minWidth: 210 }}
            />
          </>
        ) : null}
        <Button type="button" variant="text" onClick={onReset}>
          Wyczyść filtry
        </Button>
      </Stack>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", mt: 1.5 }} aria-label="Widoczne serie">
        {series.length === 0 ? (
          <Typography color="text.secondary">Brak serii pomiarowych.</Typography>
        ) : (
          series.map((item) => {
            const checked = visibleSeriesIds.has(item.id);
            return (
              <Button
                key={item.id}
                type="button"
                size="small"
                role="checkbox"
                aria-checked={checked}
                variant="outlined"
                onClick={() => onToggleSeries(item.id)}
                startIcon={<ShapeIcon icon={item.icon} color={item.color} />}
                sx={{
                  color: "#0f172a",
                  borderWidth: 2,
                  borderColor: checked ? item.color : "#cbd5e1",
                  bgcolor: checked ? "#f8fafc" : "#ffffff",
                  "&:hover": { borderWidth: 2, borderColor: item.color, bgcolor: "#f8fafc" },
                }}
              >
                {item.name}
                {item.unit ? ` (${item.unit})` : ""}
              </Button>
            );
          })
        )}
        {series.length > 0 && visibleSeriesIds.size < series.length ? (
          <Button type="button" size="small" onClick={onShowAll}>
            Pokaż wszystkie
          </Button>
        ) : null}
      </Stack>
    </Paper>
  );
}
