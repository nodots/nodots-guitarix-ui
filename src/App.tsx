import { useMemo } from "react";
import { Alert, Box, CssBaseline, ThemeProvider, useMediaQuery } from "@mui/material";
import { makeTheme } from "./theme";
import { useEngine, useEngineStore } from "./engine/EngineContext";
import { TopBar } from "./components/TopBar";
import { PresetPanel } from "./components/PresetPanel";
import { AmpPanel } from "./components/AmpPanel";
import { RackPanel } from "./components/RackPanel";
import { TunerPanel } from "./components/TunerPanel";
import { LevelMeter } from "./components/LevelMeter";
import { CoachPanel } from "./components/CoachPanel";

function Layout() {
  const { error, status, engineMessage } = useEngine();
  const store = useEngineStore();
  return (
    <Box sx={{ minHeight: "100%", display: "flex", flexDirection: "column" }}>
      <TopBar />
      {error && (
        <Alert severity="error" sx={{ mx: 2, mt: 2 }}>
          {error}
        </Alert>
      )}
      {engineMessage && (
        <Alert severity="error" sx={{ mx: 2, mt: 2 }} onClose={() => store.dismissMessage()}>
          Guitarix: {engineMessage}
        </Alert>
      )}
      {status !== "open" && !error && (
        <Alert severity="warning" sx={{ mx: 2, mt: 2 }}>
          Not connected to the Guitarix engine. Retrying.
        </Alert>
      )}
      <Box
        component="main"
        sx={{
          p: 2,
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", md: "minmax(220px, 1fr) 2fr", lg: "minmax(240px, 1fr) 2fr minmax(280px, 1fr)" },
          alignItems: "start",
        }}
      >
        <Box sx={{ gridRow: { md: "span 2", lg: "auto" }, height: { md: "calc(100vh - 120px)" }, minHeight: 320 }}>
          <PresetPanel />
        </Box>
        <Box sx={{ display: "grid", gap: 2, minWidth: 0 }}>
          <AmpPanel />
          <CoachPanel />
        </Box>
        <Box sx={{ display: "grid", gap: 2, minWidth: 0 }}>
          <TunerPanel />
          <LevelMeter />
          <RackPanel />
        </Box>
      </Box>
    </Box>
  );
}

export function App() {
  const prefersLight = useMediaQuery("(prefers-color-scheme: light)");
  const view = new URLSearchParams(window.location.search).get("view") === "tv" ? "tv" : "tablet";
  const theme = useMemo(() => makeTheme(view, prefersLight ? "light" : "dark"), [view, prefersLight]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Layout />
    </ThemeProvider>
  );
}
