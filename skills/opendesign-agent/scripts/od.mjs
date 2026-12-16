#!/usr/bin/env node
// OpenDesign agent bridge. Uses only Node built-ins.
// Discovers the running OpenDesign daemon/web via sidecar named pipes,
// forwards commands to the packaged od CLI, or calls the daemon HTTP API.

import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const HELP = [
  "OpenDesign agent bridge (Windows, Node 18+, built-in modules only)",
  "",
  "Usage:",
  "  node scripts/od.mjs info [--json]",
  "  node scripts/od.mjs start [--json] [--timeout <ms>]",
  "  node scripts/od.mjs cli <od subcommand...>",
  "  node scripts/od.mjs api <METHOD> <path> [--body <json>|@file] [--header \"Name: value\"]... [--query name=value]... [--stream] [--out <file>] [--workspace] [--timeout <ms>]",
  "",
  "Commands:",
  "  info   discover daemon/web URLs, CLI paths and workspace ids",
  "  start  launch the installed Open Design app with --headless when the daemon is stopped",
  "  cli    run the embedded od CLI (same args as od ...) against the discovered daemon",
  "  api    call the daemon HTTP API; --workspace adds workspace headers from info",
  "",
  "Options:",
  "  --json              emit machine-readable JSON (info, start)",
  "  --timeout <ms>      start: wait budget (default 90000); api: request timeout (default 30000, not applied with --stream unless given)",
  "  --body <json|@file> api: JSON request body, inline or read from @file",
  "  --header <Name: value> api: extra request header; repeatable; applied last, may override defaults",
  "  --query <name=value> api: query parameter; repeatable; values are URL-encoded",
  "  --stream            api: write the response as it arrives; no default request timeout",
  "  --out <file>        api: write the response body to a file and report path and byte count",
  "  --workspace         api: add x-od-workspace-id and x-od-workspace-member-id headers from info",
  "  -h, --help          show this help",
  "",
  "Exit codes:",
  "  0  success",
  "  1  runtime failure (api returned non-2xx, internal error)",
  "  2  nothing ran: missing subcommand, unknown command or option, daemon not running, start timeout",
  "  cli forwards the od exit code unchanged",
  "",
  "info --json output:",
  "  {\"ok\":true,\"daemonUrl\":\"http://127.0.0.1:<port>\",\"webUrl\":\"http://127.0.0.1:<port>\",",
  "   \"version\":\"...\",\"daemonPid\":1234,\"dataDir\":\"...\",",
  "   \"workspace\":{\"workspaceId\":\"...\",\"workspaceMemberId\":\"...\",\"workspaceName\":\"...\",\"workspaceType\":\"...\"},",
  "   \"cli\":{\"command\":\"...\",\"script\":\"...\"}}",
  "  on failure:      {\"ok\":false,\"error\":\"daemon-not-running\"}",
  "  start --json on failure: {\"ok\":false,\"error\":\"<code>\",\"message\":\"<text>\"}",
  "",
  "Examples:",
  "  node scripts/od.mjs info --json",
  "  node scripts/od.mjs start --json",
  "  node scripts/od.mjs cli project list --json",
  "  node scripts/od.mjs cli export index.html --project <id> --format image --out preview.png",
  "  node scripts/od.mjs api GET /api/agents",
  "  node scripts/od.mjs api POST /api/example --workspace --body \"@body.json\"",
  "  node scripts/od.mjs api GET /api/agents --header \"x-od-workspace-id: <id>\" --query limit=10",
  "  node scripts/od.mjs api GET /api/memory/events --stream",
  "  node scripts/od.mjs api GET /api/plugins/<id>/asset/logo.png --out .od-work\\logo.png"
].join("\n");

function fail(message, exitCode) {
  const error = new Error(message);
  error.exitCode = exitCode || 1;
  return error;
}

