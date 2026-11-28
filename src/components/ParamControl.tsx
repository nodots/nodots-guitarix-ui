import { Box, FormControl, FormControlLabel, InputLabel, MenuItem, Select, Slider, Stack, Switch, Typography } from "@mui/material";
import { numberValue, useEngineStore } from "../engine/EngineContext";
import type { ParamInfo } from "../model/params";

/** Slider positions for log-scale parameters. */
const LOG_STEPS = 1000;

/** At most 0, 1 or 2 decimals by magnitude, without trailing zeros. */
export function formatNumber(v: number): string {
  const abs = Math.abs(v);
  const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
  return String(Number(v.toFixed(digits)));
}

/** Maps a slider position 0..LOG_STEPS to lower..upper on a log scale, rounded to 4 significant digits. */
export function logValue(position: number, lower: number, upper: number): number {
  const v = lower * Math.pow(upper / lower, position / LOG_STEPS);
  return Number(v.toPrecision(4));
}

export function logPosition(value: number, lower: number, upper: number): number {
  const clamped = Math.min(upper, Math.max(lower, value));
  return Math.round((Math.log(clamped / lower) / Math.log(upper / lower)) * LOG_STEPS);
}

/** One engine parameter as a slider, select or switch. `label` names it for screen readers and tests. */
export function ParamControl({ param, value, label }: { param: ParamInfo; value: unknown; label: string }) {
  const store = useEngineStore();
  const v = numberValue(value);
  const id = `param-${param.id}`;

  if (param.kind === "Bool") {
    return (
      <FormControlLabel
        control={<Switch checked={Boolean(v)} onChange={(_, c) => store.setParam(param.id, c ? 1 : 0)} inputProps={{ "aria-label": label }} />}
        label={param.name}
      />
    );
  }

  if ((param.kind === "Enum" || param.kind === "FloatEnum") && param.options) {
    return (
      <FormControl fullWidth size="small">
        <InputLabel id={`${id}-label`}>{param.name}</InputLabel>
        <Select
          labelId={`${id}-label`}
          label={param.name}
          value={param.options[v] ? v : ""}
          inputProps={{ "aria-label": label }}
          onChange={(e) => store.setParam(param.id, Number(e.target.value))}
        >
          {param.options.map((o, i) => (
            <MenuItem key={o.id} value={i}>
              {o.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    );
  }

  if (param.lower === undefined || param.upper === undefined) return null;
  const { lower, upper } = param;
  const log = param.logScale && lower > 0 && upper > lower;

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" gap={1}>
        <Typography variant="body2" id={`${id}-name`}>
          {param.name}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }} aria-label={`${label} value`}>
          {formatNumber(v)}
        </Typography>
      </Stack>
      {log ? (
        <Slider
          aria-label={label}
          min={0}
          max={LOG_STEPS}
          step={1}
          value={logPosition(v, lower, upper)}
          getAriaValueText={(pos) => formatNumber(logValue(pos, lower, upper))}
          onChange={(_, pos) => store.setParam(param.id, logValue(Array.isArray(pos) ? (pos[0] ?? 0) : pos, lower, upper))}
        />
      ) : (
        <Slider
          aria-label={label}
          min={lower}
          max={upper}
          step={param.kind === "Int" ? 1 : (param.step ?? (upper - lower) / 100)}
          value={Math.min(upper, Math.max(lower, v))}
          onChange={(_, nv) => store.setParam(param.id, Array.isArray(nv) ? (nv[0] ?? v) : nv)}
        />
      )}
    </Box>
  );
}
