// herdr-app view for herdr-obsidian: a knowledge-workspace modal with a vault explorer and a Markdown viewer.
// Vaults come from Obsidian's own list plus any folder added here. Reads and creates files itself (readTextFile, writeTextFile).
// Notes render with TextView.markdown; editing uses the Markdown-aware Editor. The terminal app (herdr-obsidian.exe) is for herdr panes, not this modal.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle, TextView, EditorState, Editor, Input, InputState } from "gpui-base";
import { exec, readTextFile, writeTextFile, pickFolder, shared, setShared, theme, props, closeOverlay, openOverlay } from "herdr";

// Ctrl+Q asks before closing this window; the shipped confirm mod runs the close on Enter.
const askClose = () => openOverlay({ mod: "confirm", kind: "dialog", props: { title: "Close this window?", detail: "Enter closes it. Esc keeps it open.", command: { name: "overlay.close", args: { id: props().overlay } } } });

// Obsidian keeps its vault list in %APPDATA%\obsidian\obsidian.json (Windows; the forward slash is fine in PowerShell). Resolved at load time, not hard-coded.
const INDENT = 14; // px per tree level
const ACCENT = "#2f6fdb"; // blue accent for selection and links
const FOLDER = "#d9a300"; // warm yellow for folders
const OK = "#2fa36b"; // connected dot

// Last path segment, for a short label.
const name = (p) => p.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
// Name without its .md extension, for titles.
const title = (p) => name(p).replace(/\.md$/i, "");

