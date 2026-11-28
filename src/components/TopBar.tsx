import { AppBar, Chip, Stack, ToggleButton, ToggleButtonGroup, Toolbar, Typography } from "@mui/material";
import { useEngine, useEngineStore } from "../engine/EngineContext";
import type { EngineRunState } from "../engine/EngineStore";

const STATUS_LABEL = { open: "Connected", connecting: "Connecting", closed: "Disconnected" } as const;
const STATUS_COLOR = { open: "success", connecting: "warning", closed: "error" } as const;

export function TopBar() {
  const { status, version, current, runState } = useEngine();
  const store = useEngineStore();
  return (
    <AppBar position="sticky" color="default" elevation={0} sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Toolbar sx={{ gap: 2, flexWrap: "wrap", py: 1 }}>
        <Stack sx={{ minWidth: 0, flex: "1 1 240px" }}>
          <Typography variant="h6" component="h1" noWrap>
            {current.preset || "Guitarix"}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {current.bank ? `${current.bank} · ` : ""}Guitarix {version ?? ""}
          </Typography>
        </Stack>
        <Chip label={STATUS_LABEL[status]} color={STATUS_COLOR[status]} variant="outlined" aria-label={`Engine ${STATUS_LABEL[status]}`} />
        <ToggleButtonGroup
          exclusive
          size="large"
          value={runState}
          disabled={status !== "open"}
          aria-label="Engine state"
          onChange={(_, v: EngineRunState | null) => {
            if (v) store.setRunState(v);
          }}
        >
          <ToggleButton value="running">Play</ToggleButton>
          <ToggleButton value="bypassed">Bypass</ToggleButton>
          <ToggleButton value="stopped">Mute</ToggleButton>
        </ToggleButtonGroup>
      </Toolbar>
    </AppBar>
  );
}
