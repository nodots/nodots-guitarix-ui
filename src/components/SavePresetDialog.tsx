import { useState } from "react";
import { Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from "@mui/material";
import { useEngine, useEngineStore } from "../engine/EngineContext";

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: (bank: string, preset: string) => void;
}

/** Save the current settings under a name, in a writable bank or a new one. */
export function SavePresetDialog({ open, onClose, onSaved }: Props) {
  const { banks, current } = useEngine();
  const store = useEngineStore();
  const writable = banks.filter((b) => b.mutable).map((b) => b.name);
  const startBank = writable.includes(current.bank) ? current.bank : (writable[0] ?? "");
  const [bank, setBank] = useState(startBank);
  const [name, setName] = useState(current.preset);
  const [presetsInBank, setPresetsInBank] = useState<readonly string[]>([]);

  const readOnly = banks.some((b) => b.name === bank.trim() && !b.mutable);
  const replaces = presetsInBank.includes(name.trim());
  const valid = bank.trim() !== "" && name.trim() !== "" && !readOnly;

  const chooseBank = (value: string) => {
    setBank(value);
    const known = banks.find((b) => b.name === value.trim());
    if (known) {
      store
        .showBank(known.name)
        .then(() => setPresetsInBank(store.getSnapshot().presets[known.name] ?? []))
        .catch((e: unknown) => console.error("guitarix:", e));
    } else {
      setPresetsInBank([]);
    }
  };

  const save = () => {
    store.savePresetAs(bank, name);
    onSaved(bank.trim(), name.trim());
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="save-preset-title"
      TransitionProps={{ onEnter: () => chooseBank(startBank) }}
    >
      <DialogTitle id="save-preset-title">Save preset</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Autocomplete
            freeSolo
            options={writable}
            value={bank}
            inputValue={bank}
            onInputChange={(_, v) => chooseBank(v)}
            renderInput={(params) => <TextField {...params} label="Bank" helperText="Pick a bank or type a new name" />}
          />
          <TextField
            label="Preset name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && valid) save();
            }}
          />
          {readOnly && <Alert severity="error">{bank.trim()} is a factory bank and can't be changed.</Alert>}
          {!readOnly && replaces && (
            <Alert severity="warning">
              Replaces the existing preset {name.trim()} in {bank.trim()}.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={!valid}>
          {replaces ? "Replace" : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
