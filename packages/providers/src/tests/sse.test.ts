import { describe, expect, it } from "vitest";
import { readOpenAiStream } from "../adapters/openai";
import {
  MAX_ANSWER_CHARS,
  MAX_STREAM_BUFFER_CHARS,
  MAX_TOOL_CALLS,
  assertAnswerSize,
  readNdjson,
  readSse,
} from "../wire/sse";

function oneChunk(chunk: string, onCancel: () => void): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(chunk));
    },
    cancel() {
      onCancel();
    },
  });
}

describe("PV-08 stream reader cleanup", () => {
  it("cancels the body when a stream line is not JSON", async () => {
    let cancelled = false;
    const body = oneChunk("not json\n", () => {
      cancelled = true;
    });
    await expect(readNdjson(body, () => undefined)).rejects.toMatchObject({ code: "bad_stream_line" });
    expect(cancelled).toBe(true);
  });

  it("cancels the body when an event handler stops the read", async () => {
    let cancelled = false;
    const body = oneChunk("data: {}\n\n", () => {
      cancelled = true;
    });
    await expect(
      readSse(body, () => {
        throw new Error("stop");
      }),
    ).rejects.toThrow("stop");
    expect(cancelled).toBe(true);
  });
});

describe("bounded streams (note 5)", () => {
  it("cancels an SSE stream when the open block passes the buffer cap", async () => {
    let cancelled = false;
    const body = oneChunk("data: " + "x".repeat(MAX_STREAM_BUFFER_CHARS), () => {
      cancelled = true;
    });
    await expect(readSse(body, () => undefined)).rejects.toMatchObject({ code: "stream_too_large" });
    expect(cancelled).toBe(true);
  });

  it("refuses an OpenAI answer past the answer cap", async () => {
    const encoder = new TextEncoder();
    const text = "x".repeat(MAX_ANSWER_CHARS + 100);
    const chunks: string[] = [];
    for (let index = 0; index < text.length; index += 500_000) {
      chunks.push(
        `data: ${JSON.stringify({ choices: [{ delta: { content: text.slice(index, index + 500_000) } }] })}\n\n`,
      );
    }
    chunks.push('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });
    await expect(readOpenAiStream(body, {})).rejects.toMatchObject({ code: "stream_too_large" });
  });

  it("refuses OpenAI tool arguments past the answer cap", async () => {
    const encoder = new TextEncoder();
    const argument = "x".repeat(500_000);
    const chunks: string[] = [];
    for (let index = 0; index < 5; index += 1) {
      const delta = { tool_calls: [{ index: 0, id: "call_1", function: { name: "run", arguments: argument } }] };
      chunks.push(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`);
    }
    chunks.push('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });
    await expect(readOpenAiStream(body, {})).rejects.toMatchObject({ code: "stream_too_large" });
  });

  it("refuses a stream that opens too many tool calls", async () => {
    const encoder = new TextEncoder();
    const chunks: string[] = [];
    for (let index = 0; index <= MAX_TOOL_CALLS; index += 1) {
      chunks.push(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index }] } }] })}\n\n`);
    }
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });
    await expect(readOpenAiStream(body, {})).rejects.toMatchObject({ code: "stream_too_large" });
  });

  it("checks the answer size helper", () => {
    expect(() => assertAnswerSize("x".repeat(MAX_ANSWER_CHARS + 1), "")).toThrow();
  });
});
