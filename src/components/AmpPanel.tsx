import { Box, FormControl, FormControlLabel, InputLabel, MenuItem, Paper, Select, Slider, Stack, Switch, Typography } from "@mui/material";
import { numberValue, useEngine, useEngineStore } from "../engine/EngineContext";
import { AMP_KNOBS, AMP_SELECTS, MASTER_ID, MASTER_MAX_DB } from "../model/controls";

function formatValue(v: number, step: number | undefined): string {
  const digits = step !== undefined && step < 0.1 ? 2 : 1;
  return v.toFixed(digits);
}

export function AmpPanel() {
  const { params, values } = useEngine();
  const store = useEngineStore();
  const master = params.get(MASTER_ID);

  return (
    <Paper variant="outlined" sx={{ p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
      <Typography variant="h6" component="h2">
        Amp
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 2 }}>
        {AMP_SELECTS.map((s) => {
          const info = params.get(s.id);
          if (!info?.options) return null;
          const toggle = s.toggle ? params.get(s.toggle) : undefined;
          const on = toggle ? Boolean(numberValue(values[toggle.id])) : true;
          return (
            <Stack key={s.id} spacing={0.5}>
              <FormControl fullWidth size="small" disabled={!on}>
                <InputLabel id={`${s.id}-label`}>{s.label}</InputLabel>
                <Select
                  labelId={`${s.id}-label`}
                  id={s.id}
                  label={s.label}
                  value={info.options[numberValue(values[s.id])] ? numberValue(values[s.id]) : ""}
                  onChange={(e) => store.setParam(s.id, Number(e.target.value))}
                >
                  {info.options.map((o, i) => (
                    <MenuItem key={o.id} value={i}>
                      {o.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {toggle && (
                <FormControlLabel
                  control={<Switch checked={on} onChange={(_, c) => store.setParam(toggle.id, c ? 1 : 0)} inputProps={{ "aria-label": `${s.label} on` }} />}
                  label={on ? "On" : "Off"}
                />
              )}
            </Stack>
          );
        })}
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", columnGap: 3, rowGap: 1 }}>
        {AMP_KNOBS.map((k) => {
          const info = params.get(k.id);
          if (!info || info.lower === undefined || info.upper === undefined) return null;
          const v = numberValue(values[k.id]);
          return (
            <Box key={k.id}>
              <Stack direction="row" justifyContent="space-between">
                <Typography id={`${k.id}-label`} variant="body2">
                  {k.label}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatValue(v, info.step)}
                </Typography>
              </Stack>
              <Slider
                aria-labelledby={`${k.id}-label`}
                min={info.lower}
                max={info.upper}
                step={info.step ?? 0.01}
                value={v}
                onChange={(_, nv) => store.setParam(k.id, Array.isArray(nv) ? (nv[0] ?? v) : nv)}
              />
            </Box>
          );
        })}
      </Box>
      {master && master.lower !== undefined && (
        <Box>
          <Stack direction="row" justifyContent="space-between">
            <Typography id="master-label" fontWeight={600}>
              Master
            </Typography>
            <Typography color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
              {numberValue(values[MASTER_ID]).toFixed(1)} dB
            </Typography>
          </Stack>
          <Slider
            aria-labelledby="master-label"
            min={master.lower}
            max={MASTER_MAX_DB}
            step={master.step ?? 0.1}
            value={Math.min(MASTER_MAX_DB, numberValue(values[MASTER_ID]))}
            onChange={(_, nv) => store.setParam(MASTER_ID, Array.isArray(nv) ? (nv[0] ?? 0) : nv)}
            color="secondary"
          />
        </Box>
      )}
    </Paper>
  );
}
