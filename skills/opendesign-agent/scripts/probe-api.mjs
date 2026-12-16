#!/usr/bin/env node
// Re-verify the shipped daemon API inventory against a running OpenDesign daemon.
// Endpoint checks send OPTIONS only. Instance discovery and the version read use
// read-only GET requests through scripts/od.mjs and /api/daemon/status.
// Uses Node built-ins only.

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_INVENTORY = path.join(here, "..", "assets", "api-inventory.json");
const OD_SCRIPT = path.join(here, "od.mjs");
const DEFAULT_DOC = path.join(here, "..", "references", "api.md");
const DOC_START = "<!-- api-table:start -->";
const DOC_END = "<!-- api-table:end -->";
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const HELP = [
  "Verify the shipped OpenDesign daemon API inventory against a running daemon.",
  "",
  "Usage:",
  "  node scripts/probe-api.mjs [options]",
  "",
  "Options:",
  "  --inventory <path>  inventory JSON (default: ../assets/api-inventory.json)",
  "  --daemon <url>       daemon base URL (default: discover via scripts/od.mjs info --json)",
  "  --concurrency <n>    parallel OPTIONS requests (default: 8)",
  "  --timeout <ms>       per-request timeout (default: 6000)",
  "  --json               emit a JSON report instead of text",
  "  --write [<path>]     update methods, class, daemonVersion and verifiedAt in the inventory",
  "                       (default path: the inventory that was read); never adds endpoints",
  "  --prune              with --write, drop endpoints that answered 404",
  "  --doc <path>         reference document to refresh with --write (default: ../references/api.md)",
  "  -h, --help           show this help",
  "",
  "Requests:",
  "  endpoint checks send OPTIONS only; no write request is ever sent.",
  "  discovery and the version read use read-only GET requests.",
  "",
  "Exit codes:",
  "  0  no differences",
  "  1  differences found (missing endpoints, changed methods, or daemon version drift)",
  "  2  nothing was checked (bad arguments, unreadable inventory, daemon not running)"
].join("\n");

function fail(message, exitCode) {
  const error = new Error(message);
  error.exitCode = exitCode || 2;
  return error;
}

function parseArgs(argv) {
  const flags = {
    inventory: DEFAULT_INVENTORY,
    daemon: null,
    concurrency: 8,
    timeout: 6000,
    json: false,
    write: null,
    prune: false,
    doc: DEFAULT_DOC,
    help: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") flags.help = true;
    else if (arg === "--json") flags.json = true;
    else if (arg === "--prune") flags.prune = true;
    else if (arg === "--inventory") {
      if (argv[i + 1] === undefined) throw fail("--inventory requires a path", 2);
      flags.inventory = argv[i + 1];
      i += 1;
    } else if (arg === "--daemon") {
      if (argv[i + 1] === undefined) throw fail("--daemon requires a url", 2);
      flags.daemon = argv[i + 1].replace(/\/+$/, "");
      i += 1;
    } else if (arg === "--concurrency") {
      const value = Number(argv[i + 1]);
      if (!Number.isFinite(value) || value <= 0) throw fail("--concurrency requires a positive number", 2);
      flags.concurrency = Math.floor(value);
      i += 1;
    } else if (arg === "--timeout") {
      const value = Number(argv[i + 1]);
      if (!Number.isFinite(value) || value <= 0) throw fail("--timeout requires a positive number", 2);
      flags.timeout = value;
      i += 1;
    } else if (arg === "--doc") {
      if (argv[i + 1] === undefined) throw fail("--doc requires a path", 2);
      flags.doc = argv[i + 1];
      i += 1;
    } else if (arg === "--write") {
      const next = argv[i + 1];
      if (next === undefined || next.indexOf("--") === 0) flags.write = flags.inventory;
      else { flags.write = next; i += 1; }
    } else throw fail("unknown option: " + arg, 2);
  }
  return flags;
}

function normalize(endpointPath) {
  return endpointPath.split("/").map(function (seg) {
    if (!seg) return seg;
    return seg.startsWith(":") || seg.startsWith("*") ? "x" : seg;
  }).join("/");
}

function discoverDaemon() {
  const res = spawnSync(process.execPath, [OD_SCRIPT, "info", "--json"], { encoding: "utf8" });
  if (res.error) return null;
  try {
    const info = JSON.parse(res.stdout || "");
    return info && info.ok ? info : null;
  } catch {
    return null;
  }
}

