# herdr-obsidian

Open the palette and run `herdr-obsidian: open` to browse, search, read and edit the notes of an Obsidian vault in a popup. The vaults are the ones Obsidian already knows about, plus any folder you add. Notes are plain Markdown files, so any folder works.

![herdr-obsidian](preview.png)

## What you see

A popup, 960 px wide and 600 px high, centered over the window.

- **Header** (top): on the left, the vault's name (or "no vault") in grey under the title. On the right, icon buttons in this order: add vault folder, new note, new folder, refresh, settings, and the explorer toggle.
- **Explorer** (left column, collapsible to a narrow rail with an expand button and the vault icon): the folder tree of the chosen vault, folders first, with their notes below. A search field at its top filters note names; an empty query returns to the tree. "No matching notes" shows when nothing fits.
- **Note area** (right side): the Markdown note, shown as formatted text. Above it, the note's name and a status line. Before a note is picked it shows "Select a note in the explorer to read it".
- **Editor**: the same note as plain Markdown text in an input, opened with the edit icon. A Save button appears when the text is changed (dirty). If the file changed on disk, two more buttons appear: Reload (take the disk text) and Overwrite (keep the editor text and write it).
- **Settings panel** (under the header, toggled with the settings icon): a button per known vault (the open one is highlighted), and a "+ Add folder" button.
- **Context menu** on a note or folder: Open, Reveal (opens Explorer on the file), Copy path, New note, New folder, Rename, and Delete (asks for a second click: "Click again to delete").
- **Colors**: from the herdr theme (`theme()`): popover background, muted text for paths and status, accent for the selected vault.

## How it behaves

- **Opening**: reads Obsidian's vault list, adds any folders you added before, and opens the last vault you used (kept in shared state). With no vault, it shows "no vault" and asks you to add a folder.
- **Choosing a vault**: from the settings panel. The choice is kept for the next open.
- **Adding a folder**: opens a folder picker ("Choose an Obsidian vault folder"). The folder is added to the list and kept.
- **Clicking a note**: shows it. **Edit icon**: opens the editor. **Ctrl+S**: saves the open note while editing. A conflict (the file changed on disk) shows Reload and Overwrite instead of saving over the disk text silently.
- **Escape**: cancels a rename if one is open; otherwise closes the popup.
- **Creating**: a new note is named "Untitled …" and starts with a title line; a new folder is created in the chosen place.
- **Deleting**: needs a second click on the Delete item.
- **Searching**: looks at note names only, under the vault.

## Built from

- **mod.json**: `place: "none"`, `overlay: { kind: "popup", width: 960, height: 600 }`, one palette entry: title `herdr-obsidian: open`, command `mod.open`, args `{ "name": "herdr-obsidian" }`, words `herdr-obsidian obsidian vault notes`.
- **main.js** imports `View`, `div`, `svg` from `gpui-kit`; `exec`, `readTextFile`, `writeTextFile`, `pickFolder`, `shared`, `setShared`, `theme`, `props`, `closeOverlay` from `herdr`.
- **Vault list**: `readTextFile` on Obsidian's `obsidian.json` in `%APPDATA%\obsidian\` (resolved with `exec powershell` `Join-Path $env:APPDATA ...`). Its `vaults` entries give the paths.
- **Shared state keys**: `obsidian-vault` (last vault), `obsidian-extra-vaults` (folders you added).
- **Files**: read and written with `readTextFile` and `writeTextFile`. New notes are created with `writeTextFile` and a title line.
- **Programs run with `exec`**: `powershell` for listing folders and modification times, creating folders, copying text to the clipboard (`Set-Clipboard`), and renaming or deleting; `explorer.exe /select,<path>` for Reveal.
- **Shipped mods used**: none.
- **Art**: no images; the icons are `svg` glyphs from the herdr icon set.

## Watch out

- **The mod reads and writes your notes** and runs `powershell` and `explorer.exe`. Tell the person this before adding it. It only touches the vault folders you chose, but a delete removes the file.
- **Windows only as written**: the vault list is found through `%APPDATA%\obsidian\obsidian.json`, and the commands are PowerShell. macOS and Linux paths and commands are not handled; the mod will show "no vault" there.
- **Conflicts**: edits in the popup are not merged with changes made in Obsidian at the same time. Use Reload or Overwrite when the conflict appears.
- **Keys**: the save shortcut is Ctrl+S while editing. It does nothing while viewing.
- **Build check**: `herdr-app check <mod folder>` must pass before the mod is used.

## Done when

- `herdr-app check` on the mod folder passes.
- Opening the palette item shows the vault list from Obsidian; choosing a vault shows its folders and notes.
- Clicking a note shows it; the edit icon opens the editor; editing and Ctrl+S saves the file, which then shows the new text on disk.
- Adding a folder with "+ Add folder" makes it appear in the settings list and it stays after reopening the popup.
- Creating a note and then deleting it (second click) leaves the vault as it was.
- Escape closes the popup.
