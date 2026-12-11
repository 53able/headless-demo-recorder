import { spawn } from "node:child_process";
import { copyFile, lstat, rename, rm } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { ancestorsOf, bundleRefusal, launcherRunsInside, optInRefusal, parseBundleId, parsePs, requiresOptIn, keyWindowCandidates, foregroundUnder, sessionsUnder, sharedSessionUnder, soleWindowRefusal, type ProcRow } from "../appguard.ts";
import { abortSignal, exists, ffprobe, log, parseNdjson, run, runOk, sleep, spawnEnv, toMp4 } from "../exec.ts";
import { centerOf } from "../compile.ts";
import type { ActionEvent, CaptureResult, DesktopSource, DesktopTarget, NRect, Step } from "../types.ts";
import { runSteps, stepWaitMs, type Driver } from "./driver.ts";

type Env<T> = { ok: boolean; data: T; error?: { code: string; message: string; disposition?: { retry?: string } } };
type Bounds = { x: number; y: number; width: number; height: number };
type Win = { id: string; app_name: string; title: string; bounds: Bounds; visible: boolean; accessible?: boolean; pid?: number };

const move = (from: string, to: string) =>
  rename(from, to).catch(async (e: NodeJS.ErrnoException) => {
    if (e.code !== "EXDEV") throw e;
    // Across volumes: a half-written copy must not be mistaken for the recording.
    await copyFile(from, to).catch(async (err) => {
      await rm(to, { force: true });
      throw err;
    });
    await rm(from);
  });

/** `openscreen record` always writes into the app's recordings folder (video, cursor telemetry,
 * session file). Move those into `workDir` as `desktop-raw.*` so nothing accumulates there.
 * The app's media-links registry is left alone: it is the app's file. */
async function adoptRecording(stdout: string, workDir: string): Promise<void> {
  const done = parseNdjson(stdout).find((e) => e.event === "done" && e.success === true) as { screenVideoPath?: string } | undefined;
  const video = done?.screenVideoPath;
  if (!video) return log("openscreen record reported no file (stopped by force?); a partial recording may remain in its recordings folder");
  // Only the recorder's own files: an absolute .mp4 and the two names derived from it, regular files only.
  if (!isAbsolute(video) || !video.endsWith(".mp4")) throw new Error(`unexpected recording path ${video}`);
  const files: [string, string][] = [
    [video, "desktop-raw.mp4"],
    [`${video}.cursor.json`, "desktop-raw.mp4.cursor.json"],
    [`${video.slice(0, -".mp4".length)}.session.json`, "desktop-raw.session.json"],
  ];
  for (const [from, name] of files) {
    if (!(await lstat(from).catch(() => undefined))?.isFile()) continue;
    await move(from, join(workDir, name)).catch((e: Error) => log(`could not move ${from}: ${e.message}`));
  }
}

export type DesktopOptions = {
  /** Bundle IDs input may be sent to (`--allow-app`). Deny-listed apps are refused regardless. */
  allowApps?: string[];
  /** The process that started this capture and its ancestors (`processAncestors`). A session server
   * passes its launcher's, since it is reparented to launchd once `session start` exits; null means
   * unknown, which refuses opt-in apps. Omitted: this process's own ancestors. */
  launcherAncestors?: number[] | null;
  /** The steps include a `press`: check its window condition before recording, not midway. */
  pressAhead?: boolean;
  /** Awaited once the recorder runs; video before the moment it resolves is trimmed (see `t0EpochMs`). */
  ready?: () => Promise<void>;
};

async function processTable(): Promise<ProcRow[]> {
  const r = await run("ps", ["-A", "-o", "pid=,ppid=,stat=,comm="], { timeoutMs: 10_000 });
  if (r.code !== 0) throw new Error("APP_NOT_ALLOWED: cannot read the process table (fail closed)");
  // A dropped row would be a process nobody counts (a session, a foreground program): refuse instead.
  const rows = parsePs(r.stdout);
  if (rows.length !== r.stdout.split("\n").filter((l) => l.trim()).length) throw new Error("APP_NOT_ALLOWED: cannot parse the process table (fail closed)");
  return rows;
}

