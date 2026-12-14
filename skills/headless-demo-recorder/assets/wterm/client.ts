import { WTerm } from "@wterm/dom";

if (window.top !== window.self) throw new Error("Terminal cannot run in a frame");
const terminal = document.querySelector<HTMLElement>(".terminal")!;
const status = document.querySelector<HTMLElement>("#connection-status")!;
let ws: WebSocket | undefined;
const send = (message: object) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(message));
};
const term = new WTerm(terminal, {
  onData: (data) => send({ t: "i", d: data }),
  onResize: (cols, rows) => send({ t: "r", cols, rows }),
});

function disconnected() {
  terminal.removeAttribute("id");
  terminal.querySelector("textarea")?.remove();
  status.textContent = "Terminal disconnected. Check the recording URL and server.";
}

try {
  await term.init();
  ws = new WebSocket(`ws://${location.host}/pty${location.search}`);
  ws.binaryType = "arraybuffer";
  ws.onopen = () => send({ t: "r", cols: term.cols, rows: term.rows });
  ws.onmessage = (event) => {
    term.write(new Uint8Array(event.data));
    if (!terminal.id) {
      terminal.id = "terminal";
      status.textContent = "";
      term.focus();
    }
  };
  ws.onerror = ws.onclose = disconnected;
} catch {
  disconnected();
}
