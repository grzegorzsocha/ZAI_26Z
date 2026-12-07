import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#0f3d68" },
    secondary: { main: "#0f766e" },
    background: { default: "#f3f6f9", paper: "#ffffff" },
    text: { primary: "#0f172a", secondary: "#334155" },
    error: { main: "#b91c1c" },
    success: { main: "#166534" },
  },
  typography: {
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    h1: { fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25 },
    h2: { fontSize: "1.2rem", fontWeight: 700 },
  },
  shape: { borderRadius: 10 },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { textTransform: "none", fontWeight: 600, minHeight: 40 },
      },
    },
    MuiCssBaseline: {
      styleOverrides: {
        body: { overflowX: "hidden" },
      },
    },
  },
});
