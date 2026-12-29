"use strict";

// Agrico equivalent of the LDPIS per-prompt transfer: preflight, backup, apply.
// Only Node.js is required. No Git or PowerShell commands run here.
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const defaultChangeSet = "2026-12-29-agrico-review";
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

function relativePath(value) {
  if (typeof value !== "string" || !value || /[:\\]/.test(value) ||
      value.split("/").some(part => !part || part === "." || part === "..")) {
    throw new Error("Invalid relative path in transfer bundle");
  }
  return value;
}

function targetPath(root, project, file) {
  if (!["Agrico_NODE", "Agrico_UI"].includes(project)) throw new Error("Invalid Agrico project");
  relativePath(file);
  const buildFile = project === "Agrico_UI" && [
    "package.json", "package-lock.json", ".gitignore", "public/index.html", "config-overrides.js", "azure-pipelines.yml",
  ].includes(file);
  if (!buildFile && !file.startsWith("src/")) throw new Error("Unexpected transfer target: " + file);
  let current = root;
  for (const part of [project, ...file.split("/")]) {
    current = path.join(current, part);
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) {
      throw new Error("Refusing to replace a symbolic link: " + current);
    }
  }
  return current;
}

function decode(bytes) {
  const text = bytes.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(bytes)) throw new Error("Expected UTF-8 source file");
  const bom = text.startsWith("\ufeff") ? "\ufeff" : "";
  const body = text.slice(bom.length);
  const eol = body.includes("\r\n") ? "\r\n" : "\n";
  const lines = body.split(/\r?\n/);
  const trailing = lines[lines.length - 1] === "";
  if (trailing) lines.pop();
  return { bom, eol, lines, trailing };
}

function locations(lines, expected) {
  if (!expected.length) throw new Error("A patch hunk is missing context");
  const hits = [];
  for (let i = 0; i <= lines.length - expected.length; i++) {
    if (expected.every((line, j) => lines[i + j].trimEnd() === line.trimEnd())) hits.push(i);
  }
  return hits;
}

function patchFile(bytes, patch) {
  const document = decode(bytes);
  let lines = document.lines;
  let changed = false;
  for (const hunk of patch.hunks) {
    if (!Array.isArray(hunk) || hunk.some(line =>
      !Array.isArray(line) || ![" ", "-", "+"].includes(line[0]) || typeof line[1] !== "string")) {
      throw new Error("Invalid patch hunk");
    }
    const before = hunk.filter(line => line[0] !== "+").map(line => line[1]);
    const after = hunk.filter(line => line[0] !== "-").map(line => line[1]);
    const forward = locations(lines, before);
    const reverse = locations(lines, after);
    const contained = (hits, length, start, size) => hits.every(i => i >= start && i + length <= start + size);
    if (forward.length === 1 && contained(reverse, after.length, forward[0], before.length)) {
      const replacement = [];
      let cursor = forward[0];
      for (const [kind, text] of hunk) {
        if (kind === " ") replacement.push(lines[cursor++]);
        else if (kind === "-") cursor++;
        else replacement.push(text);
      }
      lines = [...lines.slice(0, forward[0]), ...replacement, ...lines.slice(cursor)];
      changed = true;
    } else if (reverse.length === 1 && contained(forward, before.length, reverse[0], after.length)) {
      // This hunk is already present, including a partially applied change set.
    } else {
      throw new Error("Patch conflict or ambiguous context. No office files were changed during preflight.");
    }
  }
  return changed ? Buffer.from(document.bom + lines.join(document.eol) +
    (document.trailing ? document.eol : ""), "utf8") : bytes;
}

// Match complete original or updated blocks without duplicating credentials,
// environment-specific context or the npm lockfile in the transfer manifest.
function sourcePatch(job, original) {
  const source = targetPath(path.dirname(__dirname), job.Project, job.File);
  const bytes = fs.readFileSync(source);
  const desired = decode(bytes);
  const hash = lines => digest(lines.join("\n"));
  if (hash(desired.lines) !== job.SourceSHA256) {
    throw new Error("Source version differs from the manifest. Use the matching rough checkout.");
  }
  if (original === null) {
    if (job.NewFile) return bytes;
    throw new Error("Missing existing file");
  }
  const doc = decode(original);
  if (hash(doc.lines) === job.SourceSHA256) return original;
  if (job.NewFile) {
    // This file was ignored in the previous UI. It is backed up before npm ci.
    if (job.Project === "Agrico_UI" && job.File === "package-lock.json") return bytes;
    throw new Error("New file already exists with different contents");
  }
  if (!job.blocks?.length) throw new Error("Missing source change blocks");
  let conflict;
  for (const blocks of [job.blocks, ...(job.previousBlocks || [])]) {
    const result = patchSourceBlocks(doc.lines, desired.lines, blocks, hash);
    if (result.lines) {
      return Buffer.from(doc.bom + result.lines.join(doc.eol) +
        (doc.trailing ? doc.eol : ""), "utf8");
    }
    conflict = result.conflict;
  }
  throw new Error("Changed or ambiguous block near source line " + conflict + ". No files written.");
}

function patchSourceBlocks(originalLines, desiredLines, blocks, hash) {
  const patched = [...originalLines];
  const normal = lines => lines.map(line => line.trimEnd());
  const hits = (lines, length, first, expected) => {
    const matches = [];
    for (let i = 0; i + length <= lines.length; i++) {
      if (digest(lines[i]) === first && hash(lines.slice(i, i + length)) === expected) matches.push(i);
    }
    return matches;
  };
  for (const [length, first, before, start, end] of blocks) {
    const text = desiredLines.slice(start, end);
    const after = normal(text);
    const lines = normal(patched);
    const oldAt = hits(lines, length, first, before);
    const newAt = hits(lines, after.length, digest(after[0]), hash(after));
    const within = (found, size, at, count) => found.every(i => i >= at && i + size <= at + count);
    if (oldAt.length === 1 && within(newAt, text.length, oldAt[0], length)) {
      patched.splice(oldAt[0], length, ...text);
    } else if (newAt.length !== 1 || !within(oldAt, length, newAt[0], text.length)) {
      return { conflict: start + 1 };
    }
  }
  return { lines: patched };
}

