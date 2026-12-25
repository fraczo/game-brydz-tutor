import { createHash } from "node:crypto";

/**
 * Opcjonalny asystent Gemini (CLAUDE.md: LLM nie jest wymagany do gry, ma timeout i nie blokuje kolejki).
 * Wysyłane są tylko: pytanie ucznia, publiczne zasady aplikacji i teksty lekcji. Nigdy ręce ani podpowiedzi.
 * Klucz idzie w nagłówku (nie w adresie), a błędy nie zawierają treści zapytania ani klucza.
 */
export interface AssistantConfig {
  apiKey: string | null;
  model: string;
  ttsModel: string;
  voice: string;
  timeoutMs: number;
}

export class AssistantError extends Error {}

export function assistantConfigFromEnv(env: NodeJS.ProcessEnv): AssistantConfig {
  const key = env.GEMINI_API_KEY?.trim() || null;
  return {
    apiKey: key,
    model: env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    ttsModel: env.GEMINI_TTS_MODEL?.trim() || "gemini-2.5-flash-preview-tts",
    voice: env.GEMINI_TTS_VOICE?.trim() || "Kore",
    timeoutMs: 15000,
  };
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const API = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_QUESTION = 500;
const MAX_TTS_TEXT = 1200;
const TTS_CACHE_LIMIT = 60;

export class Assistant {
  private readonly ttsCache = new Map<string, Buffer>();

  constructor(
    private readonly cfg: AssistantConfig,
    private readonly publicRules: string,
    private readonly fetchImpl: Fetch = (url, init) => fetch(url, init),
  ) {}

  get rulesEnabled(): boolean {
    return this.cfg.apiKey !== null;
  }

  get ttsEnabled(): boolean {
    return this.cfg.apiKey !== null;
  }

  /** Odpowiedź na pytanie o zasady. Odpowiada wyłącznie na podstawie publicznych zasad. */
  async askRules(question: string): Promise<string> {
    if (!this.cfg.apiKey) throw new AssistantError("Pytania do asystenta są wyłączone (brak klucza).");
    const q = question.trim().slice(0, MAX_QUESTION);
    if (!q) throw new AssistantError("Wpisz pytanie.");
    const body = {
      systemInstruction: {
        parts: [{
          text: "Odpowiadasz po polsku, krótko (najwyżej 6 zdań), na pytania o zasady licytacji i gry w brydża, "
            + "w uproszczonym systemie tej aplikacji. Opierasz się wyłącznie na poniższych zasadach. "
            + "Jeśli pytanie wykracza poza nie, napisz to wprost. Nie oceniaj konkretnych rąk ani zagrań przy stole.\n\n"
            + this.publicRules,
        }],
      },
      contents: [{ role: "user", parts: [{ text: q }] }],
      generationConfig: { maxOutputTokens: 400, temperature: 0.2 },
    };
    const json = await this.call(this.cfg.model, body);
    const text = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
    if (!text) throw new AssistantError("Asystent nie odpowiedział. Spróbuj ponownie.");
    return text;
  }

  /** Lektor: tekst (publiczny) → WAV. Wyniki są zapamiętywane. */
  async speak(text: string): Promise<Buffer> {
    if (!this.cfg.apiKey) throw new AssistantError("Lektor jest wyłączony (brak klucza).");
    const clean = text.trim().slice(0, MAX_TTS_TEXT);
    if (!clean) throw new AssistantError("Brak tekstu do przeczytania.");
    const key = createHash("sha256").update(clean).digest("hex");
    const cached = this.ttsCache.get(key);
    if (cached) return cached;
    const body = {
      contents: [{ parts: [{ text: clean }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: this.cfg.voice } } },
      },
    };
    const json = await this.call(this.cfg.ttsModel, body);
    const inline = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
    if (!inline?.data) throw new AssistantError("Lektor nie zwrócił dźwięku.");
    const pcm = Buffer.from(inline.data, "base64");
    const wav = pcmToWav(pcm, 24000);
    if (this.ttsCache.size >= TTS_CACHE_LIMIT) this.ttsCache.delete(this.ttsCache.keys().next().value!);
    this.ttsCache.set(key, wav);
    return wav;
  }

  private async call(model: string, body: unknown): Promise<GeminiResponse> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${API}/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": this.cfg.apiKey! },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
      });
    } catch {
      throw new AssistantError("Asystent jest chwilowo niedostępny.");
    }
    if (!res.ok) throw new AssistantError(`Asystent zwrócił błąd (${res.status}).`);
    return (await res.json()) as GeminiResponse;
  }
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; inlineData?: { data?: string; mimeType?: string } }[] } }[];
}

/** Opakowanie surowego PCM 16-bit mono w nagłówek WAV (przeglądarka odtwarza bez dekodowania). */
export function pcmToWav(pcm: Buffer, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
