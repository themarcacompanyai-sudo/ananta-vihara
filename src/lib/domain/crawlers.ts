/** Search and AI crawlers, by the name they give in their user agent. The first match wins. */
export const CRAWLERS: [RegExp, string][] = [
  [/OAI-SearchBot/i, "OAI-SearchBot"], [/GPTBot/i, "GPTBot (OpenAI)"], [/ChatGPT-User/i, "ChatGPT-User"], [/PerplexityBot|Perplexity-User/i, "PerplexityBot"], [/ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai/i, "ClaudeBot"],
  [/Google-Extended/i, "Google-Extended"], [/Googlebot|GoogleOther/i, "Googlebot"], [/bingbot/i, "Bingbot"], [/Applebot/i, "Applebot"], [/DuckAssistBot|DuckDuckBot/i, "DuckDuckBot"], [/Amazonbot/i, "Amazonbot"], [/meta-externalagent/i, "Meta AI"], [/CCBot/i, "CCBot"], [/YandexBot/i, "YandexBot"],
];
export const crawlerName = (ua: string): string | null => CRAWLERS.find(([re]) => re.test(ua))?.[1] ?? null;

const AI_HOSTS = /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com|you\.com|meta\.ai)$/;
/** Where a visit came from, for the visitor channels chart. */
export function channelOf(host: string | null, source: string | null, medium: string | null): string {
  const h = (host ?? "").toLowerCase();
  const s = (source ?? "").toLowerCase();
  if (/chatgpt|openai|perplexity|claude|gemini|copilot/.test(s) || AI_HOSTS.test(h)) return "AI assistants";
  if (/gbp|gmb|maps|business.?profile/.test(s) || h.startsWith("maps.")) return "Google Maps";
  if (/whatsapp|wa\.me/.test(s) || /(^|\.)(whatsapp\.com|wa\.me)$/.test(h)) return "WhatsApp shares";
  if (/cpc|ppc|paid/.test((medium ?? "").toLowerCase())) return "Paid ads";
  if (/instagram|^ig$/.test(s) || /instagram\.com$/.test(h)) return "Instagram";
  if (/facebook|^fb$/.test(s) || /(facebook\.com|fb\.me)$/.test(h)) return "Facebook";
  if (/youtube/.test(s) || /(youtube\.com|youtu\.be)$/.test(h)) return "YouTube";
  if (/(^|\.)google\./.test(h) || s === "google") return "Google search";
  if (/(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org)$/.test(h)) return "Other search";
  return h || s ? "Other sites" : "Direct";
}

/** The page a visitor landed on, grouped the way the owner thinks about the site. */
export function pageGroup(path: string): string {
  const p = path.replace(/^\/ta(?=\/|$)/, "") || "/";
  if (p === "/") return "Home page";
  if (p.startsWith("/rooms") || p.startsWith("/accommodation")) return "Room pages";
  if (p.startsWith("/temples") || p.startsWith("/nava-")) return "Temple guides";
  if (p.startsWith("/festivals")) return "Festival pages";
  if (p.startsWith("/journey-planner") || p.startsWith("/pilgrimage")) return "Journey planner";
  if (p.startsWith("/journal") || p.startsWith("/guides") || p.startsWith("/blog")) return "Travel journal";
  if (p.startsWith("/contact") || p.startsWith("/book")) return "Contact & booking";
  return "Other pages";
}
