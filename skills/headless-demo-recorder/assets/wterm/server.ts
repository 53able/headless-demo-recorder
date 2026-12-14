import terminal from "./index.html";

const cwd = process.argv[2];
if (!cwd) throw new Error("Pass the working directory for the recorded shell");
// A local client can forge Origin. Require the per-run URL as well.
const token = crypto.randomUUID();
function validSize(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 1000;
}
type Session = { proc?: ReturnType<typeof Bun.spawn> };
const server = Bun.serve<Session>({
  hostname: "127.0.0.1",
  port: 0,
  development: false,
  // Static page and assets contain no session data. These checks gate the writable PTY.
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
        if (!proc.terminal) throw new Error("Bun could not allocate a PTY");
        void proc.exited.then(() => ws.close());
      } catch (error) {
        console.error("Could not start recording shell:", error);
        ws.close(1011, "Could not start recording shell");
      }
    },
    message(ws, msg) {
      const tty = ws.data.proc?.terminal;
      if (!tty || typeof msg !== "string") return;
      try {
        const message = JSON.parse(msg);
        if (message?.t === "i" && typeof message.d === "string") {
          tty.write(message.d);
        } else if (message?.t === "r" && validSize(message.cols) && validSize(message.rows)) {
          tty.resize(message.cols, message.rows);
        }
      } catch {
        ws.close(1008, "Invalid terminal message or closed PTY");
      }
    },
    close(ws) {
      ws.data.proc?.kill("SIGHUP");
      ws.data.proc?.terminal?.close();
    },
  },
});
console.log(`${server.url.href}?token=${token}`);
