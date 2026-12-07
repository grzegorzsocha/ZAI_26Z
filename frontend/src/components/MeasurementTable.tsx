import { useMemo, useState } from "react";
import Button from "@mui/material/Button";
import { formatNumber, formatTimestamp } from "../format";
import type { Measurement, Sensor, Series } from "../types/api";
import { ShapeIcon } from "./ShapeIcon";

interface MeasurementTableProps {
  series: Series[];
  measurements: Measurement[];
  sensors: Sensor[];
  selectedMeasurementId: number | null;
  onSelect: (id: number) => void;
}

export function MeasurementTable({
  series,
  measurements,
  sensors,
  selectedMeasurementId,
  onSelect,
}: MeasurementTableProps) {
  const [newestFirst, setNewestFirst] = useState(true);
  const seriesById = useMemo(() => new Map(series.map((item) => [item.id, item])), [series]);
  const sensorsById = useMemo(() => new Map(sensors.map((item) => [item.id, item])), [sensors]);
  const rows = useMemo(() => {
    const copy = [...measurements];
    copy.sort((left, right) => {
      const delta = new Date(left.timestamp).getTime() - new Date(right.timestamp).getTime();
      return newestFirst ? -delta : delta;
    });
    return copy;
  }, [measurements, newestFirst]);

  return (
    <section className="card" aria-labelledby="table-heading">
      <div className="header-bar">
        <h2 id="table-heading">Tabela pomiarów</h2>
        <p>
          Widoczne rekordy: <strong>{rows.length}</strong>
        </p>
      </div>
      <div className="button-row no-print">
        <Button type="button" variant="outlined" onClick={() => setNewestFirst((value) => !value)}>
          {newestFirst ? "Najnowsze na górze" : "Najstarsze na górze"}
        </Button>
      </div>
      {rows.length === 0 ? (
        <p>Brak pomiarów dla wybranych filtrów.</p>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th scope="col">Czas pomiaru</th>
                <th scope="col">Seria</th>
                <th scope="col">Wartość</th>
                <th scope="col">Czujnik</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((measurement) => {
                const item = seriesById.get(measurement.seriesId);
                const sensor = measurement.sensorId == null ? null : sensorsById.get(measurement.sensorId);
                const rawName = sensor?.name?.replace(/^czujnik:\s*/i, "").trim();
                const sensorLabel = measurement.sensorId == null ? "Wyrejestrowany" : rawName || `#${measurement.sensorId}`;
                const selected = measurement.id === selectedMeasurementId;
                return (
                  <tr
                    key={measurement.id}
                    tabIndex={0}
                    aria-selected={selected}
                    className={selected ? "row-selected" : undefined}
                    onClick={() => onSelect(measurement.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect(measurement.id);
                      }
                    }}
                  >
                    <td>{formatTimestamp(measurement.timestamp)}</td>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                        <ShapeIcon icon={item?.icon} color={item?.color || "#0f172a"} />
                        <span>{item?.name || `Seria #${measurement.seriesId}`}</span>
                      </span>
                    </td>
                    <td>
                      {formatNumber(measurement.value)}
                      {item?.unit ? ` ${item.unit}` : ""}
                    </td>
                    <td>{sensorLabel}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