function startFailure(flags, code, message) {
  if (flags.json) {
    process.stdout.write(JSON.stringify({ ok: false, error: code, message: message }, null, 2) + "\n");
  }
  return fail(message, 2);
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function stampCandidates() {
  const appData = process.env.APPDATA ? path.join(process.env.APPDATA, "Open Design") : null;
  const channels = [];
  if (process.env.OD_CHANNEL) channels.push(process.env.OD_CHANNEL);
  if (channels.indexOf("stable") === -1) channels.push("stable");
  if (appData) {
    let found = [];
    try { found = readdirSync(path.join(appData, "launcher", "channels")); } catch {}
    for (const channel of found) if (channels.indexOf(channel) === -1) channels.push(channel);
  }
  const namespaces = [];
  if (process.env.OD_NAMESPACE) namespaces.push(process.env.OD_NAMESPACE);
  if (namespaces.indexOf("release-stable-win") === -1) namespaces.push("release-stable-win");
  if (appData) {
    let found = [];
    try { found = readdirSync(path.join(appData, "namespaces")); } catch {}
    for (const ns of found) if (namespaces.indexOf(ns) === -1) namespaces.push(ns);
  }
  const out = [];
  for (const channel of channels) {
    for (const namespace of namespaces) {
      out.push({ channel: channel, namespace: namespace, source: "packaged", mode: "runtime" });
    }
  }
  return out;
}

function ipcPath(stamp, app) {
  let principal;
  if (process.platform === "win32") {
    try { principal = os.userInfo().username; } catch { principal = process.env.USERNAME || process.env.USER || "unknown"; }
  } else {
    principal = String(typeof process.getuid === "function" ? process.getuid() : (process.env.USER || "unknown"));
  }
  const value = { channel: stamp.channel, namespace: stamp.namespace, source: stamp.source, mode: stamp.mode, app: app };
  const key = ["channel", "namespace", "source", "mode", "app"].map(function (field) {
    return field + "=" + value[field];
  }).join("\n");
  const digest = createHash("sha256").update(principal + "\n" + key).digest("hex").slice(0, 32);
  if (process.platform === "win32") return "\\\\.\\pipe\\open-design-sidecar-" + digest;
  return path.join(os.tmpdir(), "od-sidecar-" + principal, digest + ".sock");
}

function sidecarStatusOnce(stamp, app, timeoutMs) {
  return new Promise(function (resolve) {
    const socketPath = ipcPath(stamp, app);
    if (process.platform !== "win32" && !existsSync(socketPath)) return resolve(null);
    let settled = false;
    let buffer = "";
    let socket;
    try { socket = net.createConnection(socketPath); } catch { return resolve(null); }
    const finish = function (value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.destroy(); } catch {}
      resolve(value);
    };
    const timer = setTimeout(function () { finish(null); }, timeoutMs || 2000);
    socket.on("connect", function () {
      try { socket.write(JSON.stringify({ type: "sidecar:status" }) + "\n"); } catch { finish(null); }
    });
    socket.on("data", function (chunk) {
      buffer += chunk.toString("utf8");
      const newline = buffer.indexOf("\n");
      if (newline === -1) return;
      try {
        const message = JSON.parse(buffer.slice(0, newline).trim());
        finish(message && message.ok ? message.result : null);
      } catch { finish(null); }
    });
    socket.on("end", function () {
      try {
        const message = JSON.parse(buffer.trim());
        finish(message && message.ok ? message.result : null);
      } catch { finish(null); }
    });
    socket.on("error", function () { finish(null); });
  });
}

async function sidecarStatus(stamp, app, timeoutMs) {
  const perTry = timeoutMs || 2000;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await sidecarStatusOnce(stamp, app, perTry);
    if (result) return result;
    await sleep(150);
  }
  return null;
}

async function getJson(url, timeoutMs) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs || 5000) });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return await res.json();
}

