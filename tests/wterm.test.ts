import { expect, test } from "bun:test";
import { resolve } from "node:path";

const skill = resolve(import.meta.dir, "../skills/headless-demo-recorder");

// Starts the server in a child process after `setup` has changed that process's runtime.
function startAfter(setup: string) {
  const script = `${setup}\nawait import("./assets/wterm/server.ts");`;
  return Bun.spawnSync([process.execPath, "-e", script, "server.ts", "."], { cwd: skill, timeout: 5000 });
}

test("wterm refuses an unsupported Bun before printing a recording URL", () => {
  // Bun.version is read-only. Raise the minimum only in the child process.
  const result = startAfter(`
    import { TOOL_VERSIONS } from "./scripts/doctor.ts";
    TOOL_VERSIONS.bun.min = "999.0.0";
  `);
  expect(result.exitCode).not.toBe(0);
  expect(result.stderr.toString()).toContain("requires Bun 999.0.0");
  expect(result.stdout.toString()).toBe("");
});

test("wterm stops before printing a recording URL when no PTY can be allocated", () => {
  const result = startAfter(`Bun.spawn = () => ({ terminal: undefined, exited: Promise.resolve(0) });`);
  expect(result.exitCode).not.toBe(0);
  expect(result.stderr.toString()).toContain("Bun could not allocate a PTY");
  expect(result.stdout.toString()).toBe("");
});

async function withServer(check: (url: URL) => Promise<void>) {
  const server = Bun.spawn([process.execPath, "assets/wterm/server.ts", "."], {
    cwd: skill, stdout: "pipe", timeout: 8000,
  });
  try {
    let line = "";
    for await (const chunk of server.stdout) {
      line += new TextDecoder().decode(chunk);
      if (line.includes("\n")) break;
    }
    const url = new URL(line.trim());
    url.pathname = "/pty";
    await check(url);
  } finally {
    server.kill();
    await server.exited;
  }
}

test("wterm requires the recording host, origin and per-run token for /pty", () =>
  withServer(async (url) => {
    const origin = url.origin;
    const status = async (target: URL, headers: Record<string, string>) =>
      (await fetch(target, { headers, signal: AbortSignal.timeout(2000) })).status;
    expect(await status(url, { origin, host: "localhost" })).toBe(403);
    expect(await status(url, {})).toBe(403);
    expect(await status(url, { origin: "http://localhost" })).toBe(403);
    expect(await status(new URL("/pty", origin), { origin })).toBe(403);
    expect(await status(new URL("/pty?token=wrong", origin), { origin })).toBe(403);

    // A plain GET with valid credentials reaches the upgrade step without starting a shell.
    const allowed = await fetch(url, { headers: { origin }, signal: AbortSignal.timeout(2000) });
    expect(allowed.status).toBe(400);
    expect(await allowed.text()).toBe("upgrade failed");
  }), 10_000);

test("malformed JSON closes only the offending terminal connection", () =>
  withServer(async (url) => {
    const headers = { origin: url.origin };
    url.protocol = "ws:";
    // The DOM declaration hides Bun's constructor overload for custom Origin headers.
    const BunSocket = WebSocket as typeof WebSocket & (new (url: URL, options: Bun.WebSocketOptions) => WebSocket);
    const healthy = new BunSocket(url, { headers });
    const broken = new BunSocket(url, { headers });
    healthy.binaryType = "arraybuffer";
    try {
      const closed = new Promise<number>((resolve) => {
        broken.onclose = (event) => resolve(event.code);
      });
      await Promise.all([healthy, broken].map((socket) => new Promise<void>((resolve, reject) => {
        socket.onmessage = () => resolve();
        socket.onerror = () => reject(new Error("wterm connection failed"));
      })));
      broken.send("{");
      expect(await closed).toBe(1008);

      const output = new Promise<void>((resolve, reject) => {
        let text = "";
        healthy.onmessage = (event) => {
          text += new TextDecoder().decode(event.data);
          if (text.includes("579")) resolve();
        };
        healthy.onclose = () => reject(new Error("unrelated terminal disconnected"));
      });
      healthy.send(JSON.stringify({ t: "i", d: "echo $((123 + 456))\r" }));
      await output;
    } finally {
      healthy.close();
      broken.close();
    }
  }), 10_000);
