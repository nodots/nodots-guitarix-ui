import { useState } from "react";
import { Box, Collapse, IconButton, List, ListItem, ListItemText, Paper, Stack, Switch, Typography } from "@mui/material";
import { numberValue, useEngine, useEngineStore } from "../engine/EngineContext";
import { effectControls } from "../model/params";
import { ParamControl } from "./ParamControl";

function Chevron({ open }: { open: boolean }) {
  return (
    <Box
      component="svg"
      viewBox="0 0 24 24"
      aria-hidden
      sx={{ width: 20, height: 20, transform: open ? "rotate(90deg)" : "none", transition: "transform 120ms" }}
    >
      <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Box>
  );
}

export function RackPanel() {
  const { rack, pluginNames, values, params } = useEngine();
  const store = useEngineStore();
  const [openUnit, setOpenUnit] = useState<string | null>(null);

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="h6" component="h2">
        Effects
      </Typography>
      <List dense aria-label="Effects rack">
        {rack.map((unit) => {
          const onId = `${unit}.on_off`;
          if (!params.has(onId)) return null;
          const name = pluginNames.get(unit) ?? unit;
          const on = Boolean(numberValue(values[onId]));
          // The amp head has its own panel.
          const controls = unit === "ampstack" ? [] : effectControls(params, unit);
          const open = openUnit === unit && controls.length > 0;
          return (
            <Box component="li" key={unit} sx={{ listStyle: "none", borderBottom: 1, borderColor: "divider" }}>
              <ListItem
                component="div"
                disableGutters
                secondaryAction={<Switch edge="end" checked={on} onChange={(_, c) => store.setParam(onId, c ? 1 : 0)} inputProps={{ "aria-label": name }} />}
              >
                <Stack direction="row" alignItems="center" gap={0.5} sx={{ minWidth: 0 }}>
                  {controls.length > 0 ? (
                    <IconButton
                      size="small"
                      aria-label={`${name} controls`}
                      aria-expanded={open}
                      onClick={() => setOpenUnit(open ? null : unit)}
                    >
                      <Chevron open={open} />
                    </IconButton>
                  ) : (
                    <Box sx={{ width: 34 }} />
                  )}
                  <ListItemText primary={name} secondary={on ? "On" : "Off"} />
                </Stack>
              </ListItem>
              <Collapse in={open} unmountOnExit>
                <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", pb: 2, pl: 5, pr: 1 }}>
                  {controls.map((p) => (
                    <ParamControl key={p.id} param={p} value={values[p.id]} label={`${name} ${p.name}`} />
                  ))}
                </Box>
              </Collapse>
            </Box>
          );
        })}
      </List>
    </Paper>
  );
}