async function discover() {
  const envUrl = process.env.OD_DAEMON_URL ? process.env.OD_DAEMON_URL.trim() : "";
  if (envUrl) {
    const normalized = envUrl.replace(/\/+$/, "");
    const health = await getJson(normalized + "/api/health", 2500).catch(function () { return null; });
    if (health && health.ok) {
      let webUrl = null;
      for (const stamp of stampCandidates()) {
        const web = await sidecarStatus(stamp, "web", 1200);
        if (web && web.url) { webUrl = web.url; break; }
      }
      return { daemonUrl: normalized, webUrl: webUrl, stamp: null, via: "env" };
    }
  }
  for (const stamp of stampCandidates()) {
    const daemon = await sidecarStatus(stamp, "daemon", 1500);
    if (!daemon || !daemon.url) continue;
    const daemonUrl = String(daemon.url).replace(/\/+$/, "");
    const health = await getJson(daemonUrl + "/api/health", 2500).catch(function () { return null; });
    if (!health || !health.ok) continue;
    const web = await sidecarStatus(stamp, "web", 1200);
    const webUrl = (web && web.url) || (daemon.trustedWebOriginPort ? "http://127.0.0.1:" + daemon.trustedWebOriginPort : null);
    return { daemonUrl: daemonUrl, webUrl: webUrl, stamp: stamp, via: "pipe" };
  }
  const fallbackUrl = "http://127.0.0.1:7456";
  const fallback = await getJson(fallbackUrl + "/api/health", 1200).catch(function () { return null; });
  if (fallback && fallback.ok) return { daemonUrl: fallbackUrl, webUrl: null, stamp: null, via: "default" };
  return null;
}