function snapshot(file) {
  if (!fs.existsSync(file)) return null;
  if (!fs.statSync(file).isFile()) throw new Error("Target is not a file: " + file);
  return fs.readFileSync(file);
}

function unchanged(file, original) {
  const current = snapshot(file);
  return original === null ? current === null : current !== null && current.equals(original);
}

function atomicWrite(file, bytes, mode) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + ".agrico-" + crypto.randomBytes(8).toString("hex") + ".tmp";
  try {
    fs.writeFileSync(temp, bytes, { flag: "wx", mode });
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

function main(args) {
  const [action = "check", officeRoot = "D:\\AGRICO", changeSet = defaultChangeSet] = args;
  if (!["check", "apply"].includes(action) || args.length > 3 || !/^[a-zA-Z0-9-]+$/.test(changeSet)) {
    throw new Error('Usage: Apply-AGRINXT-To-Office.cmd check|apply ["D:\\AGRICO"] [change-set]');
  }
  const root = fs.realpathSync(officeRoot);
  const bundle = path.join(__dirname, changeSet);
  const manifest = JSON.parse(fs.readFileSync(path.join(bundle, "manifest.json"), "utf8"));
  if (manifest.changeSet !== changeSet || !Array.isArray(manifest.files) || !manifest.files.length) {
    throw new Error("Invalid or empty transfer manifest");
  }
  const prepared = [];
  const targets = new Set();
  for (const job of manifest.files) {
    const file = targetPath(root, job.Project, job.File);
    if (!fs.statSync(path.join(root, job.Project)).isDirectory()) throw new Error("Missing project folder");
    if (targets.has(file.toLowerCase())) throw new Error("Duplicate target in transfer manifest");
    targets.add(file.toLowerCase());
    const patch = job.SourceSHA256 ? null :
      JSON.parse(fs.readFileSync(path.join(bundle, relativePath(job.Patch)), "utf8"));
    const original = snapshot(file);
    let next;
    if (job.SourceSHA256) {
      try { next = sourcePatch(job, original); }
      catch (error) { throw new Error(job.Project + "/" + job.File + ": " + error.message); }
    } else if (job.NewFile) {
      if (typeof patch.content !== "string") throw new Error("Missing new file content");
      next = Buffer.from(patch.content, "utf8");
      if (original !== null) {
        if (decode(original).lines.join("\n") !== decode(next).lines.join("\n")) {
          throw new Error("New file already exists with different contents: " + file);
        }
        next = original;
      }
    } else {
      if (original === null) throw new Error("Existing source file is missing: " + file);
      try { next = patchFile(original, patch); }
      catch (error) { throw new Error(job.Project + "/" + job.File + ": " + error.message); }
    }
    const changed = original === null || !original.equals(next);
    console.log((changed ? "READY   " : "SKIPPED ") + job.Project + "/" + job.File);
    prepared.push({ ...job, file, original, next, changed,
      mode: original === null ? 0o666 : fs.statSync(file).mode });
  }

  const pending = prepared.filter(job => job.changed);
  console.log("Change set: " + changeSet + ". " + pending.length + " file(s) ready for " + action + ".");
  if (!pending.length) return;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "agrico-" + changeSet + "-"));
  for (const job of pending) {
    const preview = path.join(work, "preview", job.Project, job.File);
    fs.mkdirSync(path.dirname(preview), { recursive: true });
    fs.writeFileSync(preview, job.next);
  }
  console.log("Preview: " + path.join(work, "preview"));
  if (action === "check") return;

  // Check every file again before writing any of them.
  for (const job of prepared) {
    if (!unchanged(job.file, job.original)) throw new Error("File changed since preflight: " + job.file);
  }
  const backup = path.join(work, "backup");
  fs.mkdirSync(backup);
  for (const job of pending) {
    if (job.original === null) continue;
    const saved = path.join(backup, job.Project, job.File);
    fs.mkdirSync(path.dirname(saved), { recursive: true });
    fs.writeFileSync(saved, job.original);
  }
  fs.writeFileSync(path.join(backup, "manifest.json"), JSON.stringify(pending.map(job => ({
    Project: job.Project, File: job.File, existed: job.original !== null,
    before: job.original === null ? null : digest(job.original), after: digest(job.next),
  })), null, 2));
  console.log("Original files: " + backup);
  const written = [];
  try {
    for (const job of pending) {
      if (!unchanged(job.file, job.original)) throw new Error("File changed since preflight: " + job.file);
      atomicWrite(job.file, job.next, job.mode);
      written.push(job);
      if (!unchanged(job.file, job.next)) throw new Error("Write verification failed: " + job.file);
    }
  } catch (error) {
    for (const job of written.reverse()) {
      try {
        if (!unchanged(job.file, job.next)) throw new Error("File was edited during transfer");
        if (job.original === null) fs.unlinkSync(job.file);
        else atomicWrite(job.file, job.original, job.mode);
      } catch (restoreError) {
        console.error("Manual restore needed for " + job.file + ": " + restoreError.message);
      }
    }
    throw new Error(error.message + ". Transfer stopped; originals are in " + backup);
  }
  console.log("Applied " + pending.length + " file(s). Review and test the application before deployment.");
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error("ERROR: " + error.message); process.exitCode = 1; }
}
module.exports = { patchFile, main };
