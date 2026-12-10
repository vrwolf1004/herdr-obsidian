// Pure helpers for herdr-obsidian: string, path and Markdown parsing with no view, herdr or PowerShell calls.

// Last path segment, for a short label.
export const name = (p) => p.replace(/[\/]+$/, "").split(/[\/]/).pop();
// Name without its .md extension, for titles.
export const title = (p) => name(p).replace(/\.md$/i, "");

// Quotes a value for a PowerShell single-quoted string.
export const ps = (s) => "'" + s.replace(/'/g, "''") + "'";

// Editor language names for fenced code. Aliases map to the names Editor knows; anything else is shown as plain text.
const LANG_ALIAS = { js: "javascript", ts: "typescript", py: "python", sh: "bash" };
const LANG_OK = ["bash", "javascript", "typescript", "python", "rust", "json", "markdown"];
export const langOf = (lang) => { const l = LANG_ALIAS[lang] ?? lang; return LANG_OK.includes(l) ? l : undefined; };

// Splits a note into Markdown runs and fenced code blocks. Code blocks are shown in read-only Editors, which colour them.
export function splitNote(text) {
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