function cmpVersion(a, b) {
  const pa = String(a).split(/[^0-9]+/).filter(Boolean).map(Number);
  const pb = String(b).split(/[^0-9]+/).filter(Boolean).map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function findPayloadDir() {
  const appData = process.env.APPDATA ? path.join(process.env.APPDATA, "Open Design") : null;
  const found = [];
  if (appData) {
    const channelsRoot = path.join(appData, "launcher", "channels");
    let channels = [];
    try { channels = readdirSync(channelsRoot); } catch {}
    for (const channel of channels) {
      const namespacesRoot = path.join(channelsRoot, channel, "namespaces");
      let namespaces = [];
      try { namespaces = readdirSync(namespacesRoot); } catch { continue; }
      for (const ns of namespaces) {
        const versionsRoot = path.join(namespacesRoot, ns, "versions");
        let versions = [];
        try { versions = readdirSync(versionsRoot); } catch { continue; }
        for (const version of versions) {
          const payload = path.join(versionsRoot, version, "payload");
          const exe = path.join(payload, "Open Design.exe");
          if (!existsSync(exe)) continue;
          let mtime = 0;
          try { mtime = statSync(exe).mtimeMs; } catch {}
          found.push({ channel: channel, namespace: ns, version: version, payload: payload, mtime: mtime });
        }
      }
    }
  }
  found.sort(function (a, b) {
    const channelRank = (b.channel === "stable" ? 1 : 0) - (a.channel === "stable" ? 1 : 0);
    if (channelRank !== 0) return channelRank;
    const byVersion = cmpVersion(b.version, a.version);
    if (byVersion !== 0) return byVersion;
    return b.mtime - a.mtime;
  });
  if (found.length > 0) return found[0].payload;
  if (appData) {
    const enRoot = path.join(appData, "en");
    let entries = [];
    try { entries = readdirSync(enRoot); } catch {}
    for (const entry of entries) {
      const dir = path.join(enRoot, entry);
      if (existsSync(path.join(dir, "Open Design.exe"))) return dir;
    }
  }
  return null;
}

async function resolveRuntime() {
  const found = await discover();
  if (!found) return { ok: false, error: "daemon-not-running" };
  const daemonUrl = found.daemonUrl;
  const results = await Promise.all([
    getJson(daemonUrl + "/api/mcp/install-info", 6000).catch(function () { return null; }),
    getJson(daemonUrl + "/api/daemon/status", 8000).catch(function () { return null; }),
    getJson(daemonUrl + "/api/workspace/directory", 8000).catch(function () { return null; })
  ]);
  const info = results[0];
  const status = results[1];
  const directory = results[2];
  let command = info && typeof info.command === "string" ? info.command : null;
  let script = null;
  if (info && Array.isArray(info.args)) {
    for (const arg of info.args) {
      if (typeof arg === "string" && /daemon-cli\.mjs$/.test(arg)) { script = arg; break; }
    }
    if (!script && typeof info.args[0] === "string") script = info.args[0];
  }
  const cliEnv = info && info.env && typeof info.env === "object" ? info.env : {};
  if (!command || !script || !existsSync(command) || !existsSync(script)) {
    const payload = findPayloadDir();
    if (payload) {
      command = path.join(payload, "Open Design.exe");
      script = path.join(payload, "resources", "app", "prebundled", "daemon", "daemon-cli.mjs");
    }
  }
  const cli = command && script && existsSync(command) && existsSync(script)
    ? { command: command, script: script, env: cliEnv }
    : null;
  const webUrl = found.webUrl || (info && info.webBaseUrl) || null;
  const items = directory && Array.isArray(directory.items) ? directory.items : [];
  const active = items.find(function (item) {
    return directory.activeWorkspaceId && item.workspaceId === directory.activeWorkspaceId;
  }) || items.find(function (item) { return item.isDefault === true; }) || items[0] || null;
  const workspace = active ? {
    workspaceId: active.workspaceId || null,
    workspaceMemberId: active.workspaceMemberId || null,
    workspaceName: active.workspaceName || null,
    workspaceType: active.workspaceType || null
  } : null;
  return {
    ok: true,
    daemonUrl: daemonUrl,
    webUrl: webUrl,
    version: status && status.version ? status.version : null,
    daemonPid: status && status.pid ? status.pid : null,
    dataDir: status && status.dataDir ? status.dataDir : (cliEnv.OD_DATA_DIR || null),
    workspace: workspace,
    cli: cli
  };
}

function publicInfo(rt) {
  if (!rt.ok) return { ok: false, error: rt.error };
  return {
    ok: true,
    daemonUrl: rt.daemonUrl,
    webUrl: rt.webUrl,
    version: rt.version,
    daemonPid: rt.daemonPid,
    dataDir: rt.dataDir,
    workspace: rt.workspace,
    cli: rt.cli ? { command: rt.cli.command, script: rt.cli.script } : null
  };
}

function printInfo(rt, asJson) {
  if (asJson) {
    process.stdout.write(JSON.stringify(publicInfo(rt), null, 2) + "\n");
    return;
  }
  if (!rt.ok) {
    process.stderr.write("OpenDesign daemon is not running. Run start or open the Open Design desktop app.\n");
    return;
  }
  process.stdout.write("daemon:    " + rt.daemonUrl + "\n");
  process.stdout.write("web:       " + (rt.webUrl || "(unknown)") + "\n");
  process.stdout.write("version:   " + (rt.version || "(unknown)") + (rt.daemonPid ? " (pid " + rt.daemonPid + ")" : "") + "\n");
  process.stdout.write("dataDir:   " + (rt.dataDir || "(unknown)") + "\n");
  if (rt.workspace) {
    process.stdout.write("workspace: " + rt.workspace.workspaceId + " member " + rt.workspace.workspaceMemberId + "\n");
  }
  if (rt.cli) {
    process.stdout.write("cli:       " + rt.cli.command + " " + rt.cli.script + "\n");
  }
}

function parseSimpleFlags(argv) {
  const flags = { json: false, timeout: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") flags.json = true;
    else if (arg === "--timeout") {
      const value = Number(argv[i + 1]);
      if (!Number.isFinite(value) || value <= 0) throw fail("--timeout requires a positive number", 2);
      flags.timeout = value;
      i += 1;
    } else if (arg === "-h" || arg === "--help") flags.help = true;
    else throw fail("unknown option: " + arg, 2);
  }
  return flags;
}

async function cmdStart(args) {
  const flags = parseSimpleFlags(args);
  if (flags.help) { process.stdout.write(HELP + "\n"); return; }
  let rt = await resolveRuntime();
  if (rt.ok) { printInfo(rt, flags.json); return; }
  const payload = findPayloadDir();
  const envExe = process.env.OD_APP_EXE && existsSync(process.env.OD_APP_EXE) ? process.env.OD_APP_EXE : null;
  const exe = envExe || (payload ? path.join(payload, "Open Design.exe") : null);
  if (!exe || !existsSync(exe)) {
    throw startFailure(flags, "not-installed", "Open Design is not running and the installed executable was not found (this bridge targets Windows installs). Open the desktop app manually.");
  }
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  let spawnError = null;
  const child = spawn(exe, ["--headless"], { detached: true, stdio: "ignore", windowsHide: true, env: env });
  child.on("error", function (error) { spawnError = error; });
  child.unref();
  const timeoutMs = flags.timeout || 90000;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await sleep(1500);
    if (spawnError) {
      throw startFailure(flags, "start-failed", "Failed to start Open Design: " + spawnError.message + ". Open the desktop app manually.");
    }
    rt = await resolveRuntime();
    if (rt.ok) { printInfo(rt, flags.json); return; }
  }
  throw startFailure(flags, "start-timeout", "Timed out waiting for the OpenDesign daemon. Open the Open Design desktop app and run info again.");
}

