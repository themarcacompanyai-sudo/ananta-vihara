import "server-only";
import { GoogleGenAI, type GenerateContentConfig, type GenerateContentResponse } from "@google/genai";
import { env, integrations } from "../env";
import { AppError } from "../errors";

let client: GoogleGenAI | null = null;

/** The official Google Gen AI SDK client. The key stays on the server. */
export function gemini(): GoogleGenAI {
  if (!integrations.gemini()) throw new AppError("unconfigured", "Add GEMINI_API_KEY to the server environment to use the AI Blog Studio.", 503);
  client ??= new GoogleGenAI({ apiKey: env().GEMINI_API_KEY! });
  return client;
}

export function geminiModel(): string {
  return env().GEMINI_MODEL;
}

export interface GroundingSource {
  url: string;
  title: string;
}

/**
 * Calls Gemini once with a timeout and maps its failures to messages an
 * editor can act on. Returns the text and any Google Search sources it used.
 */
export async function generate(prompt: string, config: GenerateContentConfig, timeoutMs = 110_000): Promise<{ text: string; sources: GroundingSource[]; queries: string[] }> {
  let res: GenerateContentResponse;
  try {
    res = await gemini().models.generateContent({
      model: geminiModel(),
      contents: prompt,
      config: { ...config, abortSignal: AbortSignal.timeout(timeoutMs) },
    });
  } catch (e) {
    if (e instanceof AppError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    if (/API key|PERMISSION_DENIED|401|403/i.test(msg)) throw new AppError("ai_auth", "Gemini refused the API key. Check GEMINI_API_KEY.", 502);
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) throw new AppError("ai_quota", "Gemini's usage limit was reached. Wait a few minutes or check the Google AI quota.", 429);
    if (/not found|404|model/i.test(msg)) throw new AppError("ai_model", `Gemini could not use the model “${geminiModel()}”. Check GEMINI_MODEL.`, 502);
    if (/abort|timeout/i.test(msg)) throw new AppError("ai_timeout", "Gemini took too long. Try again, or shorten the brief.", 504);
    throw new AppError("ai_error", "Gemini could not complete this step. Try again in a moment.", 502);
  }
  const cand = res.candidates?.[0];
  const finish = cand?.finishReason;
  if (finish && !["STOP", "FINISH_REASON_UNSPECIFIED"].includes(finish)) {
    if (finish === "MAX_TOKENS") throw new AppError("ai_truncated", "The draft was cut short. Try fewer sections or regenerate one section at a time.", 502);
    throw new AppError("ai_blocked", `Gemini stopped (${finish.toLowerCase().replace(/_/g, " ")}). Adjust the brief and try again.`, 502);
  }
  const text = res.text ?? "";
  if (!text.trim()) throw new AppError("ai_empty", "Gemini returned nothing. Try again.", 502);
  const meta = cand?.groundingMetadata;
  const sources = (meta?.groundingChunks ?? [])
    .map((c) => c.web)
    .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri))
    .map((w) => ({ url: w.uri, title: w.title ?? "" }));
  return { text, sources, queries: meta?.webSearchQueries ?? [] };
}

/** Parses a JSON reply, tolerating a Markdown code fence around it. */
export function parseJson<T>(text: string): T {
  const raw = text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "");
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new AppError("ai_format", "Gemini's reply was not in the expected format. Try again.", 502);
  }
}

/**
 * Google Search grounding returns redirect links. Follow each once (no body
 * downloaded) to record the real page address; keep the redirect if the
 * publisher's site does not answer quickly.
 */
export async function resolveSources(sources: GroundingSource[]): Promise<GroundingSource[]> {
  const unique = [...new Map(sources.map((s) => [s.url, s])).values()].slice(0, 12);
  const resolved = await Promise.all(
    unique.map(async (s) => {
      if (!/^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\//.test(s.url)) return s;
      try {
        const r = await fetch(s.url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(5000) });
        const loc = r.headers.get("location");
        return loc && /^https:\/\//.test(loc) ? { url: loc, title: s.title } : s;
      } catch {
        return s;
      }
    }),
  );
  return [...new Map(resolved.map((s) => [s.url, s])).values()];
}
