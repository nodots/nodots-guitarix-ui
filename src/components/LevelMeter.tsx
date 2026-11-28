import { Box, LinearProgress, Paper, Stack, Typography } from "@mui/material";
import { useEngine } from "../engine/EngineContext";

/** Meter floor in dBFS; quieter peaks show an empty bar. */
const FLOOR_DB = -60;

function toDb(peak: number): number {
  return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}

function Bar({ label, peak }: { label: string; peak: number }) {
  const db = toDb(peak);
  const clipping = peak >= 1;
  const pct = Number.isFinite(db) ? Math.max(0, Math.min(100, ((db - FLOOR_DB) / -FLOOR_DB) * 100)) : 0;
  return (
    <Stack direction="row" alignItems="center" spacing={1.5}>
      <Typography variant="body2" sx={{ width: 16 }}>
        {label}
      </Typography>
      <Box sx={{ flex: 1 }}>
        <LinearProgress
          variant="determinate"
          value={pct}
          color={clipping ? "error" : "secondary"}
          sx={{ height: 12, borderRadius: 6, bgcolor: "action.hover", "& .MuiLinearProgress-bar": { transition: "none" } }}
          aria-label={`Output ${label}`}
        />
      </Box>
      <Typography variant="body2" color={clipping ? "error" : "text.secondary"} sx={{ width: 76, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
        {Number.isFinite(db) ? `${db.toFixed(1)} dB` : "–∞ dB"}
      </Typography>
    </Stack>
  );
}

export function LevelMeter() {
  const { meters } = useEngine();
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="h6" component="h2" gutterBottom>
        Output
      </Typography>
      <Stack spacing={1}>
        <Bar label="L" peak={meters.left} />
        <Bar label="R" peak={meters.right} />
      </Stack>
    </Paper>
  );
}