async function cmdCli(args) {
  if (args.length === 0) {
    throw fail("cli requires an od subcommand; running od without one starts the daemon and opens the Web UI", 2);
  }
  const rt = await resolveRuntime();
  if (!rt.ok) throw fail("OpenDesign daemon is not running. Run start or open the Open Design desktop app.", 2);
  if (!rt.cli) throw fail("OpenDesign CLI could not be resolved from the running installation (this bridge targets Windows installs).", 1);
  const env = { ...process.env, ...rt.cli.env, ELECTRON_RUN_AS_NODE: "1", OD_DAEMON_URL: rt.daemonUrl };
  const result = spawnSync(rt.cli.command, [rt.cli.script].concat(args), { stdio: "inherit", env: env, windowsHide: true });
  if (result.error) throw new Error("failed to start OpenDesign CLI: " + result.error.message);
  if (result.signal) {
    process.kill(process.pid, result.signal);
    return;
  }
  process.exitCode = typeof result.status === "number" ? result.status : 1;
}

function parseApiArgs(argv) {
  const flags = {
    workspace: false,
    timeout: 30000,
    timeoutGiven: false,
    body: null,
    headers: [],
    queries: [],
    stream: false,
    out: null,
    help: false
  };
  const positionals = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--workspace") flags.workspace = true;
    else if (arg === "--stream") flags.stream = true;
    else if (arg === "--body") {
      const value = argv[i + 1];
      if (value === undefined) throw fail("--body requires a JSON string or @file", 2);
      flags.body = value;
      i += 1;
    } else if (arg === "--header") {
      const value = argv[i + 1];
      if (value === undefined) throw fail("--header requires \"Name: value\"", 2);
      const split = value.indexOf(":");
      if (split <= 0) throw fail("--header must look like \"Name: value\"", 2);
      flags.headers.push([value.slice(0, split).trim(), value.slice(split + 1).trim()]);
      i += 1;
    } else if (arg === "--query") {
      const value = argv[i + 1];
      if (value === undefined) throw fail("--query requires \"name=value\"", 2);
      const split = value.indexOf("=");
      if (split <= 0) throw fail("--query must look like \"name=value\"", 2);
      flags.queries.push([value.slice(0, split), value.slice(split + 1)]);
      i += 1;
    } else if (arg === "--out") {
      const value = argv[i + 1];
      if (value === undefined) throw fail("--out requires a file path", 2);
      flags.out = value;
      i += 1;
    } else if (arg === "--timeout") {
      const value = Number(argv[i + 1]);
      if (!Number.isFinite(value) || value <= 0) throw fail("--timeout requires a positive number", 2);
      flags.timeout = value;
      flags.timeoutGiven = true;
      i += 1;
    } else if (arg === "-h" || arg === "--help") flags.help = true;
    else if (arg.indexOf("--") === 0) throw fail("unknown option: " + arg, 2);
    else positionals.push(arg);
  }
  const method = positionals[0] ? positionals[0].toUpperCase() : null;
  const target = positionals[1] ? positionals[1] : null;
  if (!flags.help && (!method || !target)) {
    throw fail("usage: api <METHOD> <path> [--body <json>|@file] [--header \"Name: value\"] [--query name=value] [--stream] [--out <file>] [--workspace] [--timeout <ms>]", 2);
  }
  if (positionals.length > 2) throw fail("api accepts one METHOD and one path", 2);
  return { flags: flags, method: method, target: target };
}

