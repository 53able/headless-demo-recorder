export type TerminalMessage =
  | { t: "i"; d: string }
  | { t: "r"; cols: number; rows: number };

/** Sends from a terminal page. Input typed before the socket opens or after it closes is dropped. */
export function sendTerminalMessage(ws: Pick<WebSocket, "readyState" | "send"> | undefined, message: TerminalMessage) {
  if (ws?.readyState === 1) ws.send(JSON.stringify(message));
}

export function validSize(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 1000;
}

export function parseTerminalMessage(raw: string): TerminalMessage | undefined {
  const message: unknown = JSON.parse(raw);
  if (!message || typeof message !== "object" || !("t" in message)) return;
  if (message.t === "i" && "d" in message && typeof message.d === "string") {
    return { t: "i", d: message.d };
  }
  if (message.t === "r" && "cols" in message && "rows" in message &&
      validSize(message.cols) && validSize(message.rows)) {
    return { t: "r", cols: message.cols, rows: message.rows };
  }
}

export function relayTerminalMessage(
  ws: Bun.ServerWebSocket<{ proc?: ReturnType<typeof Bun.spawn> }>,
  msg: string | Buffer,
) {
  const tty = ws.data.proc?.terminal;
  if (!tty || typeof msg !== "string") return;
  try {
    const message = parseTerminalMessage(msg);
    if (message?.t === "i") tty.write(message.d);
    if (message?.t === "r") tty.resize(message.cols, message.rows);
  } catch {
    ws.close(1008, "Invalid terminal message or closed PTY");
  }
}
