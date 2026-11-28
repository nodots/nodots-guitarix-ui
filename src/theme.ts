import { createTheme, responsiveFontSizes, type Theme } from "@mui/material/styles";

/**
 * Dark by default: the rig is used in a dim office, on an iPad on a stand or a TV.
 * `?view=tv` raises the base size for reading from across the room.
 */
export function makeTheme(view: "tablet" | "tv", mode: "dark" | "light"): Theme {
  return responsiveFontSizes(
    createTheme({
      palette: {
        mode,
        primary: { main: mode === "dark" ? "#f2a33a" : "#b8650a" },
        secondary: { main: mode === "dark" ? "#5fb3d1" : "#1f6f8b" },
        background: mode === "dark" ? { default: "#121314", paper: "#1c1d1f" } : { default: "#f4f3f1", paper: "#ffffff" },
      },
      shape: { borderRadius: 10 },
      typography: {
        fontSize: view === "tv" ? 20 : 15,
        fontFamily: '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
        h1: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif', fontWeight: 600 },
        h2: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif', fontWeight: 600 },
        h6: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif', fontWeight: 600 },
      },
      components: {
        MuiSlider: { styleOverrides: { thumb: { width: 26, height: 26 } } },
        MuiSwitch: { defaultProps: { size: "medium" } },
        MuiListItemButton: { styleOverrides: { root: { minHeight: 48 } } },
      },
    }),
  );
}