function writeChunk(chunk) {
  return new Promise(function (resolve, reject) {
    process.stdout.write(chunk, function (error) { if (error) reject(error); else resolve(); });
  });
}

async function cmdApi(argv) {
  const parsed = parseApiArgs(argv);
  const flags = parsed.flags;
  if (flags.help) { process.stdout.write(HELP + "\n"); return; }
  const rt = await resolveRuntime();
  if (!rt.ok) throw fail("OpenDesign daemon is not running. Run start or open the Open Design desktop app.", 2);
  const rawUrl = /^https?:\/\//i.test(parsed.target)
    ? parsed.target
    : rt.daemonUrl + (parsed.target.charAt(0) === "/" ? "" : "/") + parsed.target;
  let url;
  try {
    url = new URL(rawUrl);
  } catch (error) {
    throw fail("invalid request url: " + rawUrl, 2);
  }
  for (const pair of flags.queries) url.searchParams.append(pair[0], pair[1]);

  const headers = {};
  let body;
  if (flags.body !== null) {
    headers["content-type"] = "application/json";
    const raw = flags.body;
    body = raw.charAt(0) === "@" ? readFileSync(raw.slice(1), "utf8") : raw;
  }
  if (flags.workspace) {
    if (!rt.workspace || !rt.workspace.workspaceId || !rt.workspace.workspaceMemberId) {
      throw new Error("workspace ids are unavailable; run info --json");
    }
    headers["x-od-workspace-id"] = rt.workspace.workspaceId;
    headers["x-od-workspace-member-id"] = rt.workspace.workspaceMemberId;
  }
  for (const pair of flags.headers) headers[pair[0].toLowerCase()] = pair[1];

  const init = {
    method: parsed.method,
    headers: headers,
    body: parsed.method === "GET" || parsed.method === "HEAD" ? undefined : body
  };
  const useTimeout = flags.stream ? (flags.timeoutGiven ? flags.timeout : null) : flags.timeout;
  if (useTimeout) init.signal = AbortSignal.timeout(useTimeout);

  const res = await fetch(url, init);
  const contentType = res.headers.get("content-type") || "";

  if (flags.out) {
    const buffer = Buffer.from(await res.arrayBuffer());
    writeFileSync(flags.out, buffer);
    process.stdout.write("wrote " + flags.out + " (" + buffer.length + " bytes" + (contentType ? ", " + contentType : "") + ")\n");
  } else if (flags.stream && res.body) {
    const reader = res.body.getReader();
    for (;;) {
      const step = await reader.read();
      if (step.done) break;
      await writeChunk(Buffer.from(step.value));
    }
  } else {
    const buffer = Buffer.from(await res.arrayBuffer());
    process.stdout.write(buffer);
    if (buffer.length > 0 && buffer[buffer.length - 1] !== 10) process.stdout.write("\n");
  }

  if (!res.ok) {
    process.stderr.write("HTTP " + res.status + "\n");
    process.exitCode = 1;
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const command = argv[0];
  if (!command || command === "help" || command === "-h" || command === "--help") {
    process.stdout.write(HELP + "\n");
    process.exitCode = command ? 0 : 2;
    return;
  }
  if (command === "info") {
    const flags = parseSimpleFlags(argv.slice(1));
    if (flags.help) { process.stdout.write(HELP + "\n"); return; }
    const rt = await resolveRuntime();
    printInfo(rt, flags.json);
    if (!rt.ok) process.exitCode = 2;
    return;
  }
  if (command === "start") { await cmdStart(argv.slice(1)); return; }
  if (command === "cli") { await cmdCli(argv.slice(1)); return; }
  if (command === "api") { await cmdApi(argv.slice(1)); return; }
  throw fail("unknown command: " + command, 2);
}

main().catch(function (error) {
  process.stderr.write(String(error && error.message ? error.message : error) + "\n");
  process.exitCode = error && typeof error.exitCode === "number" ? error.exitCode : 1;
});
