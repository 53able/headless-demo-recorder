import terminal from "./index.html";

const cwd = process.argv[2];
if (!cwd) throw new Error("Pass the working directory for the recorded shell");
// A local client can forge Origin. Require the per-run URL as well.
const token = crypto.randomUUID();
type Session = { proc?: ReturnType<typeof Bun.spawn> };
const server = Bun.serve<Session>({
  hostname: "127.0.0.1",
  port: 0,
  development: false,
  routes: { "/": terminal },
  fetch(req, server) {
    const host = `127.0.0.1:${server.port}`;
    const url = new URL(req.url);
    if (url.pathname !== "/pty" || url.searchParams.get("token") !== token ||
        req.headers.get("host") !== host ||
        req.headers.get("origin") !== `http://${host}`) {
      return new Response("forbidden", { status: 403 });
    }
    if (!server.upgrade(req, { data: {} })) return new Response("upgrade failed", { status: 400 });
  },
  websocket: {
    open(ws) {
      const proc = Bun.spawn(["/bin/zsh", "-f", "-i"], {
        cwd,
        env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: "en_US.UTF-8",
          TERM: "xterm-256color", PROMPT: "demo $ " },
        terminal: { data: (_, bytes) => ws.send(bytes) },
      });
      ws.data.proc = proc;
      proc.exited.then(() => ws.close());
    },
    message(ws, msg) {
      const m = JSON.parse(String(msg));
      const tty = ws.data.proc?.terminal;
      if (m.t === "i") tty?.write(m.d);
      if (m.t === "r") tty?.resize(m.cols, m.rows);
    },
    close(ws) {
      ws.data.proc?.kill("SIGHUP");
      ws.data.proc?.terminal?.close();
    },
  },
});
console.log(`${server.url.href}?token=${token}`);
