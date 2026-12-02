# herdr-app mode (herdr-obsidian modal)

A modal view for the herdr-app window. It is separate from the terminal app in the repo root: the modal browses and edits the vault itself and does not start `herdr-obsidian.exe`.

## Layout

- **Header**: `herdr-obsidian` title, Connected / Disconnected state, Refresh, Add vault folder, Vaults (settings), Close. Hover and tooltips on every icon button.
- **Explorer** (left): vault tree with folders and notes, a search box, a New note and New folder button, and a collapse button. Drag the centre handle to resize (220–480 px). Collapsed, it is a narrow rail with an expand button.
- **Viewer** (right): note title with a breadcrumb and last-write time, Edit / Read toggle, Save, Reload and Overwrite (on a save conflict). Notes are rendered as Markdown; fenced code blocks are read-only editors with syntax colour and a language label.

## Using it

- Open it from the command palette: `herdr-obsidian: open`, or `herdr-app do mod.open --name herdr-obsidian`.
- Vaults come from Obsidian's own list (`%APPDATA%\obsidian\obsidian.json`). Use **+** in the header to add another folder; it is remembered.
- Search matches note names across the vault. Clear the box to return to the tree.
- Right-click an item for New note here / New folder here, Rename, Delete, Copy path, Show in Explorer. Delete moves the item to the Recycle Bin; click it twice to confirm.
- Edit mode: `Ctrl+S` saves. Unsaved changes show a `●` after the title. Opening another note saves first. If the file changed on disk, choose **Reload** (take the disk text) or **Overwrite** (keep your text).
- `Esc` cancels a rename, otherwise closes the modal.

## Installing the mode

herdr-app reads modes from `%USERPROFILE%\.config\herdr-app\mods\<name>\`. The repo keeps the source in `herdr-app/mods/herdr-obsidian/`. Link the two so edits land in the repo:

```powershell
New-Item -ItemType Junction -Path "$env:USERPROFILE\.config\herdr-app\mods\herdr-obsidian" -Target "C:\work\app\herdr-obsidian\herdr-app\mods\herdr-obsidian"
```

Generated files (`gpui-kit.d.ts`, `jsconfig.json`) are written by herdr-app and are ignored by git.

## Requirements

- herdr-app (Windows)
- Obsidian is optional; the vault list also works with folders added by hand
- PowerShell (used to list and change files)
