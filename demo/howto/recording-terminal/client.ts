import { WTerm } from "@wterm/dom";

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

function disconnected(reason: string) {
  terminal.inert = true;
  terminal.removeAttribute("id");
  terminal.querySelector("textarea")?.remove();
  status.textContent = reason;
}

if (!new URLSearchParams(location.search).get("token")) {
  disconnected("Recording token missing. Open the full recording URL.");
} else {
  try {
    await term.init();
    ws = new WebSocket(`ws://${location.host}/pty${location.search}`);
    ws.binaryType = "arraybuffer";
    ws.onopen = () => send({ t: "r", cols: term.cols, rows: term.rows });
    ws.onmessage = (event) => {
      term.write(new Uint8Array(event.data));
      if (!terminal.id) {
        terminal.inert = false;
        terminal.id = "terminal";
        status.textContent = "";
        term.focus();
      }
    };
    // The browser reports rejected upgrades and network failures with the same close code.
    ws.onclose = (event) => disconnected(event.reason ||
      (terminal.id ? "Lost connection to the recording shell." :
        "Could not connect to the recording shell. Check the recording URL and server."));
  } catch {
    disconnected("Could not initialize the recording terminal.");
  }
}