async function readVersion(daemonUrl, timeoutMs) {
  try {
    const res = await fetch(daemonUrl + "/api/daemon/status", { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    const body = await res.json();
    return body && body.version ? String(body.version) : null;
  } catch {
    return null;
  }
}

async function probe(url, timeoutMs) {
  try {
    const res = await fetch(url, { method: "OPTIONS", signal: AbortSignal.timeout(timeoutMs) });
    const allow = (res.headers.get("allow") || "")
      .split(",")
      .map(function (item) { return item.trim().toUpperCase(); })
      .filter(function (item) { return /^[A-Z]+$/.test(item); });
    return { status: res.status, methods: allow, error: null };
  } catch (error) {
    return { status: 0, methods: [], error: String(error && error.message ? error.message : error).slice(0, 120) };
  }
}

function flagText(value) {
  return value === true ? "是" : value === false ? "否" : "?";
}

function noteText(entry) {
  const parts = [];
  if (entry.wildcard) parts.push("wildcard");
  if (entry.splat) parts.push("splat");
  if (!entry.sourceVerified) parts.push("源码未匹配");
  if (Array.isArray(entry.sourceMethods) && entry.sourceMethods.length > 0) {
    parts.push("源码方法 " + entry.sourceMethods.join(","));
  }
  return parts.join("；");
}

function renderTables(inventory) {
  const byDomain = new Map();
  for (const entry of inventory.endpoints) {
    const list = byDomain.get(entry.domain) || [];
    list.push(entry);
    byDomain.set(entry.domain, list);
  }
  const counts = inventory.counts || {};
  const lines = [];
  lines.push("## 全量端点表");
  lines.push("");
  lines.push("共 " + inventory.endpoints.length + " 条：只读 " + (counts.read || 0) + " 条、写入 " + (counts.write || 0) + " 条；流式 " + (counts.stream || 0) + " 条、二进制 " + (counts.binary || 0) + " 条。");
  lines.push("");
  for (const domain of [...byDomain.keys()].sort()) {
    const list = byDomain.get(domain);
    const writes = list.filter(function (e) { return e.class === "write"; }).length;
    lines.push("### " + domain + "（" + list.length + " 条，写 " + writes + " 条）");
    lines.push("");
    lines.push("| 路径 | 方法 | 类别 | 流式 | 二进制 | 备注 |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const entry of list) {
      lines.push("| `" + entry.path + "` | " + entry.methods.join(", ") + " | " + entry.class + " | " + flagText(entry.stream) + " | " + flagText(entry.binary) + " | " + noteText(entry) + " |");
    }
    lines.push("");
  }
  lines.push("## 无法确认的路径");
  lines.push("");
  lines.push("这些路径在本机返回响应，但同前缀下追加随机后缀的对照路径返回相同结果，无法确认它们是独立路由（可能是兜底路由或提取伪路径）。使用前必须单独核验，并按未核验端点处理。");
  lines.push("");
  for (const item of inventory.ambiguous || []) lines.push("- `" + item.path + "`");
  lines.push("");
  lines.push("## main 分支有、本机没有的路径");
  lines.push("");
  lines.push("这些路径出现在公开仓库 main 分支的路由注册里，但本机 " + (inventory.daemonVersion || "当前版本") + " 上不存在。升级后用 `probe-api.mjs` 复核，当前版本不要调用。");
  lines.push("");
  for (const item of inventory.mainOnly || []) lines.push("- `" + item + "`");
  lines.push("");
  return lines.join("\n") + "\n";
}

function updateDoc(docPath, inventory) {
  let text;
  try {
    text = readFileSync(docPath, "utf8");
  } catch (error) {
    return { updated: false, reason: "cannot read " + docPath + ": " + error.message };
  }
  const start = text.indexOf(DOC_START);
  const end = text.indexOf(DOC_END);
  if (start === -1 || end === -1 || end < start) {
    return { updated: false, reason: "markers not found in " + docPath };
  }
  const next = text.slice(0, start + DOC_START.length) + "\n" + renderTables(inventory) + text.slice(end);
  writeFileSync(docPath, next);
  return { updated: true };
}

function diffMethods(known, current) {
  const knownSet = new Set(known);
  const currentSet = new Set(current);
  return {
    added: current.filter(function (m) { return !knownSet.has(m); }),
    removed: known.filter(function (m) { return !currentSet.has(m); })
  };
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    process.stdout.write(HELP + "\n");
    return;
  }

  let inventory;
  try {
    inventory = JSON.parse(readFileSync(flags.inventory, "utf8"));
  } catch (error) {
    throw fail("cannot read inventory " + flags.inventory + ": " + error.message, 2);
  }
  if (!inventory || !Array.isArray(inventory.endpoints)) {
    throw fail("inventory has no endpoints array: " + flags.inventory, 2);
  }

  let daemonUrl = flags.daemon;
  if (!daemonUrl) {
    const info = discoverDaemon();
    if (!info) throw fail("OpenDesign daemon is not running; start it or pass --daemon <url>", 2);
    daemonUrl = String(info.daemonUrl).replace(/\/+$/, "");
  }
  const daemonVersion = await readVersion(daemonUrl, flags.timeout);

  const queue = inventory.endpoints.slice();
  const results = new Map();
  async function worker() {
    while (queue.length) {
      const entry = queue.shift();
      const result = await probe(daemonUrl + normalize(entry.path), flags.timeout);
      results.set(entry.path, result);
    }
  }
  await Promise.all(Array.from({ length: flags.concurrency }, worker));

  const missing = [];
  const changed = [];
  for (const entry of inventory.endpoints) {
    const result = results.get(entry.path);
    if (!result || result.status === 404 || result.status === 0) {
      missing.push({ path: entry.path, status: result ? result.status : 0, error: result ? result.error : "not probed" });
      continue;
    }
    const delta = diffMethods(entry.methods || [], result.methods);
    if (delta.added.length > 0 || delta.removed.length > 0) {
      changed.push({ path: entry.path, methods: result.methods, added: delta.added, removed: delta.removed });
    }
  }

  const versionChanged = Boolean(daemonVersion && inventory.daemonVersion && daemonVersion !== inventory.daemonVersion);
  const report = {
    daemonUrl: daemonUrl,
    daemonVersion: daemonVersion,
    inventoryVersion: inventory.daemonVersion || null,
    versionChanged: versionChanged,
    checked: inventory.endpoints.length,
    missing: missing,
    changed: changed,
    ok: missing.length === 0 && changed.length === 0 && !versionChanged
  };

  if (flags.write) {
    const updated = JSON.parse(JSON.stringify(inventory));
    const missingPaths = new Set(missing.map(function (item) { return item.path; }));
    updated.endpoints = updated.endpoints
      .filter(function (entry) { return !(flags.prune && missingPaths.has(entry.path)); })
      .map(function (entry) {
        const result = results.get(entry.path);
        if (!result || result.status === 404 || result.status === 0) return entry;
        const methods = result.methods.slice().sort();
        const sourceWrite = Array.isArray(entry.sourceMethods)
          && entry.sourceMethods.some(function (m) { return WRITE_METHODS.has(m); });
        const next = Object.assign({}, entry, {
          methods: methods,
          class: methods.some(function (m) { return WRITE_METHODS.has(m); }) || sourceWrite ? "write" : "read"
        });
        if (Array.isArray(entry.sourceMethods)) {
          const extra = entry.sourceMethods.filter(function (m) { return methods.indexOf(m) === -1; });
          if (extra.length > 0) next.sourceMethods = extra; else delete next.sourceMethods;
        }
        return next;
      });
    if (daemonVersion) updated.daemonVersion = daemonVersion;
    updated.verifiedAt = new Date().toISOString().slice(0, 10);
    writeFileSync(flags.write, JSON.stringify(updated, null, 2) + "\n");
    report.written = flags.write;
    const docResult = updateDoc(flags.doc, updated);
    report.docUpdated = docResult.updated;
    if (!docResult.updated) report.docError = docResult.reason;
  }

  if (flags.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    process.stdout.write("daemon:    " + daemonUrl + " (version " + (daemonVersion || "unknown") + ")\n");
    process.stdout.write("inventory: " + flags.inventory + " (version " + (inventory.daemonVersion || "unknown") + ")\n");
    process.stdout.write("checked:   " + report.checked + " endpoints\n");
    if (versionChanged) {
      process.stdout.write("version drift: inventory " + inventory.daemonVersion + " -> daemon " + daemonVersion + "\n");
    }
    for (const item of missing) {
      process.stdout.write("missing:  " + item.path + " (status " + item.status + (item.error ? ", " + item.error : "") + ")\n");
    }
    for (const item of changed) {
      const parts = [];
      if (item.added.length > 0) parts.push("+" + item.added.join(","));
      if (item.removed.length > 0) parts.push("-" + item.removed.join(","));
      process.stdout.write("changed:  " + item.path + " (" + parts.join(" ") + ")\n");
    }
    if (report.ok) process.stdout.write("no differences\n");
  }

  process.exitCode = report.ok ? 0 : 1;
}

main().catch(function (error) {
  process.stderr.write(String(error && error.message ? error.message : error) + "\n");
  process.exitCode = error && typeof error.exitCode === "number" ? error.exitCode : 1;
});
