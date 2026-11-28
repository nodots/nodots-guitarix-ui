import { useEffect, useState } from "react";
import { FormControl, InputLabel, List, ListItemButton, ListItemText, MenuItem, Paper, Select, Stack, Typography } from "@mui/material";
import { useEngine, useEngineStore } from "../engine/EngineContext";

export function PresetPanel() {
  const { banks, presets, current } = useEngine();
  const store = useEngineStore();
  const [bank, setBank] = useState("");
  const shown = bank || current.bank;

  useEffect(() => {
    if (shown) void store.showBank(shown).catch((e: unknown) => console.error("guitarix:", e));
  }, [shown, store]);

  return (
    <Paper variant="outlined" sx={{ p: 2, height: "100%", display: "flex", flexDirection: "column", gap: 1.5, minHeight: 0 }}>
      <Typography variant="h6" component="h2">
        Presets
      </Typography>
      <FormControl fullWidth size="small">
        <InputLabel id="bank-label">Bank</InputLabel>
        <Select labelId="bank-label" id="bank" label="Bank" value={banks.includes(shown) ? shown : ""} onChange={(e) => setBank(e.target.value)}>
          {banks.map((b) => (
            <MenuItem key={b} value={b}>
              {b}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <Stack sx={{ overflowY: "auto", minHeight: 0, flex: 1 }}>
        <List dense disablePadding aria-label="Presets in bank">
          {(presets[shown] ?? []).map((name) => {
            const selected = shown === current.bank && name === current.preset;
            return (
              <ListItemButton key={name} selected={selected} aria-current={selected ? "true" : undefined} onClick={() => store.loadPreset(shown, name)}>
                <ListItemText primary={name} />
              </ListItemButton>
            );
          })}
        </List>
      </Stack>
    </Paper>
  );
}