/** This process and its ancestors, or undefined when they cannot be read. */
export const processAncestors = (): Promise<number[] | undefined> => processTable().then((rows) => ancestorsOf(rows, process.pid), () => undefined);

async function ad<T>(...args: string[]): Promise<T> {
  const out = await runOk("agent-desktop", args, { timeoutMs: 60_000 }).catch((e: Error) => {
    // agent-desktop exits non-zero on errors but still prints the envelope.
    const m = e.message.match(/\{"command".*\}/);
    if (m) return m[0];
    throw e;
  });
  const env = JSON.parse(out) as Env<T>;
  if (!env.ok) throw new Error(`agent-desktop ${args[0]}: ${env.error?.code} ${env.error?.message}`);
  return env.data;
}

/** Start recording one app window with OpenScreen; the returned driver performs steps with agent-desktop (headless). */
export async function startDesktop(src: DesktopSource, workDir: string, opts: DesktopOptions = {}): Promise<Driver> {
  if (!opts.allowApps?.length) log("warning: no --allow-app given; any non-deny-listed app may receive input");
  let app = src.app;
  if (src.launch) {
    const r = await ad<{ app: string }>("launch", src.app);
    app = r.app; // localized process name (e.g. "計算機" for Calculator)
    await sleep(1000);
  }
  // Filtered: an unfiltered inventory fails as a whole when any other app's AX surface is unreadable.
  const wins = await ad<Win[]>("list-windows", "--app", app);
  // Input goes to the window the recorder records: `openscreen record --window` takes the first title containing it.
  const win = wins.find((w) => w.app_name === app && w.visible && w.bounds.width > 0 && (!src.window || w.title.includes(src.window)));
  if (!win) throw new Error(`no visible window for app ${app}${src.window ? ` with "${src.window}" in its title` : ""}`);
  let cliRunsInside: boolean | undefined; // whether the launcher runs inside the app; fixed, checked once
  let checkedInside = false;
  let optIn = false;
  /** The recorded process's windows (another instance of the app is not counted): every one for an
   * opt-in app, else those that could hold the keyboard. Unreadable: refuse, nothing has been sent. */
  const windowIdsOfApp = async (every: boolean) => {
    const all = await ad<Win[]>("list-windows", "--app", app).catch((e: Error) => {
      throw new Error(`WINDOW_NOT_SOLE: cannot list the windows of ${app} (fail closed): ${e.message}`);
    });
    return every ? all.filter((w) => w.pid === undefined || w.pid === win.pid).map((w) => w.id) : keyWindowCandidates(all, win.id, win.pid);
  };
  /** Refuse unless the window's process is an allowed app. Called before every input; `press`
   * also needs the recorded window to be the app's only one (see `soleWindowRefusal`). */
  const guard = async (o: { press?: boolean } = {}) => {
    const r = win.pid ? await run("lsappinfo", ["info", "-only", "bundleid", String(win.pid)], { timeoutMs: 10_000 }) : undefined;
    const bundleId = r?.code === 0 ? parseBundleId(r.stdout) : undefined;
    const why = bundleRefusal(bundleId, opts.allowApps?.length ? opts.allowApps : undefined);
    if (why) throw new Error(`APP_NOT_ALLOWED: ${why}`);
    optIn = !!bundleId && requiresOptIn(bundleId);
    if (optIn) {
      const rows = await processTable();
      const atStart = !checkedInside;
      if (!checkedInside) {
        cliRunsInside = launcherRunsInside(opts.launcherAncestors, rows, process.pid, win.pid!);
        checkedInside = true;
      }
      const shell = optInRefusal(bundleId!, { windowIds: await windowIdsOfApp(true), recordedId: win.id, cliRunsInside, sharedSession: sharedSessionUnder(rows, win.pid!), sessions: sessionsUnder(rows, win.pid!), foreground: atStart ? foregroundUnder(rows, win.pid!) : undefined });
      if (shell) throw new Error(`APP_NOT_ALLOWED: ${shell}`);
    } else if (o.press) {
      const why = soleWindowRefusal(app, await windowIdsOfApp(false), win.id);
      if (why) throw new Error(`WINDOW_NOT_SOLE: ${why}`);
    }
  };
  await guard({ press: opts.pressAhead }); // before the recorder starts
  const title = src.window ?? win.title;
  const wb = win.bounds;
  const norm = (b: Bounds): NRect => ({ x: (b.x - wb.x) / wb.width, y: (b.y - wb.y) / wb.height, w: b.width / wb.width, h: b.height / wb.height });

  const projectPath = join(workDir, "desktop.openscreen");
  const args = ["record", "--window", title, "--project", projectPath, "--json", ...(src.systemAudio ? ["--system-audio"] : [])];
  const rec = spawn("openscreen", args, { stdio: ["pipe", "pipe", "pipe"], env: spawnEnv() });
  let stdout = "";
  let t0 = 0;
  rec.stdin.on("error", () => undefined); // EPIPE if the child exits before "stop" is written
  rec.stderr.on("data", () => undefined);
  const finished = new Promise<number>((resolve) => {
    rec.on("error", () => resolve(1));
    rec.on("close", (code) => resolve(code ?? 1));
  });
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  const started = new Promise<void>((resolve, reject) => {
    rec.stdout.on("data", (d: Buffer) => {
      stdout += d;
      if (!t0 && stdout.includes('"Recording started"')) {
        t0 = Date.now();
        resolve();
      }
    });
    rec.on("error", (e) => reject(new Error(`cannot start openscreen: ${e.message}`)));
    rec.on("close", (code) => reject(new Error(`openscreen record exited early (${code}): ${stdout.slice(-1000)}`)));
    startTimer = setTimeout(() => reject(new Error("openscreen record did not start within 30s (permission prompt?)")), 30_000);
    abortSignal.addEventListener("abort", () => reject(abortSignal.reason), { once: true });
  }).finally(() => clearTimeout(startTimer));

  /** Stop gracefully when recording, otherwise kill; never leave the recorder running. */
  const shutdown = async (graceful: boolean) => {
    if (rec.exitCode !== null || rec.signalCode !== null) return;
    if (graceful) rec.stdin.write("stop\n");
    else rec.kill("SIGTERM");
    const exited = await Promise.race([finished.then(() => true), sleep(graceful ? 20_000 : 5_000, false).then(() => false)]);
    if (!exited) {
      rec.kill("SIGKILL");
      await finished;
    }
  };

  const events: ActionEvent[] = [];
  const now = () => Date.now() - t0;
  /** Log `ev`, then send its input. agent-desktop lands the input partway through the command (measured
   * with 1.4.1: the window changes ~300ms into a ~500ms click), so the time is the command's midpoint;
   * logged at its start, markers and captions ran ~0.3s ahead of the screen. A failed command keeps the start. */
  const input = async (ev: Omit<ActionEvent, "tMs">, send: () => Promise<unknown>) => {
    const e: ActionEvent = { ...ev, tMs: now() };
    events.push(e);
    await send();
    e.tMs = Math.round((e.tMs + now()) / 2);
  };

  const resolveRef = async (t: DesktopTarget | string): Promise<string> => {
    if (typeof t === "string") return t; // already a qualified ref (from find, or `session observe`)
    await guard();
    const q = ["find", "--app", app, "--window-id", win.id, ...(t.role ? ["--role", t.role] : []), ...(t.name ? ["--name", t.name] : []), ...(t.text ? ["--text", t.text] : []), ...(t.exact ? ["--exact"] : [])];
    const r = await ad<{ matches: { ref_id?: string; interactive?: boolean }[] }>(...q);
    const m = r.matches.find((x) => x.ref_id && x.interactive) ?? r.matches.find((x) => x.ref_id);
    if (!m?.ref_id) throw new Error(`no element for ${JSON.stringify(t)}`);
    if (r.matches.length > 1) log(`warning: ${r.matches.length} matches for ${JSON.stringify(t)}, using the first`);
    return m.ref_id;
  };
  /** Positions of the recorded window's scrollbars, as one comparable string ("" when it has none). */
  const scrollbarValues = async () => {
    const r = await ad<{ matches: { value?: unknown }[] }>("find", "--app", app, "--window-id", win.id, "--role", "scrollbar").catch(() => ({ matches: [] }));
    return r.matches.map((m) => String(m.value ?? "")).join("|");
  };
  /** Ref and normalized box of a target; the box is optional (it only places zoom and marker). */
  const locate = async (t: DesktopTarget | string) => {
    const ref = await resolveRef(t);
    const b = await ad<{ value: Bounds }>("get", ref, "--property", "bounds").catch(() => undefined);
    const rect = b ? norm(b.value) : undefined;
    return { ref, rect, point: rect && centerOf(rect) };
  };

  try {
    await started;
  } catch (e) {
    await shutdown(false);
    throw e;
  }
  let closing: Promise<void> | undefined;
  /** Also runs when a step throws, so the recorder never outlives the work dir. Success or not, the
   * recording moves out of OpenScreen's folder into the work dir, which `--keep-work` (or a failed
   * capture) keeps and a normal run removes. */
  const close = () => (closing ??= (async () => {
    await shutdown(true);
    await adoptRecording(stdout, workDir).catch((e: Error) => log(`could not move the OpenScreen recording: ${e.message}`));
  })());

  let headMs = 0;
  try {
    const recordingStartedAt = t0;
    if (opts.ready) {
      await opts.ready();
      t0 = Date.now();
    }
    headMs = t0 - recordingStartedAt;
    log(`desktop recording started: window "${title}" of ${app}`);
    await sleep(500);
  } catch (e) {
    await close();
    throw e;
  }

  /** ref_id → "role name" from the latest observe of the recorded window. Refs from anywhere
   * else (another app's snapshot) are refused, so `--allow-app` cannot be bypassed with a ref.
   * Cleared by every act: after an input the UI may relabel the element a ref points at. */
  let refs = new Map<string, string>();

  const act = async (step: Step): Promise<ActionEvent | undefined> => {
    const caption = "caption" in step ? step.caption : undefined;
    const before = events.length;
    refs = new Map();
    try {
      switch (step.action) {
        case "click":
        case "fill":
        case "select": {
          const { ref, rect, point } = await locate(step.target);
          await guard();
          // One fill must not run several commands: a command that opens a window would take the rest of the keys.
          if (optIn && step.action === "fill" && /[\r\n]/.test(step.value)) throw new Error("APP_NOT_ALLOWED: a fill into a shell must not contain a newline; send it with a separate press return");
          // Timed after the checks, around the input, so markers and captions meet the action.
          await input({
            kind: step.action === "fill" ? "type" : "click", label: JSON.stringify(step.target), caption, rect,
            point, zoom: step.zoom, redact: step.redact,
          }, () => step.action === "click" ? ad("click", ref) : step.action === "fill" ? ad("type", ref, step.value) : ad("select", ref, step.value));
          break;
        }
        case "scroll": {
          if (!step.target) throw new Error("desktop scroll needs a target element");
          const { ref, point } = await locate(step.target);
          // Scrolling is not worth a zoom or a marker; the point only moves the synthetic cursor (when enabled).
          await guard();
          const amount = Math.max(1, Math.round((step.px ?? 300) / 100));
          const before = await scrollbarValues();
          try {
            await input({ kind: "scroll", label: JSON.stringify(step.target), caption, point }, () => ad("scroll", ref, "--direction", step.direction ?? "down", "--amount", String(amount)));
          } catch (e) {
            // ponytail: agent-desktop 1.0.2 reports ACTION_FAILED for WebKit views (Tauri/Pake apps) whose
            // scroll lands asynchronously, although the view did move (measured). Trust the window's
            // scrollbars instead; drop this once agent-desktop's post-check waits for the scroll.
            if (!/without the requested movement/.test((e as Error).message)) throw e;
            await sleep(400, false);
            if ((await scrollbarValues()) === before) throw e;
            log("agent-desktop reported no scroll movement, but the window's scrollbar moved; keeping the step");
          }
          break;
        }
        case "press":
          await guard({ press: true });
          // Not --window-id: agent-desktop then sends keys only while that window is the active one,
          // which a headless recording in the background never is (measured). The guard above makes the
          // recorded window the app's only keyboard candidate; two instances of the app fail as AMBIGUOUS_TARGET.
          await input({ kind: "press", label: step.key, caption }, () => ad("press", step.key, "--app", app));
          break;
        case "wait":
          events.push({ tMs: now(), kind: "wait", caption });
          await sleep(step.ms);
          break;
        case "mark":
          events.push({ tMs: now(), kind: "mark", caption });
          break;
        default:
          throw new Error(`step ${step.action} is not supported for desktop sources`);
      }
    } catch (e) {
      events.length = before; // the action did not happen as logged
      throw e;
    }
    await sleep(stepWaitMs(step, 700));
    return events[before];
  };

  const str = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);
  /** The first name/value/text found in a subtree: an element named only by its child text still gets a label. */
  const textOf = (node: unknown): string | undefined => {
    if (Array.isArray(node)) return node.map(textOf).find(Boolean);
    if (!node || typeof node !== "object") return undefined;
    const n = node as Record<string, unknown>;
    return str(n.name) ?? str(n.value) ?? str(n.text) ?? str(n.title) ?? Object.values(n).filter((v) => v && typeof v === "object").map(textOf).find(Boolean);
  };
  const collect = (node: unknown, into: Map<string, string>) => {
    if (Array.isArray(node)) return node.forEach((n) => collect(n, into));
    if (!node || typeof node !== "object") return;
    const n = node as { ref_id?: unknown; role?: unknown };
    if (typeof n.ref_id === "string") into.set(n.ref_id, [str(n.role), textOf(node)].filter(Boolean).join(" "));
    for (const v of Object.values(node)) if (v && typeof v === "object") collect(v, into);
  };
  const observe = async (o: { screenshot?: string } = {}) => {
    await guard();
    const snapshot = await ad<unknown>("snapshot", "--app", app, "--window-id", win.id, "-i", "--compact");
    const next = new Map<string, string>();
    collect(snapshot, next);
    refs = next;
    if (o.screenshot) await ad("screenshot", "--app", app, "--window-id", win.id, o.screenshot);
    return { tMs: now(), app, window: title, snapshot, ...(o.screenshot ? { screenshot: o.screenshot } : {}) };
  };

  const finish = async (): Promise<CaptureResult> => {
    await sleep(800, false);
    await close();
    const code = await finished;
    const done = parseNdjson(stdout).find((e) => e.event === "done" && e.success === true) as { screenVideoPath?: string } | undefined;
    if (code !== 0 || !done?.screenVideoPath) throw new Error(`openscreen record failed (exit ${code}): ${stdout.slice(-1500)}`);
    const raw = join(workDir, "desktop-raw.mp4");
    if (!(await exists(raw))) throw new Error(`openscreen record reported ${done.screenVideoPath} but it could not be moved into ${workDir}`);
    const mp4 = join(workDir, "capture.mp4");
    await toMp4(raw, mp4, { startMs: headMs });
    const probe = await ffprobe(mp4);
    log(`desktop capture: window "${title}" ${probe.width}x${probe.height}, ${probe.durationMs}ms`);
    return { videoPath: mp4, width: probe.width, height: probe.height, durationMs: probe.durationMs, events, realCursor: false, t0EpochMs: t0 };
  };

  return {
    act, observe, close, finish, refLabel: (r) => refs.get(r),
    alive: () => rec.exitCode === null && rec.signalCode === null, elapsedMs: now, eventCount: () => events.length,
  };
}

/** Record one app window with OpenScreen while agent-desktop drives it headlessly. */
export async function captureDesktop(src: DesktopSource, steps: Step[], workDir: string, opts: DesktopOptions = {}): Promise<CaptureResult> {
  return runSteps(await startDesktop(src, workDir, { ...opts, pressAhead: opts.pressAhead ?? steps.some((s) => s.action === "press") }), steps);
}
