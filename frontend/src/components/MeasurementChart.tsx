import { useEffect, useMemo, useRef, type Ref } from "react";
import {
  Chart as ChartJS,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  TimeScale,
  Title,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type ScriptableContext,
} from "chart.js";
import "chartjs-adapter-date-fns";
import { pl } from "date-fns/locale";
import { Line } from "react-chartjs-2";
import type { Measurement, Series } from "../types/api";
import { BORDER_DASH, pointStyleOf } from "../shapes";

ChartJS.register(TimeScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

interface MeasurementChartProps {
  series: Series[];
  visibleSeriesIds: number[];
  measurements: Measurement[];
  selectedMeasurementId: number | null;
  chartSectionRef: Ref<HTMLElement | null>;
  shown?: boolean;
}

interface Point {
  x: string;
  y: number;
  measurementId: number;
}

export function MeasurementChart({
  series,
  visibleSeriesIds,
  measurements,
  selectedMeasurementId,
  chartSectionRef,
  shown = true,
}: MeasurementChartProps) {
  const chartRef = useRef<ChartJS<"line", Point[], unknown> | null>(null);

  const data = useMemo<ChartData<"line", Point[], unknown>>(() => {
    const visible = series.filter((item) => visibleSeriesIds.includes(item.id));
    return {
      datasets: visible.map((item, index) => ({
        label: item.unit ? `${item.name} (${item.unit})` : item.name,
        data: measurements
          .filter((measurement) => measurement.seriesId === item.id)
          .map((measurement) => ({ x: measurement.timestamp, y: measurement.value, measurementId: measurement.id })),
        borderColor: item.color,
        backgroundColor: item.color,
        pointStyle: pointStyleOf(item.icon),
        borderDash: BORDER_DASH[index % BORDER_DASH.length],
        pointRadius: (ctx: ScriptableContext<"line">) => {
          const raw = ctx.raw as Point | undefined;
          return raw?.measurementId === selectedMeasurementId ? 11 : 4;
        },
        pointBorderWidth: (ctx: ScriptableContext<"line">) => {
          const raw = ctx.raw as Point | undefined;
          return raw?.measurementId === selectedMeasurementId ? 3 : 1.5;
        },
        pointHoverRadius: 8,
        tension: 0,
      })),
    };
  }, [measurements, selectedMeasurementId, series, visibleSeriesIds]);

  const options = useMemo<ChartOptions<"line">>(
    () => ({
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "nearest", intersect: false },
      plugins: {
        legend: { labels: { usePointStyle: true, color: "#0f172a" } },
        title: { display: false, text: "Pomiary" },
      },
      scales: {
        x: {
          type: "time",
          adapters: { date: { locale: pl } },
          time: {
            tooltipFormat: "dd.MM.yyyy HH:mm:ss",
            displayFormats: { minute: "HH:mm", hour: "dd.MM HH:mm", day: "dd.MM.yyyy" },
          },
          title: { display: true, text: "Czas pomiaru", color: "#0f172a" },
          ticks: { color: "#334155", maxRotation: 0 },
          grid: { color: "#e2e8f0" },
        },
        y: {
          type: "linear",
          title: { display: true, text: "Wartość pomiaru", color: "#0f172a" },
          ticks: { color: "#334155" },
          grid: { color: "#e2e8f0" },
        },
      },
    }),
    [],
  );

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) {
      return;
    }
    if (selectedMeasurementId == null) {
      chart.setActiveElements([]);
      chart.tooltip?.setActiveElements([], { x: 0, y: 0 });
      chart.update("none");
      return;
    }
    let found: { datasetIndex: number; index: number } | null = null;
    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const points = dataset.data as Point[];
      const index = points.findIndex((point) => point.measurementId === selectedMeasurementId);
      if (index >= 0) {
        found = { datasetIndex, index };
      }
    });
    if (!found) {
      return;
    }
    chart.setActiveElements([found]);
    chart.tooltip?.setActiveElements([found], { x: 0, y: 0 });
    chart.update("none");
  }, [selectedMeasurementId, measurements]);

  useEffect(() => {
    const resize = () => chartRef.current?.resize();
    const onBeforePrint = () => {
      window.requestAnimationFrame(() => {
        resize();
        window.requestAnimationFrame(resize);
      });
    };
    const printMedia = window.matchMedia("print");
    const onPrintMedia = () => {
      if (printMedia.matches) {
        onBeforePrint();
      }
    };
    window.addEventListener("beforeprint", onBeforePrint);
    printMedia.addEventListener("change", onPrintMedia);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      printMedia.removeEventListener("change", onPrintMedia);
    };
  }, []);

  useEffect(() => {
    if (!shown) {
      return;
    }
    const frame = window.requestAnimationFrame(() => chartRef.current?.resize());
    return () => window.cancelAnimationFrame(frame);
  }, [shown]);

  return (
    <section className="card" aria-labelledby="chart-heading" ref={chartSectionRef as Ref<HTMLElement>}>
      <h2 id="chart-heading">Wykres pomiarów</h2>
      <div
        className="chart-container"
        role="img"
        aria-label="Wykres szeregów czasowych prezentujący wybrane serie pomiarowe"
      >
        {visibleSeriesIds.length === 0 || measurements.length === 0 ? (
          <p>Brak pomiarów dla wybranych filtrów.</p>
        ) : (
          <Line ref={chartRef} data={data} options={options} />
        )}
      </div>
    </section>
  );
}
