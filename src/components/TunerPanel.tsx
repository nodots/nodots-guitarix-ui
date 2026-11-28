import { Box, FormControlLabel, Paper, Stack, Switch, Typography } from "@mui/material";
import { useEngine, useEngineStore } from "../engine/EngineContext";
import { noteFromSemitones } from "../model/notes";

/** Within this many cents the note reads as in tune. */
const IN_TUNE_CENTS = 5;

export function TunerPanel() {
  const { tuner, status } = useEngine();
  const store = useEngineStore();
  const note = tuner && tuner.hz > 0 ? noteFromSemitones(tuner.semitones) : null;
  const inTune = note !== null && Math.abs(note.cents) <= IN_TUNE_CENTS;

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="h6" component="h2">
          Tuner
        </Typography>
        <FormControlLabel
          control={<Switch checked={tuner !== null} disabled={status !== "open"} onChange={(_, c) => store.setTuner(c)} inputProps={{ "aria-label": "Tuner" }} />}
          label={tuner ? "On" : "Off"}
        />
      </Stack>
      {tuner && (
        <Stack alignItems="center" spacing={1} sx={{ pt: 1 }}>
          <Typography
            variant="h1"
            component="p"
            aria-label="Note"
            sx={{ fontSize: "4.5rem", lineHeight: 1, color: inTune ? "success.main" : "text.primary" }}
          >
            {note ? note.name : "–"}
            <Typography component="span" variant="h4" color="text.secondary">
              {note ? note.octave : ""}
            </Typography>
          </Typography>
          <Box sx={{ position: "relative", width: "100%", height: 14, bgcolor: "action.hover", borderRadius: 7 }} aria-hidden>
            <Box sx={{ position: "absolute", left: "50%", top: -4, bottom: -4, width: 2, bgcolor: "text.secondary" }} />
            {note && (
              <Box
                sx={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  width: 14,
                  borderRadius: 7,
                  left: `calc(${50 + note.cents}% - 7px)`,
                  bgcolor: inTune ? "success.main" : "primary.main",
                  transition: "left 80ms linear",
                }}
              />
            )}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }} aria-label="Tuner reading">
            {note ? `${note.cents > 0 ? "+" : ""}${note.cents} cents · ${tuner.hz.toFixed(1)} Hz` : "Play a note"}
          </Typography>
        </Stack>
      )}
    </Paper>
  );
}
