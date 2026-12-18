import Anthropic from "@anthropic-ai/sdk";
import { env, integrations } from "../env";
import { notConfigured } from "../errors";

let client: Anthropic | null = null;

export function anthropic(): Anthropic {
  if (!integrations.ai()) throw notConfigured("The AI service");
  client ??= new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, maxRetries: 2, timeout: 120_000 });
  return client;
}

export function aiModel(): string {
  return env().AI_MODEL;
}

/**
 * Server-side refusal fallback (beta). Enabled for the 5.x model family; when a
 * request is declined by a safety classifier the API retries on a fallback
 * model inside the same call.
 */
export function fallbackParams(model: string): { betas?: Anthropic.Beta.AnthropicBeta[]; fallbacks?: "default" } {
  return /^claude-(opus-5|sonnet-5-5|fable-5)/.test(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {};
}
