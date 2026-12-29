import "server-only";
import { waReason } from "@/lib/domain/whatsapp";
import { env } from "../env";
import { AppError } from "../errors";

const GRAPH = "https://graph.facebook.com/v27.0";

interface MetaError { message?: string; code?: number; error_user_title?: string; error_user_msg?: string; error_data?: { details?: string } }

/** Calls WhatsApp's Cloud API. The token travels in a header, so it never appears in an address or a log. */
export async function wa<T>(path: string, init: { params?: Record<string, string>; json?: unknown; method?: "GET" | "POST" } = {}): Promise<T> {
  const url = new URL(`${GRAPH}/${path}`);
  for (const [k, v] of Object.entries(init.params ?? {})) url.searchParams.set(k, v);
  let r: Response;
  try {
    r = await fetch(url, {
      method: init.method ?? (init.json ? "POST" : "GET"), cache: "no-store", signal: AbortSignal.timeout(15_000),
      headers: { authorization: `Bearer ${env().WHATSAPP_ACCESS_TOKEN}`, ...(init.json ? { "content-type": "application/json" } : {}) },
      body: init.json ? JSON.stringify(init.json) : undefined,
    });
  } catch {
    throw new AppError("whatsapp_unreachable", "Meta didn't answer in time. Try again in a minute.", 502);
  }
  const j = (await r.json().catch(() => ({}))) as T & { error?: MetaError };
  if (!r.ok || j.error) {
    const e = j.error ?? {};
    throw new AppError("whatsapp_api", waReason(e.code, e.error_user_msg ?? e.error_data?.details ?? e.message ?? `HTTP ${r.status}`), 502);
  }
  return j;
}
