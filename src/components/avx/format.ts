import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";

export const inr = (paise: number) => formatINR(paise);
/** "12 Jul" and "12 Jul 2026" from a YYYY-MM-DD date. */
export const fd = (d: string) => formatDate(d, "en", { day: "numeric", month: "short" });
export const fdy = (d: string) => formatDate(d);
const IST = "Asia/Kolkata";
export const clock = (at: string | Date) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: IST });
export const when = (at: string | Date) => new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: IST });
export const istDay = (at: string | Date) => new Date(at).toLocaleDateString("en-CA", { timeZone: IST });
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const mask = (phone: string) => {
  const k = phone.replace(/\D/g, "").slice(-10);
  return k.length < 10 ? phone || "No number" : `${k.slice(0, 2)}•••••${k.slice(-3)}`;
};
