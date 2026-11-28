import { useState, type ReactNode } from "react";
import { Box, Button, Collapse, IconButton, List, ListItem, ListItemText, Paper, Stack, Switch, Typography } from "@mui/material";
import { numberValue, useEngine, useEngineStore } from "../engine/EngineContext";
import { AMP_UNIT } from "../engine/EngineStore";
import { effectControls } from "../model/params";
import { ParamControl } from "./ParamControl";
import { AddEffectDialog } from "./AddEffectDialog";

function Icon({ d, rotate = 0 }: { d: string; rotate?: number }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" aria-hidden sx={{ width: 20, height: 20, transform: `rotate(${rotate}deg)`, transition: "transform 120ms" }}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Box>
  );
}

const CHEVRON = "M9 6l6 6-6 6";
const ARROW_UP = "M12 19V5M6 11l6-6 6 6";
const CROSS = "M6 6l12 12M18 6L6 18";

function Rack({ title, stereo, editing }: { title: string; stereo: boolean; editing: boolean }) {
  const snap = useEngine();
  const store = useEngineStore();
  const { pluginNames, values, params } = snap;
  const rack = stereo ? snap.stereoRack : snap.rack;
  const available = stereo ? snap.available.stereo : snap.available.mono;
  const [openUnit, setOpenUnit] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  return (
    <Stack spacing={0.5}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="subtitle2" color="text.secondary">
          {title}
        </Typography>
        {editing && (
          <Button size="small" onClick={() => setAdding(true)} disabled={available.length === 0} aria-label={`Add effect to ${title}`}>
            Add effect
          </Button>
        )}
      </Stack>
      <List dense disablePadding aria-label={title}>
        {rack.map((unit, index) => {
          const onId = `${unit}.on_off`;
          if (!params.has(onId)) return null;
          const name = pluginNames.get(unit) ?? unit;
          const on = Boolean(numberValue(values[onId]));
          const isAmp = unit === AMP_UNIT;
          // The amp head has its own panel.
          const controls = isAmp ? [] : effectControls(params, unit);
          const open = openUnit === unit && controls.length > 0 && !editing;
          const aboveIsAmp = rack[index - 1] === AMP_UNIT;
          let actions: ReactNode = (
            <Switch edge="end" checked={on} onChange={(_, c) => store.setParam(onId, c ? 1 : 0)} inputProps={{ "aria-label": name }} />
          );
          if (editing && !isAmp) {
            actions = (
              <Stack direction="row" alignItems="center">
                <IconButton aria-label={`Move ${name} up`} disabled={index === 0 || aboveIsAmp} onClick={() => store.moveUnit(unit, stereo, -1)}>
                  <Icon d={ARROW_UP} />
                </IconButton>
                <IconButton aria-label={`Move ${name} down`} disabled={index === rack.length - 1} onClick={() => store.moveUnit(unit, stereo, 1)}>
                  <Icon d={ARROW_UP} rotate={180} />
                </IconButton>
                <IconButton aria-label={`Remove ${name}`} color="error" onClick={() => store.removeUnit(unit, stereo)}>
                  <Icon d={CROSS} />
                </IconButton>
                {actions}
              </Stack>
            );
          }
          return (
            <Box component="li" key={unit} sx={{ listStyle: "none", borderBottom: 1, borderColor: "divider" }}>
              <ListItem component="div" disableGutters secondaryAction={actions} sx={{ pr: editing && !isAmp ? 26 : 8 }}>
                <Stack direction="row" alignItems="center" gap={0.5} sx={{ minWidth: 0 }}>
                  {controls.length > 0 && !editing ? (
                    <IconButton size="small" aria-label={`${name} controls`} aria-expanded={open} onClick={() => setOpenUnit(open ? null : unit)}>
                      <Icon d={CHEVRON} rotate={open ? 90 : 0} />
                    </IconButton>
                  ) : (
                    <Box sx={{ width: 34, flexShrink: 0 }} />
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
        {rack.length === 0 && (
          <Typography component="li" variant="body2" color="text.secondary" sx={{ listStyle: "none", py: 1, pl: 5 }}>
            Empty
          </Typography>
        )}
      </List>
      {adding && (
        <AddEffectDialog
          effects={available}
          onClose={() => setAdding(false)}
          onPick={(id) => {
            setAdding(false);
            store.addUnit(id, stereo);
          }}
        />
      )}
    </Stack>
  );
}

export function RackPanel() {
  const { status } = useEngine();
  const [editing, setEditing] = useState(false);
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
        <Typography variant="h6" component="h2">
          Effects
        </Typography>
        <Button size="small" variant={editing ? "contained" : "outlined"} disabled={status !== "open"} onClick={() => setEditing(!editing)}>
          {editing ? "Done" : "Edit rack"}
        </Button>
      </Stack>
      <Stack spacing={2}>
        <Rack title="Effects rack" stereo={false} editing={editing} />
        <Rack title="Stereo rack" stereo editing={editing} />
      </Stack>
    </Paper>
  );
}