// Quotes a value for a PowerShell single-quoted string.
const ps = (s) => "'" + s.replace(/'/g, "''") + "'";

export default class ObsidianView extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.treeScroll = ScrollHandle.new();
    this.noteScroll = ScrollHandle.new();
    this.segments = []; // the note split into Markdown runs and code blocks (see splitNote)
    this.root = null; // the chosen vault folder
    this.children = {}; // folder path -> { name, isDir }[], for every folder listed so far
    this.expanded = new Set(); // folder paths opened in the tree
    this.current = null; // full path of the note shown
    this.text = ""; // the note's text as last read or written, shown in read mode
    this.modified = ""; // last-write time of the note shown
    this.vaults = [];
    this.connected = false;
    this.showVaults = false; // the Settings panel: vault list and add folder
    this.menu = null; // { path, isDir, x, y } for the right-click menu
    this.treeW = 280; // explorer width, dragged with the divider
    this.treeOpen = true; // the explorer is shown; collapsed, it is a narrow strip with only the toggle
    this.drag = null; // { x, w } while the divider is held
    this.editing = false; // the note is in edit mode
    this.editor = null; // EditorState for the note being edited
    this.saved = null; // the note as last read or written (null until read)
    this.dirty = false; // the editor holds changes not yet written
    this.conflict = false; // the last save was refused, probably because the file changed on disk
    this.status = "loading vaults…";
    this.searchState = InputState.new({ placeholder: "Search notes" });
    this.searchState.on("change", (_e, cx) => this.search(cx));
    this.hits = null; // search results (note paths), or null when not searching
    this.renaming = null; // path of the entry being renamed
    this.renameState = null; // InputState for the rename field
    this.pendingDelete = null; // path waiting for a second click to delete
    this.loadVaults(cx);
  }

  // Obsidian's vault list plus the folders added here (kept in shared state), without duplicates.
  loadVaults(cx) {
    cx.spawn(async (cx) => {
      const cfg = (await exec("powershell", ["-NoProfile", "-Command", "Join-Path $env:APPDATA 'obsidian/obsidian.json'"], { timeout: 15000 }).catch(() => ({ stdout: "" }))).stdout.trim();
      const text = cfg ? await readTextFile(cfg).catch(() => null) : null;
      let found = [];
      try { found = Object.values(JSON.parse(text ?? "{}").vaults ?? {}).map((v) => v.path); } catch { found = []; }
      const extra = shared("obsidian-extra-vaults") ?? [];
      this.vaults = [...new Set([...found, ...extra])];
      const last = shared("obsidian-vault");
      this.selectVault(this.vaults.includes(last) ? last : this.vaults[0] ?? null, cx);
    });
  }

  selectVault(path, cx) {
    this.root = path;
    setShared("obsidian-vault", path);
    this.children = {};
    this.expanded = new Set(path ? [path] : []);
    this.current = null;
    this.text = "";
    this.menu = null;
    this.status = "";
    if (path) this.listDir(path, cx);
    cx.notify();
  }

  // Asks for a folder, adds it to the list, and selects it.
  addVault(cx) {
    cx.spawn(async (cx) => {
      const picked = await pickFolder({ prompt: "Choose an Obsidian vault folder" }).catch(() => null);
      if (!picked) return;
      if (!this.vaults.includes(picked)) this.vaults = [...this.vaults, picked];
      setShared("obsidian-extra-vaults", [...(shared("obsidian-extra-vaults") ?? []).filter((p) => p !== picked), picked]);
      this.selectVault(picked, cx);
    });
  }

  // Lists one folder into this.children: subfolders first, then its .md notes. Hidden (dot) names are skipped.
  listDir(dir, cx) {
    cx.spawn(async (cx) => {
      const script = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; "
        + "Get-ChildItem -LiteralPath " + ps(dir) + " | Where-Object { $_.PSIsContainer -or $_.Name -like '*.md' } "
        + "| Where-Object { $_.Name -notlike '.*' } "
        + "| Sort-Object -Property @{ Expression = { if ($_.PSIsContainer) { 0 } else { 1 } } }, Name "
        + "| ForEach-Object { if ($_.PSIsContainer) { 'D|' + $_.Name } else { 'F|' + $_.Name } }";
      const r = await exec("powershell", ["-NoProfile", "-Command", script], { timeout: 30000 }).catch((e) => ({ stdout: "", stderr: String(e) }));
      const entries = r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).map((line) => {
        const cut = line.indexOf("|");
        return { name: line.slice(cut + 1), isDir: line.slice(0, cut) === "D" };
      });
      this.children[dir] = entries;
      if (dir === this.root) {
        this.connected = !!r.stdout.trim() || !(r.stderr ?? "").trim();
        this.status = this.connected ? "" : (r.stderr ?? "").trim().split("\n")[0];
      }
      cx.notify();
    });
  }

  // Opens or closes a folder in the tree; the first open lists it.
  toggle(dir, cx) {
    this.menu = null;
    if (this.expanded.has(dir)) { this.expanded.delete(dir); cx.notify(); return; }
    this.expanded.add(dir);
    if (!this.children[dir]) this.listDir(dir, cx);
    cx.notify();
  }

  // Refresh: forget what was listed and list again the folders still open.
  refresh(cx) {
    const open = [...this.expanded];
    this.children = {};
    for (const dir of open) this.listDir(dir, cx);
    cx.notify();
  }

  // Creates Untitled.md (or Untitled 2.md, ...) in the folder given, then opens it.
  newNote(dir, cx) {
    this.menu = null;
    cx.spawn(async (cx) => {
      const taken = new Set((this.children[dir] ?? []).map((e) => e.name));
      let n = 1, file = "Untitled.md";
      while (taken.has(file)) file = "Untitled " + (++n) + ".md";
      const path = dir + "/" + file;
      await writeTextFile(path, "# " + title(path) + "\n", null).catch(() => null);
      this.expanded.add(dir);
      await this.listDir(dir, cx);
      this.open(path, cx);
    });
  }

  // Creates "New folder" (or "New folder 2", ...) in the folder given, then lists it.
  newFolder(dir, cx) {
    this.menu = null;
    cx.spawn(async (cx) => {
      const taken = new Set((this.children[dir] ?? []).map((e) => e.name));
      let n = 1, folder = "New folder";
      while (taken.has(folder)) folder = "New folder " + (++n);
      const r = await exec("powershell", ["-NoProfile", "-Command", "New-Item -ItemType Directory -LiteralPath " + ps(dir + "/" + folder) + " | Out-Null"], { timeout: 15000 }).catch((e) => ({ stderr: String(e) }));
      if (r.stderr && r.stderr.trim()) { this.status = "create folder failed: " + r.stderr.trim().split("\n")[0]; cx.notify(); return; }
      this.expanded.add(dir);
      await this.listDir(dir, cx);
      this.expanded.add(dir + "/" + folder);
      cx.notify();
    });
  }

  // Copies the note's full path to the clipboard (the only copy this view can do without a text clipboard API).
  copyPath(path, cx) {
    this.menu = null;
    cx.spawn(async (cx) => {
      await exec("powershell", ["-NoProfile", "-Command", "Set-Clipboard -Value " + ps(path)], { timeout: 15000 }).catch(() => null);
      this.status = "path copied";
      cx.notify();
    });
  }

  // Reveals the file in Windows Explorer.
  reveal(path, cx) {
    this.menu = null;
    exec("explorer.exe", ["/select," + path.replace(/\//g, "\\")], { timeout: 5000 }).catch(() => null);
    cx.notify();
  }

  // Writes the editor's text back to the note. The write fails if the file changed on disk since it was read.
  async save(cx) {
    if (!this.editor || !this.current) return;
    const text = this.editor.value();
    if (text === this.saved) { this.dirty = false; cx.notify(); return; }
    const err = await writeTextFile(this.current, text, this.saved).then(() => null, (e) => String(e));
    if (err !== null) { this.conflict = true; this.status = "save failed: " + err.split("\n")[0]; cx.notify(); return; }
    this.conflict = false;
    this.saved = text;
    this.text = text;
    this.setSegments(text);
    this.dirty = false;
    this.status = "saved";
    cx.notify();
  }

  // Rebuilds the read-mode blocks from text. Each code block gets its own read-only Editor state, made here, not in render.
  setSegments(text) {
    this.releaseSegments();
    this.segments = splitNote(text).map((s) => s.kind === "code"
      ? { ...s, state: EditorState.new({ language: langOf(s.lang), value: s.text, readonly: true, soft_wrap: true, line_numbers: false, folding: false, tab_size: 2 }) }
      : s);
  }

  // Conflict: the file changed on disk. Reload takes the disk text; overwrite keeps the editor text and writes it.
  async reloadFromDisk(cx) {
    const t = await readTextFile(this.current).catch(() => null);
    if (t === null) { this.status = "cannot read " + name(this.current); cx.notify(); return; }
    this.saved = t;
    this.text = t;
    this.setSegments(t);
    if (this.editor) this.editor.set_value(t);
    this.dirty = false;
    this.conflict = false;
    this.status = "reloaded from disk";
    cx.notify();
  }

  async overwriteDisk(cx) {
    const t = await readTextFile(this.current).catch(() => null);
    if (t === null) { this.status = "cannot read " + name(this.current); cx.notify(); return; }
    this.saved = t;
    await this.save(cx);
  }

  releaseSegments() {
    for (const s of this.segments) if (s.state) s.state.release();
    this.segments = [];
  }

  releaseEditor() {
    if (this.editor) this.editor.release();
    this.editor = null;
    this.editing = false;
    this.dirty = false;
  }

  // Edit mode on, or off with a save first.
  toggleEdit(cx) {
    this.menu = null;
    if (this.editing) {
      cx.spawn(async (cx) => {
        await this.save(cx);
        if (!this.dirty) { this.releaseEditor(); cx.notify(); }
      });
      return;
    }
    if (this.saved === null) return;
    this.editor = EditorState.new({ language: "markdown", value: this.saved, soft_wrap: true, tab_size: 2 });
    this.editor.on("change", (_e, cx) => { this.dirty = this.editor.value() !== this.saved; cx.notify(); });
    this.editing = true;
    cx.notify();
  }

  open(path, cx) {
    // Unsaved edits go to disk before another note opens; if that save fails, the note stays put.
    if (this.dirty) {
      cx.spawn(async (cx) => {
        await this.save(cx);
        if (!this.dirty) this.open(path, cx);
      });
      return;
    }
    this.menu = null;
    this.releaseEditor();
    this.current = path;
    this.text = "";
    this.saved = null;
    this.modified = "";
    this.status = "reading…";
    cx.notify();
    cx.spawn(async (cx) => {
      const text = await readTextFile(path).catch(() => null);
      if (path !== this.current) return;
      if (text === null) {
        this.status = "cannot read " + name(path);
      } else {
        this.saved = text;
        this.text = text;
        this.setSegments(text);
        this.status = "";
      }
      cx.notify();
      const when = await exec("powershell", ["-NoProfile", "-Command", "(Get-Item -LiteralPath " + ps(path) + ").LastWriteTime.ToString('yyyy-MM-dd HH:mm')"], { timeout: 15000 }).catch(() => ({ stdout: "" }));
      if (path !== this.current) return;
      this.modified = (when.stdout ?? "").trim();
      cx.notify();
    });
  }

  // One tree line: a guide bar per level above it, a chevron or spacer, an icon, then the name.
  line(id, depth, label, t, { isDir = false, open = false, picked = false, onClick, onRight, isRoot = false }) {
    const guides = Array.from({ length: depth }, () => div().w(INDENT).h_full().flex_shrink_0().border_r_1().border_color(t.border));
    const chevron = isDir
      ? svgOf(open ? "icons/lucide/chevron-down.svg" : "icons/lucide/chevron-right.svg", 12, t.muted)
      : div().w(12).flex_shrink_0();
    const icon = isDir
      ? svgOf("icons/lucide/folder.svg", 15, FOLDER)
      : svgOf("icons/lucide/file-text.svg", 15, picked ? ACCENT : t.muted);
    const row = h_flex().id(id).h(32).items_center().rounded(6).cursor_pointer()
      .bg(picked ? t.raised : t.popover)
      .hover((el) => el.bg(t.raised))
      .on_click(onClick)
      .on_mouse_down("right", onRight ?? (() => {}))
      .children(guides)
      .child(div().w(INDENT).flex_shrink_0().flex().justify_center().child(chevron))
      .child(div().w(20).flex_shrink_0().flex().justify_center().child(icon))
      .child(typeof label === "string" ? labelOf(label, isRoot, picked ? t.foreground : isDir ? t.foreground : t.muted) : label);
    // A long name shows in full on hover.
    return typeof label === "string" ? row.tooltip(label) : row;
  }

  // Tree rows for one folder: its children in order, and the contents of any child folder that is open.
  rows(dir, depth, cx, t) {
    const out = [];
    for (const e of this.children[dir] ?? []) {
      const path = dir + "/" + e.name;
      const rightClick = (ev) => { this.menu = { path, isDir: e.isDir, x: ev.position.x, y: ev.position.y }; cx.notify(); };
      const renamingHere = this.renaming === path && this.renameState;
      const label = renamingHere ? Input.new(this.renameState).w_full() : undefined;
      if (e.isDir) {
        const open = this.expanded.has(path);
        out.push(this.line("obs-dir-" + path, depth, label ?? e.name, t, { isDir: true, open, onClick: (_e, cx) => this.toggle(path, cx), onRight: rightClick }));
        if (open) out.push(...this.rows(path, depth + 1, cx, t));
      } else {
        out.push(this.line("obs-file-" + path, depth, label ?? title(e.name), t, { picked: path === this.current, onClick: (_e, cx) => this.open(path, cx), onRight: rightClick }));
      }
    }
    return out;
  }

  render(cx) {
    const t = theme();
    const btn = (id, label, onClick, active = false) => h_flex().id(id).h(30).px(10).gap(6).items_center().rounded(7)
      .border(1).border_color(active ? ACCENT : t.border).bg(t.raised).text_color(t.foreground).text_size(12)
      .hover((el) => el.bg(t.border)).cursor_pointer().on_click(onClick).child(label);
    const iconBtn = (id, icon, onClick, tip = "") => {
      const b = div().id(id).size(30).flex().items_center().justify_center().rounded(7)
        .border(1).border_color(t.border).bg(t.raised).hover((el) => el.bg(t.border)).cursor_pointer().on_click(onClick)
        .child(svgOf("icons/lucide/" + icon + ".svg", 15, t.foreground));
      return tip ? b.tooltip(tip) : b;
    };

    // Header: logo, workspace name, connection state, and the actions.
    const logo = h_flex().items_center().gap(10)
      .child(div().size(30).rounded(8).bg(ACCENT).flex().items_center().justify_center().text_color("#ffffff").font_bold().child("H"))
      .child(v_flex().gap(0)
        .child(div().font_bold().text_size(13).child("herdr-obsidian"))
        .child(div().text_color(t.muted).text_size(11).truncate().child(this.root ? name(this.root) : "no vault")));
    const pill = h_flex().items_center().gap(6).px(8).h(22).rounded(11).border(1).border_color(t.border)
      .child(div().size(7).rounded(4).bg(this.connected ? OK : t.muted))
      .child(div().text_size(11).text_color(t.muted).child(this.connected ? "Connected" : "Disconnected"));
    const header = h_flex().h(60).px(14).items_center().justify_between().gap(10).border_b_1().border_color(t.border)
      .child(logo)
      .child(h_flex().items_center().gap(8).child(pill)
        .child(iconBtn("obs-refresh", "refresh-cw", (_e, cx) => this.refresh(cx), "Refresh"))
        .child(iconBtn("obs-add", "folder", (_e, cx) => this.addVault(cx), "Add vault folder"))
        .child(iconBtn("obs-settings", "settings", (_e, cx) => { this.showVaults = !this.showVaults; cx.notify(); }, "Vaults"))
        .child(iconBtn("obs-close", "x", () => askClose(), "Close")));

    // Settings panel: the vault list, shown under the header when Settings is pressed.
    const vaultPanel = this.showVaults ? h_flex().px(14).py(10).gap(6).flex_wrap().border_b_1().border_color(t.border)
      .children(this.vaults.map((p, i) => btn("obs-vault-" + i, name(p), (_e, cx) => { this.showVaults = false; this.selectVault(p, cx); }, p === this.root)))
      .child(btn("obs-vault-add", "+ Add folder", (_e, cx) => this.addVault(cx))) : null;

    // Explorer: a toolbar (new note) above the tree; the tree scrolls on its own.
    const toggleTree = () => iconBtn("obs-tree-toggle", this.treeOpen ? "chevron-left" : "chevron-right", (_e, cx) => { this.treeOpen = !this.treeOpen; cx.notify(); }, this.treeOpen ? "Collapse explorer" : "Expand explorer");
    // Collapsed: only the toggle is left, as a narrow strip.
    const toolbar = h_flex().h(40).px(12).items_center().justify_between().border_b_1().border_color(t.border)
      .child(this.treeOpen ? div().text_size(11).text_color(t.muted).truncate().child(this.status || (this.root ? "vault" : "")) : div())
      .child(h_flex().gap(6)
        .children(this.treeOpen ? [
          iconBtn("obs-new", "plus", (_e, cx) => this.newNote(this.dirOfSelection(), cx), "New note"),
          iconBtn("obs-new-folder", "folder", (_e, cx) => this.newFolder(this.dirOfSelection(), cx), "New folder"),
        ] : [])
        .child(toggleTree()));
    // Search results replace the tree with a flat list of matching notes.
    const hitRows = (this.hits ?? []).map((path, i) => this.line("obs-hit-" + i, 0, title(path), t, { picked: path === this.current, onClick: (_e, cx) => this.open(path, cx) }));
    const tree = this.hits !== null
      ? (hitRows.length ? hitRows : [div().px(10).py(8).text_size(12).text_color(t.muted).child("No matching notes")])
      : this.root
      ? [this.line("obs-root", 0, name(this.root), t, { isDir: true, isRoot: true, open: this.expanded.has(this.root), onClick: (_e, cx) => this.toggle(this.root, cx) }),
        ...(this.expanded.has(this.root) ? this.rows(this.root, 1, cx, t) : [])]
      : [];
    // Collapsed: a narrow rail with the expand button and the vault folder icon, centred, with a rule on its right.
    const rail = v_flex().id("obs-explorer").w(44).flex_shrink_0().h_full().items_center().pt(10).gap(12)
      .border_r_1().border_color(t.border)
      .child(toggleTree())
      .child(svgOf("icons/lucide/folder.svg", 16, FOLDER));
    const explorer = this.treeOpen
      ? v_flex().id("obs-explorer").w(this.treeW).flex_shrink_0().h_full()
        .child(toolbar)
        .child(div().px(8).py(8).border_b_1().border_color(t.border).child(Input.new(this.searchState).w_full()))
        .child(v_flex().id("obs-tree").flex_1().p(6).gap(1).overflow_y_scroll().track_scroll(this.treeScroll).children(tree))
      : rail;

    // Divider: drag to resize the explorer (only while it is open).
    // A wider hit area than its line, so the divider is easy to grab; the line lights up while hovered.
    // A grab handle in the middle of the divider; the handle lights up while dragging.
    // A 1px rule runs the full height of the divider, and the handle sits on top of it.
    const divider = this.treeOpen ? div().id("obs-divider").w(10).h_full().flex_shrink_0().relative().cursor_pointer().flex().items_center().justify_center()
      // Stops the press here so the floating modal does not move with the handle.
      .on_mouse_down("left", (ev, cx) => { cx.stop_propagation(); this.drag = { x: ev.position.x, w: this.treeW }; cx.notify(); })
      .child(div().absolute().top(0).left(4).w(1).h_full().bg(t.border))
      .child(div().w(4).h(44).rounded(2).bg(this.drag ? ACCENT : t.muted)) : null;

    // Viewer: title row, then the note: rendered Markdown, or the editor in edit mode.
    const viewerHead = h_flex().h(52).px(24).items_center().justify_between().border_b_1().border_color(t.border)
      .child(v_flex().gap(0).flex_1().child(div().font_bold().text_size(15).truncate().child(this.current ? title(this.current) + (this.dirty ? "  ●" : "") : "Select a note"))
        .child(div().text_size(11).text_color(t.muted).truncate().child(this.current ? this.crumb() + (this.modified ? "  ·  " + this.modified : "") : "")))
      .child(h_flex().gap(6)
        .children([
          this.current && this.editing && this.dirty ? btn("obs-save", "Save", (_e, cx) => this.save(cx)) : null,
          this.current && this.editing && this.conflict ? btn("obs-reload", "Reload", (_e, cx) => this.reloadFromDisk(cx)) : null,
          this.current && this.editing && this.conflict ? btn("obs-overwrite", "Overwrite", (_e, cx) => this.overwriteDisk(cx)) : null,
          this.current ? iconBtn("obs-edit", this.editing ? "book-open" : "square-pen", (_e, cx) => this.toggleEdit(cx), this.editing ? "Read mode (saves)" : "Edit") : null,
        ].filter(Boolean))
        );
    const body = this.current && this.editing
      ? div().id("obs-editor").flex_1().min_h(0).p(16).child(Editor.new(this.editor).size_full())
      : this.current
      ? div().id("obs-note").flex_1().min_h(0).overflow_y_scroll().track_scroll(this.noteScroll).p(24).items_center()
        .child(v_flex().w_full().max_w(720).gap(8)
          .children(this.segments.map((s, i) => s.kind === "md"
            ? TextView.markdown("obs-md-" + this.current + "-" + i, s.text).w_full().selectable()
            : v_flex().w_full().rounded(6).border(1).border_color(t.border).bg(t.raised).overflow_hidden()
              .child(h_flex().h(22).px(10).items_center().border_b_1().border_color(t.border)
                .child(div().text_size(11).text_color(t.muted).child(s.lang || "text")))
              .child(div().p(8).child(Editor.new(s.state).w_full().h(Math.min(480, s.text.split("\n").length * 19 + 16)))))))
      : v_flex().flex_1().items_center().justify_center().gap(10).text_color(t.muted)
        .child(svgOf("icons/lucide/file-text.svg", 40, t.border))
        .child(div().font_bold().text_size(14).text_color(t.foreground).child("Your knowledge space"))
        .child(div().text_size(12).child("Select a note in the explorer to read it"));
    const viewer = v_flex().id("obs-viewer").flex_1().h_full().min_w(0)
      .child(viewerHead)
      .child(body);

    // Right-click menu for a tree row, placed where the mouse was.
    const menu = this.menu ? v_flex().id("obs-menu").absolute().left(this.menu.x - 280).top(this.menu.y - 170).w(180).p(4).gap(2)
      .rounded(8).border(1).border_color(t.border).bg(t.popover).shadow_sm()
      .children([
        this.menu.isDir
          ? h_flex().gap(2).flex_col().children([
              btn("obs-menu-new", "New note here", (_e, cx) => this.newNote(this.menu.path, cx)),
              btn("obs-menu-new-folder", "New folder here", (_e, cx) => this.newFolder(this.menu.path, cx)),
            ])
          : btn("obs-menu-open", "Open", (_e, cx) => this.open(this.menu.path, cx)),
        btn("obs-menu-rename", "Rename", (_e, cx) => this.startRename(this.menu.path, this.menu.isDir, cx)),
        btn("obs-menu-delete", this.pendingDelete === this.menu.path ? "Click again to delete" : "Delete", (_e, cx) => this.deleteEntry(this.menu.path, this.menu.isDir, cx)),
        btn("obs-menu-copy", "Copy path", (_e, cx) => this.copyPath(this.menu.path, cx)),
        btn("obs-menu-reveal", "Show in Explorer", (_e, cx) => this.reveal(this.menu.path, cx)),
      ]) : null;

    const card = v_flex()
      .id("herdr-obsidian").track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.keystroke === "cmd-s" && this.editing) { this.save(cx); return; } if (e.keystroke === "ctrl-q") return askClose(); if (e.key === "escape" && this.renaming) this.cancelRename(cx); })
      // Window-wide so the drag keeps following the pointer off the divider; a move with no left button ends it.
      .on_window_mouse_move((ev, cx) => {
        if (!this.drag) return;
        // Ends the drag only when the event says the left button is up; a move without that field keeps dragging.
        if (ev.pressed_button !== undefined && ev.pressed_button !== "left") { this.drag = null; cx.notify(); return; }
        this.treeW = Math.max(220, Math.min(480, this.drag.w + (ev.position.x - this.drag.x)));
        cx.notify();
      })
      .on_window_mouse_up("left", (_e, cx) => { if (this.drag) { this.drag = null; cx.notify(); } })
      .on_mouse_down("left", (_e, cx) => { if (this.menu) { this.menu = null; cx.notify(); } })
      .w(960).h(600).flex_none().rounded(10).bg(t.popover).text_color(t.foreground).text_size(13).overflow_hidden()
      .child(header)
      .children(vaultPanel ? [vaultPanel] : [])
      .child(h_flex().flex_1().h_full().min_h(0)
        .child(explorer)
        .children(divider ? [divider] : [])
        .child(viewer))
      .children(menu ? [menu] : []);
    return div().size_full().flex().items_center().justify_center().bg(t.popover).child(card);
  }

  // Searches note names under the vault. An empty query goes back to the tree.
  search(cx) {
    const q = this.searchState.value().trim();
    if (!q || !this.root) { this.hits = null; cx.notify(); return; }
    const root = this.root;
    cx.spawn(async (cx) => {
      const script = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $r = " + ps(root) + "; "
        + "Get-ChildItem -LiteralPath $r -Recurse -File -Filter *.md | Where-Object { $_.FullName -notlike '*\\.obsidian\\*' -and $_.BaseName.IndexOf(" + ps(q) + ", [StringComparison]::OrdinalIgnoreCase) -ge 0 } "
        + "| Select-Object -First 200 | ForEach-Object { $_.FullName.Substring($r.Length + 1).Replace([string][char]92, '/') }";
      const r = await exec("powershell", ["-NoProfile", "-Command", script], { timeout: 30000 }).catch(() => ({ stdout: "" }));
      if (q !== this.searchState.value().trim()) return; // a newer query has replaced this one
      this.hits = r.stdout.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map((rel) => root + "/" + rel);
      cx.notify();
    });
  }

  // Starts renaming an entry: its name becomes an input in the tree.
  startRename(path, isDir, cx) {
    this.menu = null;
    this.pendingDelete = null;
    this.renaming = path;
    this.renameState = InputState.new({ value: isDir ? name(path) : title(path) });
    this.renameState.on("submit", (_e, cx) => this.commitRename(cx));
    this.renameState.focus();
    cx.notify();
  }

  cancelRename(cx) {
    if (this.renameState) this.renameState.release();
    this.renameState = null;
    this.renaming = null;
    cx.notify();
  }

  // Renames on disk, then moves the open note and expanded folders to the new path.
  commitRename(cx) {
    const oldPath = this.renaming;
    if (!oldPath || !this.renameState) return;
    const base = this.renameState.value().trim();
    if (!base || /[\/:*?"<>|]/.test(base)) { this.status = "invalid name"; this.cancelRename(cx); return; }
    const isDir = this.children[oldPath] !== undefined || !/\.md$/i.test(oldPath);
    const newName = isDir ? base : (/\.md$/i.test(base) ? base : base + ".md");
    const newPath = oldPath.slice(0, oldPath.lastIndexOf("/")) + "/" + newName;
    this.cancelRename(cx);
    if (newPath === oldPath) return;
    cx.spawn(async (cx) => {
      const r = await exec("powershell", ["-NoProfile", "-Command", "Rename-Item -LiteralPath " + ps(oldPath) + " -NewName " + ps(newName)], { timeout: 15000 }).catch((e) => ({ stderr: String(e) }));
      if (r.stderr && r.stderr.trim()) { this.status = "rename failed: " + r.stderr.trim().split("\n")[0]; cx.notify(); return; }
      const remap = (p) => p === oldPath ? newPath : p.startsWith(oldPath + "/") ? newPath + p.slice(oldPath.length) : p;
      this.expanded = new Set([...this.expanded].map(remap));
      if (this.current) this.current = remap(this.current);
      this.children = {};
      await this.listDir(this.root, cx);
      for (const dir of this.expanded) await this.listDir(dir, cx);
      cx.notify();
    });
  }

  // Deletes to the Recycle Bin. The first click asks for confirmation; the second deletes.
  deleteEntry(path, isDir, cx) {
    if (this.pendingDelete !== path) { this.pendingDelete = path; cx.notify(); return; }
    this.pendingDelete = null;
    this.menu = null;
    const parent = path.slice(0, path.lastIndexOf("/"));
    const cmd = "Add-Type -AssemblyName Microsoft.VisualBasic; "
      + (isDir ? "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory(" + ps(path) + ", 'OnlyErrorDialogs', 'SendToRecycleBin')"
               : "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile(" + ps(path) + ", 'OnlyErrorDialogs', 'SendToRecycleBin')");
    cx.spawn(async (cx) => {
      const r = await exec("powershell", ["-NoProfile", "-Command", cmd], { timeout: 60000 }).catch((e) => ({ stderr: String(e) }));
      if (r.stderr && r.stderr.trim()) { this.status = "delete failed: " + r.stderr.trim().split("\n")[0]; cx.notify(); return; }
      if (this.current && (this.current === path || this.current.startsWith(path + "/"))) {
        this.releaseEditor();
        this.releaseSegments();
        this.current = null;
        this.text = "";
        this.saved = null;
      }
      for (const k of [...this.expanded]) if (k === path || k.startsWith(path + "/")) this.expanded.delete(k);
      this.status = "moved to Recycle Bin";
      await this.listDir(parent, cx);
      cx.notify();
    });
  }

  // Breadcrumb for the note shown: vault name, then its folders, separated by slashes.
  crumb() {
    if (!this.current || !this.root) return "";
    const rel = this.current.slice(this.root.length + 1).split("/");
    return [name(this.root), ...rel].join("  /  ");
  }

  // The folder "New note" should go into: the selected note's folder, else the vault root.
  dirOfSelection() {
    if (!this.current) return this.root;
    return this.current.slice(0, this.current.lastIndexOf("/")) || this.root;
  }
}

// Editor language names for fenced code. Aliases map to the names Editor knows; anything else is shown as plain text.
const LANG_ALIAS = { js: "javascript", ts: "typescript", py: "python", sh: "bash" };
const LANG_OK = ["bash", "javascript", "typescript", "python", "rust", "json", "markdown"];
const langOf = (lang) => { const l = LANG_ALIAS[lang] ?? lang; return LANG_OK.includes(l) ? l : undefined; };

// Splits a note into Markdown runs and fenced code blocks. Code blocks are shown in read-only Editors, which colour them.
function splitNote(text) {
  const out = [];
  let md = [], code = null, lang = "";
  const flush = () => { if (md.length) { out.push({ kind: "md", text: md.join("\n") }); md = []; } };
  for (const line of text.split(/\r?\n/)) {
    const fence = line.match(/^\s*```\s*([\w-]*)\s*$/);
    if (fence && code === null) { flush(); code = []; lang = fence[1].toLowerCase(); }
    else if (fence) { out.push({ kind: "code", lang, text: code.join("\n") }); code = null; }
    else if (code !== null) code.push(line);
    else md.push(line);
  }
  if (code !== null) out.push({ kind: "code", lang, text: code.join("\n") }); // a fence never closed: the rest is code
  flush();
  return out;
}

// A tree label; the vault row is bold.
function labelOf(text, bold, color) {
  const el = div().pl(4).pr(8).truncate().text_size(bold ? 13 : 12).text_color(color);
  return (bold ? el.font_bold() : el).child(text);
}

// An icon at a size and colour; the Lucide files use currentColor, so the colour goes on the wrapper.
function svgOf(path, size, color) {
  return div().text_color(color).flex().items_center().justify_center().child(svg(path).size(size));
}
