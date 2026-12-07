import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { FilterBar } from "../components/FilterBar";
import { MeasurementChart } from "../components/MeasurementChart";
import { MeasurementTable } from "../components/MeasurementTable";
import { useMonitoring, type MeasurementView } from "../monitoring";

const PATHS: Record<MeasurementView, string> = {
  all: "/",
  chart: "/wykres",
  table: "/tabela",
};

const TITLES: Record<MeasurementView, string> = {
  all: "Przegląd pomiarów",
  chart: "Wykres pomiarów",
  table: "Tabela pomiarów",
};

export function MeasurementsPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const mode: MeasurementView = pathname === "/wykres" ? "chart" : pathname === "/tabela" ? "table" : "all";
  const monitoring = useMonitoring();
  const viewClass = mode === "chart" ? "view-chart" : mode === "table" ? "view-table" : "view-all";

  return (
    <Box className={viewClass} sx={{ minWidth: 0, maxWidth: "100%" }}>
      <Typography component="h1" variant="h1" sx={{ mb: 0.5 }}>
        {TITLES[mode]}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        Historia pomiarów jest już wczytana. Nowe wyniki dopisują się same, gdy wyśle je czujnik. Kliknięcie wiersza wyróżnia punkt na wykresie.
      </Typography>
      <Tabs
        className="no-print"
        value={mode}
        onChange={(_event, value: MeasurementView) => navigate(PATHS[value])}
        variant="scrollable"
        allowScrollButtonsMobile
        aria-label="Widoki pomiarów"
        sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}
      >
        <Tab label="Przegląd" value="all" />
        <Tab label="Wykres" value="chart" />
        <Tab label="Tabela" value="table" />
      </Tabs>
      {monitoring.loading && monitoring.series.length === 0 ? null : (
        <>
      <FilterBar
        series={monitoring.series}
        visibleSeriesIds={monitoring.visibleSeriesIds}
        dateFrom={monitoring.dateFrom}
        dateTo={monitoring.dateTo}
        onToggleSeries={monitoring.toggleSeries}
        onShowAll={monitoring.showAllSeries}
        onClearSeries={monitoring.clearSeries}
        onDateFrom={monitoring.setDateFrom}
        onDateTo={monitoring.setDateTo}
        onQuickRange={monitoring.applyQuickRange}
        onReset={monitoring.resetFilters}
      />
      <div className="chart-section">
        <MeasurementChart
          series={monitoring.series}
          visibleSeriesIds={[...monitoring.visibleSeriesIds]}
          measurements={monitoring.measurements}
          selectedMeasurementId={monitoring.selectedMeasurementId}
          chartSectionRef={monitoring.chartSectionRef}
          shown={mode !== "table"}
        />
      </div>
      <div className="table-section">
        <MeasurementTable
          series={monitoring.series}
          measurements={monitoring.measurements}
          sensors={monitoring.sensors}
          selectedMeasurementId={monitoring.selectedMeasurementId}
          onSelect={monitoring.selectMeasurement}
        />
      </div>
        </>
      )}
      <Typography component="p" color="text.secondary" className="no-print" sx={{ mt: 2 }}>
        System Monitoringu IoT. Wydruk pokazuje wykres i tabelę z tej strony, bez menu i filtrów.
      </Typography>
      <Outlet />
    </Box>
  );
}
