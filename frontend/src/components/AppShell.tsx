import { useState } from "react";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import ShowChartOutlinedIcon from "@mui/icons-material/ShowChartOutlined";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import Tooltip from "@mui/material/Tooltip";
import type { ConnectionStatus } from "../hooks/useEventSource";
import { useMonitoring } from "../monitoring";

const DRAWER_WIDTH = 248;

const NAV = [
  { to: "/", label: "Przegląd", icon: <DashboardOutlinedIcon /> },
  { to: "/wykres", label: "Wykres", icon: <ShowChartOutlinedIcon /> },
  { to: "/tabela", label: "Tabela", icon: <TableChartOutlinedIcon /> },
];

const STATUS_TEXT: Record<ConnectionStatus, string> = {
  connecting: "Łączenie",
  open: "Na żywo",
  error: "Brak połączenia",
};

const STATUS_HINT =
  "Połączenie z czujnikami. Nowe pomiary dopisują się same, bez odświeżania strony. Historia, którą już widać, została wczytana wcześniej.";

export function AppShell() {
  const { token, logout, connectionStatus, loading, error } = useMonitoring();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const showPrint = pathname === "/" || pathname === "/wykres" || pathname === "/tabela";

  const items = token
    ? [...NAV, { to: "/admin", label: "Administracja", icon: <AdminPanelSettingsOutlinedIcon /> }]
    : NAV;

  const drawer = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Toolbar sx={{ alignItems: "flex-start", flexDirection: "column", justifyContent: "center", py: 2 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
          Monitoring IoT
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Serie pomiarowe
        </Typography>
      </Toolbar>
      <Divider />
      <List component="nav" aria-label="Sekcje aplikacji" sx={{ px: 1, py: 1 }}>
        {items.map((item) => (
          <ListItemButton
            key={item.to}
            component={NavLink}
            to={item.to}
            end={item.to === "/"}
            onClick={() => setMenuOpen(false)}
            sx={{
              borderRadius: 2,
              mb: 0.5,
              "&.active": {
                bgcolor: "primary.main",
                color: "primary.contrastText",
                "&:hover": { bgcolor: "primary.dark" },
              },
            }}
          >
            <ListItemIcon sx={{ color: "inherit", minWidth: 40 }} aria-hidden="true">
              {item.icon}
            </ListItemIcon>
            <ListItemText primary={item.label} />
          </ListItemButton>
        ))}
      </List>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", maxWidth: "100%" }}>
      <a className="skip-link" href="#tresc">
        Przejdź do treści
      </a>
      <Box component="nav" aria-label="Menu boczne" className="no-print" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: 0 }}>
        <Drawer
          variant="temporary"
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ display: { xs: "block", md: "none" }, "& .MuiDrawer-paper": { width: DRAWER_WIDTH, boxSizing: "border-box" } }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{ display: { xs: "none", md: "block" }, "& .MuiDrawer-paper": { width: DRAWER_WIDTH, boxSizing: "border-box" } }}
        >
          {drawer}
        </Drawer>
      </Box>
      <Box sx={{ flexGrow: 1, minWidth: 0, display: "flex", flexDirection: "column", maxWidth: "100%" }}>
        <AppBar position="static" color="primary" elevation={0} className="no-print">
          <Toolbar sx={{ gap: 1, flexWrap: "wrap", py: 1 }}>
            <IconButton
              color="inherit"
              edge="start"
              aria-label="Otwórz menu"
              onClick={() => setMenuOpen(true)}
              sx={{ display: { md: "none" } }}
            >
              <MenuIcon />
            </IconButton>
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography component="p" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                System Monitoringu IoT
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Podgląd szeregów czasowych
              </Typography>
            </Box>
            <Tooltip title={STATUS_HINT}>
              <Typography
                className={`status-pill ${connectionStatus}`}
                component="p"
                aria-live="polite"
                sx={{
                  m: 0,
                  color: connectionStatus === "open" ? "#14532d" : connectionStatus === "error" ? "#7f1d1d" : "#78350f",
                  bgcolor: connectionStatus === "open" ? "#dcfce7" : connectionStatus === "error" ? "#fee2e2" : "#fef3c7",
                  borderColor: "transparent",
                }}
              >
                <span className="status-dot" aria-hidden="true" />
                <span>{STATUS_TEXT[connectionStatus]}</span>
              </Typography>
            </Tooltip>
            {showPrint ? (
              <Button color="inherit" variant="outlined" onClick={() => window.print()} sx={{ borderColor: "rgba(255,255,255,0.7)", color: "#fff" }}>
                Drukuj raport
              </Button>
            ) : null}
            {token ? (
              <Button color="inherit" variant="outlined" onClick={() => void logout()} sx={{ borderColor: "rgba(255,255,255,0.7)", color: "#fff" }}>
                Wyloguj
              </Button>
            ) : (
              <Button component={NavLink} to="/login" color="inherit" variant="outlined" sx={{ borderColor: "rgba(255,255,255,0.7)", color: "#fff" }}>
                Zaloguj jako administrator
              </Button>
            )}
          </Toolbar>
        </AppBar>
        <Box component="main" id="tresc" sx={{ flexGrow: 1, minWidth: 0, width: "100%", p: { xs: 1.5, sm: 3 } }}>
          <Box sx={{ width: "100%", maxWidth: 1120, mx: "auto" }}>
            {loading ? (
              <Typography component="p" color="text.secondary" role="status" sx={{ mb: 2 }}>
                Ładowanie danych…
              </Typography>
            ) : null}
            {error ? (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            ) : null}
            <Outlet />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
