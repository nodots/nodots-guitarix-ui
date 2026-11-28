import { List, ListItem, ListItemText, Paper, Switch, Typography } from "@mui/material";
import { numberValue, useEngine, useEngineStore } from "../engine/EngineContext";

export function RackPanel() {
  const { rack, pluginNames, values, params } = useEngine();
  const store = useEngineStore();
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="h6" component="h2">
        Effects
      </Typography>
      <List dense aria-label="Effects rack">
        {rack.map((unit) => {
          const id = `${unit}.on_off`;
          const name = pluginNames.get(unit) ?? unit;
          if (!params.has(id)) return null;
          const on = Boolean(numberValue(values[id]));
          return (
            <ListItem
              key={unit}
              disableGutters
              secondaryAction={<Switch edge="end" checked={on} onChange={(_, c) => store.setParam(id, c ? 1 : 0)} inputProps={{ "aria-label": name }} />}
            >
              <ListItemText primary={name} secondary={on ? "On" : "Off"} />
            </ListItem>
          );
        })}
      </List>
    </Paper>
  );
}
