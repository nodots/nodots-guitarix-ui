import { Box, Paper, Stack, Typography } from "@mui/material";
import { useCoach, type CoachState } from "../coach/useCoach";
import { chordLabel, formatPosition } from "../coach/snapshot";

function ChordBox({ label, chord, color }: { label: string; chord: string; color: string }) {
  return (
    <Box sx={{ flex: 1, textAlign: "center" }}>
      <Typography variant="overline" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h2" component="p" aria-label={`${label} chord`} sx={{ lineHeight: 1.1, color }}>
        {chord}
      </Typography>
    </Box>
  );
}

/** What the coach shows, from its latest snapshot. Separate from the stream so it can be rendered in tests. */
export function CoachView({ status, snapshot }: CoachState) {
  let body;
  if (status === "offline" && !snapshot) {
    body = <Typography color="text.secondary">Coach not running.</Typography>;
  } else if (!snapshot) {
    body = <Typography color="text.secondary">Connecting…</Typography>;
  } else if (snapshot.position === null) {
    body = (
      <Typography color="text.secondary">
        Play “{snapshot.title}” and the coach will follow it. You: {chordLabel(snapshot.played)}
      </Typography>
    );
  } else {
    const youColor = snapshot.match === true ? "success.main" : snapshot.match === false ? "error.main" : "text.primary";
    const score = snapshot.checked > 0 ? Math.round((100 * snapshot.matched) / snapshot.checked) : null;
    body = (
      <Stack spacing={1}>
        <Typography variant="body2" color="text.secondary">
          {snapshot.title} · {formatPosition(snapshot.position)}
        </Typography>
        <Stack direction="row" spacing={2}>
          <ChordBox label="Song" chord={chordLabel(snapshot.song)} color="text.primary" />
          <ChordBox label="You" chord={chordLabel(snapshot.played)} color={youColor} />
        </Stack>
        <Typography aria-label="Feedback" sx={{ minHeight: "1.5em", color: youColor }}>
          {snapshot.match === true && "✓ Right chord"}
          {snapshot.match === false && `✗ Chord is ${chordLabel(snapshot.song)}, not ${chordLabel(snapshot.played)}`}
        </Typography>
        <Stack direction="row" justifyContent="space-between">
          <Typography variant="body2" color="text.secondary" aria-label="Next chord">
            {snapshot.next ? `Next: ${chordLabel(snapshot.next.chord)} in ${snapshot.next.in.toFixed(1)} s` : "Next: –"}
          </Typography>
          <Typography variant="body2" color="text.secondary" aria-label="Score">
            {score === null ? "Score: –" : `Score: ${score}%`}
          </Typography>
        </Stack>
      </Stack>
    );
  }
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
        Coach
      </Typography>
      {body}
    </Paper>
  );
}

export function CoachPanel() {
  return <CoachView {...useCoach()} />;
}
