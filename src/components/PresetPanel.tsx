import { useEffect, useState } from "react";
import {
  Button,
  FormControl,
  InputLabel,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { useEngine, useEngineStore } from "../engine/EngineContext";
import { SavePresetDialog } from "./SavePresetDialog";

export function PresetPanel() {
  const { banks, presets, current, status } = useEngine();
  const store = useEngineStore();
  const [bank, setBank] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const shown = bank || current.bank;
  const canSave = store.canSaveCurrent();

  useEffect(() => {
    if (shown) void store.showBank(shown).catch((e: unknown) => console.error("guitarix:", e));
  }, [shown, store]);

  return (
    <Paper variant="outlined" sx={{ p: 2, height: "100%", display: "flex", flexDirection: "column", gap: 1.5, minHeight: 0 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap">
        <Typography variant="h6" component="h2">
          Presets
        </Typography>
        <Stack direction="row" gap={1}>
          <Tooltip title={canSave ? `Overwrite ${current.preset}` : "Factory presets are read-only. Use Save as."}>
            <span>
              <Button
                variant="outlined"
                disabled={!canSave || status !== "open"}
                onClick={() => {
                  store.saveCurrent();
                  setSaved(`Saved ${current.preset}`);
                }}
              >
                Save
              </Button>
            </span>
          </Tooltip>
          <Button variant="contained" disabled={status !== "open"} onClick={() => setSaving(true)}>
            Save as
          </Button>
        </Stack>
      </Stack>
      <FormControl fullWidth size="small">
        <InputLabel id="bank-label">Bank</InputLabel>
        <Select
          labelId="bank-label"
          id="bank"
          label="Bank"
          value={banks.some((b) => b.name === shown) ? shown : ""}
          onChange={(e) => setBank(e.target.value)}
        >
          {banks.map((b) => (
            <MenuItem key={b.name} value={b.name}>
              {b.name}
              {b.mutable ? "" : " (factory)"}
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
      {saving && (
        <SavePresetDialog
          open
          onClose={() => setSaving(false)}
          onSaved={(savedBank, savedName) => {
            setSaving(false);
            setBank(savedBank);
            setSaved(`Saved ${savedName} in ${savedBank}`);
          }}
        />
      )}
      <Snackbar
        open={saved !== null}
        autoHideDuration={3000}
        // The click that saved also counts as a click away; only the timeout closes it.
        onClose={(_, reason) => {
          if (reason !== "clickaway") setSaved(null);
        }}
        message={saved ?? ""}
      />
    </Paper>
  );
}
