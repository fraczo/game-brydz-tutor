import { afterEach, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import { Assistant, AssistantError, assistantConfigFromEnv, pcmToWav } from "../src/assistant.js";
import { buildServer } from "../src/app.js";
import { Store } from "../src/db.js";

const cfg = (apiKey: string | null) => ({
  apiKey, model: "m", ttsModel: "t", voice: "v", timeoutMs: 1000,
});

function fakeFetch(body: unknown, status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  return { fn, calls };
}

describe("asystent Gemini", () => {
  it("bez klucza jest wyłączony i nie wysyła niczego", async () => {
    const a = new Assistant(cfg(null), "zasady");
    expect(a.rulesEnabled).toBe(false);
    await expect(a.askRules("co to 1BA?")).rejects.toThrow(AssistantError);
    await expect(a.speak("tekst")).rejects.toThrow("wyłączony");
  });

  it("pytanie idzie z kluczem w nagłówku, bez klucza w adresie, z publicznymi zasadami", async () => {
    const { fn } = fakeFetch({});
    const ok = fakeFetch({ candidates: [{ content: { parts: [{ text: "Odpowiedź." }] } }] });
    const a = new Assistant(cfg("SEKRET"), "PUBLICZNE ZASADY", ok.fn);
    expect(await a.askRules("  co to Stayman?  ")).toBe("Odpowiedź.");
    const call = ok.calls[0]!;
    expect(call.url).not.toContain("SEKRET");
    expect((call.init.headers as Record<string, string>)["x-goog-api-key"]).toBe("SEKRET");
    const sent = String(call.init.body);
    expect(sent).toContain("PUBLICZNE ZASADY");
    expect(sent).toContain("co to Stayman?");
    expect(sent).not.toContain("SEKRET");

  });

  it("błąd sieci i pusta odpowiedź dają czytelny komunikat", async () => {
    const failing = new Assistant(cfg("k"), "z", async () => { throw new Error("boom k"); });
    await expect(failing.askRules("pytanie")).rejects.toThrow("chwilowo niedostępny");
    const empty = new Assistant(cfg("k"), "z", fakeFetch({ candidates: [] }).fn);
    await expect(empty.askRules("pytanie")).rejects.toThrow("nie odpowiedział");
    const bad = new Assistant(cfg("k"), "z", fakeFetch({}, 500).fn);
    await expect(bad.askRules("pytanie")).rejects.toThrow("(500)");
  });

  it("lektor zwraca WAV i zapamiętuje wynik", async () => {
    const pcm = Buffer.alloc(4800, 1);
    const f = fakeFetch({ candidates: [{ content: { parts: [{ inlineData: { data: pcm.toString("base64"), mimeType: "audio/L16" } }] } }] });
    const a = new Assistant(cfg("k"), "z", f.fn);
    const wav = await a.speak("Witaj przy stole.");
    expect(wav.subarray(0, 4).toString()).toBe("RIFF");
    expect(wav.length).toBe(44 + pcm.length);
    await a.speak("Witaj przy stole.");
    expect(f.calls.length).toBe(1);
  });

  it("konfiguracja z env i nagłówek WAV", () => {
    const c = assistantConfigFromEnv({ GEMINI_API_KEY: " abc " } as NodeJS.ProcessEnv);
    expect(c.apiKey).toBe("abc");
    expect(c.model).toBe("gemini-2.5-flash");
    expect(assistantConfigFromEnv({} as NodeJS.ProcessEnv).apiKey).toBeNull();
    const wav = pcmToWav(Buffer.alloc(2), 24000);
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt16LE(34)).toBe(16);
  });
});

let server: Awaited<ReturnType<typeof buildServer>> | null = null;
afterEach(async () => {
  await server?.app.close();
  server = null;
});

describe("trasy asystenta", () => {
  it("/api/assistant pokazuje dostępność; bez klucza lektor zwraca 503", async () => {
    server = await buildServer({ store: new Store(":memory:"), port: 0, assistant: new Assistant(cfg(null), "z") });
    await server.app.listen({ port: 0, host: "127.0.0.1" });
    const base = `http://127.0.0.1:${(server.app.server.address() as AddressInfo).port}`;
    expect(await (await fetch(`${base}/api/assistant`)).json()).toEqual({ rules: false, tts: false });
    const res = await fetch(`${base}/api/tts`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "x" }) });
    expect(res.status).toBe(503);
  });
});
