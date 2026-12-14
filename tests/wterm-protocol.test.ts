import { expect, test } from "bun:test";
import { parseTerminalMessage } from "../skills/headless-demo-recorder/assets/wterm/protocol.ts";

test("terminal input preserves control characters and accepts bounded sizes", () => {
  const input = { t: "i", d: "日本語\r\u001b[A" } as const;
  const resize = { t: "r", cols: 1, rows: 1000 } as const;
  expect(parseTerminalMessage(JSON.stringify(input))).toEqual(input);
  expect(parseTerminalMessage(JSON.stringify(resize))).toEqual(resize);
});

test("invalid input and resize messages never reach the PTY", () => {
  for (const value of [null, 0, { t: "i", d: 123 }, { t: "unknown", cols: 80, rows: 24 }]) {
    expect(parseTerminalMessage(JSON.stringify(value))).toBeUndefined();
  }
  for (const size of [0, -1, 1.5, 1001, "80", null]) {
    expect(parseTerminalMessage(JSON.stringify({ t: "r", cols: size, rows: 24 }))).toBeUndefined();
    expect(parseTerminalMessage(JSON.stringify({ t: "r", cols: 80, rows: size }))).toBeUndefined();
  }
  expect(() => parseTerminalMessage("{")).toThrow();
});
