# herdr-obsidian (herdr-app mod)

A modal for the herdr-app window that browses, searches, reads and edits the notes of an Obsidian vault. It is separate from the terminal app in the repo root (`herdr-obsidian.exe`): the mod works on the vault folder itself and does not start that program.

Open the palette and run `herdr-obsidian: open` (or `herdr-app do mod.open --name herdr-obsidian`).

![herdr-obsidian](preview.png)

## What you see

A popup, 960 px wide and 600 px high, centred over the window.

- **Header**: the logo tile, "herdr-obsidian" and the vault's folder name (or "no vault") under it. On the right: a Connected / Disconnected pill, then icon buttons Refresh, Add vault folder, Vaults (settings), and Close. Each has a tooltip. Close asks first, in the same confirm window as Ctrl+Q.
- **Settings panel**: under the header, opened with the Vaults button. One button per known vault (the open one is highlighted) and a "+ Add folder" button.
- **Explorer** (left): a toolbar with the folder name, New note and New folder buttons, and a collapse button. Below it, a search box ("Search notes") and the vault tree, folders first. Search replaces the tree with a flat list of matching note names, or "No matching notes". Collapsed, the explorer is a narrow rail with the expand button and a folder icon. Drag the divider to resize it.
- **Viewer** (right): the note's title (with "  ●" when there are unsaved changes), a status line, and the note as rendered Markdown. Before a note is picked it shows "Your knowledge space" and "Select a note in the explorer to read it".
- **Editor**: the Edit icon switches the viewer to a Markdown text editor. Save appears when the text is changed. If the file changed on disk, Reload (take the disk text) and Overwrite (write the editor text) appear.
- **Context menu** on a note or folder: Open, New note here, New folder here, Rename, Delete, Copy path, Show in Explorer. Delete asks for a second click ("Click again to delete").
- **Colours**: from `theme()`. Accent blue for the selected vault and links, yellow for folders, green for the Connected dot.

## How it behaves

- **Opening**: reads Obsidian's vault list plus the folders added before, and opens the last vault used. With no vault it shows "no vault".
- **Choosing a vault**: from the settings panel. The choice is kept in shared state (`obsidian-vault`).
- **Adding a folder**: a folder picker ("Choose an Obsidian vault folder"). The folder is kept in `obsidian-extra-vaults`.
- **Opening a note**: click it in the tree or in search results. Unsaved edits are saved first; if that save fails, the note stays open.
- **Saving**: Ctrl+S in the editor (the key event is `cmd-s`, which the typings use on every platform). A save that finds the file changed on disk stops and offers Reload or Overwrite.
- **New note**: creates `Untitled.md` (or `Untitled 2.md`, ...) in the chosen folder with a `# <title>` line, then opens it. **New folder**: creates a folder in the chosen place.
- **Rename**: an inline field. Names with `/ : * ? " < > |` are refused. Open notes and expanded folders follow the new path.
- **Delete**: a second click. Files and folders go to the Recycle Bin, not to permanent deletion.
- **Escape**: cancels a rename if one is open; otherwise closes the popup.

## Built from

- `mod.json`: the mod manifest. `place: "none"`, `overlay: { kind: "popup", width: 960, height: 600 }`, one palette entry (`herdr-obsidian: open`, command `mod.open`, args `{ "name": "herdr-obsidian" }`).
- `main.js`: the view, one class `ObsidianView extends View`. Its pure helpers come from `core.js`.
- `core.js`: pure helpers with no herdr or PowerShell calls: `name`, `title`, `ps` (PowerShell quoting), `langOf`, `splitNote`. Imports `View`, `div`, `svg` from `gpui-kit`; `v_flex`, `h_flex`, `ScrollHandle`, `TextView`, `EditorState`, `Editor`, `Input`, `InputState` from `gpui-base`; `exec`, `readTextFile`, `writeTextFile`, `pickFolder`, `shared`, `setShared`, `theme`, `props`, `closeOverlay` from `herdr`.
- `preview.png`: the 1600 × 1000 cover shown above.
- `gpui-kit.d.ts`, `jsconfig.json`: written by herdr-app. Git ignores them; do not edit them.

Nothing else is needed. There is no build step for the mod.

## Install

herdr-app reads mods from `%USERPROFILE%\.config\herdr-app\mods\<name>\`. The installed folder must be a junction to this repo, so edits land in the repo:

```powershell
New-Item -ItemType Junction -Path "$env:USERPROFILE\.config\herdr-app\mods\herdr-obsidian" -Target "C:\work\app\herdr-obsidian\mods\herdr-obsidian"
```

If the folder already exists as a junction to an old path, remove the link first with `[System.IO.Directory]::Delete($link, $false)` (this removes only the link). Do not use `Remove-Item -Recurse` on it: that would delete the repo files.

## Requirements

- herdr-app on Windows
- Obsidian is optional. Folders added with "+ Add folder" work without it.
- PowerShell (used to read the vault list, list and change files, and copy to the clipboard)

## Watch out

- **The mod reads and writes your notes.** It runs `powershell` (listing, creating, renaming, deleting, clipboard, modification times) and `explorer.exe` for Show in Explorer. Tell the person this before adding it. It only touches the vault folders the person chose.
- **Windows only as written.** The vault list is found through `%APPDATA%\obsidian\obsidian.json` and the file operations are PowerShell. On macOS and Linux it shows "no vault" and its file operations fail.
- **Conflicts**: edits in the popup are not merged with changes made in Obsidian at the same time. Use Reload or Overwrite.
- **`Ctrl+S` only works while editing.** It does nothing in the viewer.
- **Keys by OS**: `main.js` compares the save key as `cmd-s` and the quit key as `ctrl-q`. How Windows Ctrl+S and macOS Cmd+S/Ctrl+S reach those values is herdr-app's mapping. Only Windows is tested here; macOS is unverified.

## Check

- `herdr-app check mods/herdr-obsidian` (from the repo root) must print `check passed`. It runs the mod once; it also runs `powershell`, which is expected.
- The terminal app's unit tests run with `cargo test` from the repo root. They do not cover the mod.

## Done when

- `herdr-app check mods/herdr-obsidian` passes.
- The palette item opens the popup and shows the vault list from Obsidian; choosing a vault shows its folders and notes.
- Clicking a note shows it; Edit opens the editor; editing and Ctrl+S writes the file, and the disk text matches.
- "+ Add folder" adds a folder that is still listed after the popup is reopened.
- Creating a note and deleting it (second click) leaves the vault as it was.
- Escape closes the popup.
