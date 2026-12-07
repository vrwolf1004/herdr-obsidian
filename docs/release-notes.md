# Release notes

[한국어](release-notes.ko.md)

## 0.7.0

- herdr-app mode (`mods/herdr-obsidian/`): save with `Ctrl+S`, changed-mark on the title, and reload/overwrite on a save conflict.
- Hover effects and tooltips on the mode's icon buttons.
- Vault list path is read from `%APPDATA%\obsidian\obsidian.json` at run time, not hard-coded.

## 0.6.0

- herdr-app mode added (`herdr-app/` folder, later moved to `mods/herdr-obsidian/`).
- Vault list (`Delete` removes a vault from the list, `y` to confirm), add vault folder (`Ctrl+E`), Markdown preview (`Ctrl+P`).

## 0.5.0

- Vault list (top right): vaults come from `config.toml`; switch with `↑`/`↓` and `Enter`.
- Folder open (`Ctrl+O`): relative paths are inside the vault; absolute paths may point outside it.
- File operations: create note (`Ctrl+N`), create folder (`Ctrl+G`), rename (`Ctrl+T`), move to `.trash/` (`Ctrl+D`).
- Shortcut popup (`Ctrl+H`) and a `Ctrl+H` hint pinned to the status line.
- Safer saving: temporary file then rename; retry every 3 seconds after a failure; `Ctrl+Q` twice quits without saving.
- External change detection: autosave stops when the file changed on disk; `Ctrl+S` overwrites.
- Left arrow collapses an open folder, or moves to the parent folder.
- UI in 7 languages (en, ko, ru, fr, es, de, ja); ru, fr, es, de, ja are unreviewed drafts.
