import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogTitle, List, ListItemButton, ListItemText, ListSubheader, TextField } from "@mui/material";
import type { AvailableEffect } from "../engine/EngineStore";

interface Props {
  effects: readonly AvailableEffect[];
  onPick: (id: string) => void;
  onClose: () => void;
}

/** Effects grouped by the engine's category, filtered by a search box. */
export function AddEffectDialog({ effects, onPick, onClose }: Props) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byCategory = new Map<string, AvailableEffect[]>();
    for (const e of effects) {
      if (q && !e.name.toLowerCase().includes(q) && !e.category.toLowerCase().includes(q)) continue;
      const category = e.category || "Other";
      byCategory.set(category, [...(byCategory.get(category) ?? []), e]);
    }
    return [...byCategory.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([category, list]) => ({
      category,
      list: list.sort((a, b) => a.name.localeCompare(b.name)),
    }));
  }, [effects, query]);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="add-effect-title" scroll="paper">
      <DialogTitle id="add-effect-title">Add effect</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        <TextField
          autoFocus
          fullWidth
          label="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          sx={{ p: 2, pb: 1 }}
        />
        <List dense sx={{ pt: 0 }}>
          {groups.map(({ category, list }) => (
            <li key={category}>
              <ul style={{ padding: 0 }}>
                <ListSubheader>{category}</ListSubheader>
                {list.map((e) => (
                  <ListItemButton key={e.id} onClick={() => onPick(e.id)}>
                    <ListItemText primary={e.name} />
                  </ListItemButton>
                ))}
              </ul>
            </li>
          ))}
          {groups.length === 0 && <ListItemText sx={{ px: 2 }} primary="No effect matches." />}
        </List>
      </DialogContent>
    </Dialog>
  );
}
