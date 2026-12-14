import { wtermCheck } from "../../scripts/doctor.ts";
import { relayTerminalMessage } from "./protocol.ts";

const bun = wtermCheck(Bun.version, typeof Bun.Terminal === "function");
if (!bun.ok) throw new Error(bun.fix);

const cwd = process.argv[2];
if (!cwd) throw new Error("Pass the working directory for the recorded shell");
// Verify that this runtime can allocate a PTY before exposing a recording URL.
const probe = Bun.spawn(["/usr/bin/true"], { cwd, terminal: {} });
const ptyUnavailable = "Bun could not allocate a PTY";
if (!probe.terminal) throw new Error(ptyUnavailable);
await probe.exited;
probe.terminal.close();

// A local client can forge Origin. Require the per-run URL as well.
const token = crypto.randomUUID();
type Session = { proc?: ReturnType<typeof Bun.spawn> };
const server = Bun.serve<Session>({
  hostname: "127.0.0.1",
  port: 0,
  development: false,
  routes: {
    "/": new Response(Bun.file(`${import.meta.dir}/index.html`), {
      headers: { "Content-Security-Policy": "frame-ancestors 'none'" },
    }),
    "/client.css": new Response(Bun.file(`${import.meta.dir}/client.css`)),
    "/client.js": new Response(Bun.file(`${import.meta.dir}/client.js`)),
  },
  fetch(req, server) {
    const host = `127.0.0.1:${server.port}`;
    const url = new URL(req.url);
    if (url.pathname !== "/pty") return new Response("not found", { status: 404 });
    if (url.searchParams.get("token") !== token || req.headers.get("host") !== host ||
        req.headers.get("origin") !== `http://${host}`) {
      return new Response("forbidden", { status: 403 });
    }
    if (!server.upgrade(req, { data: {} })) return new Response("upgrade failed", { status: 400 });
  },
  websocket: {
    open(ws) {
      try {
        const proc = Bun.spawn(["/bin/zsh", "-f", "-i"], {
          cwd,
          env: {
            PATH: process.env.PATH,
            HOME: process.env.HOME,
            USER: process.env.USER,
            LOGNAME: process.env.LOGNAME,
            TMPDIR: process.env.TMPDIR,
            SHELL: "/bin/zsh",
            LANG: "en_US.UTF-8",
            TERM: "xterm-256color",
            PROMPT: "demo $ ",
          },
          terminal: { data: (_, bytes) => ws.send(bytes) },
        });
        ws.data.proc = proc;
        if (!proc.terminal) throw new Error(ptyUnavailable);
        void proc.exited.then(() => ws.close(1000, "Recording shell exited"));
      } catch (error) {
        console.error("Could not start recording shell:", error);
        ws.close(1011, "Could not start recording shell");
      }
    },
    message: relayTerminalMessage,
    close(ws) {
      ws.data.proc?.kill("SIGHUP");
      ws.data.proc?.terminal?.close();
    },
  },
});
console.log(`${server.url.href}?token=${token}`);
