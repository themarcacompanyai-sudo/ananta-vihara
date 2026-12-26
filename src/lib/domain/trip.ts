import { z } from "zod";
import { addDays, daysBetween } from "@/lib/dates";
import { haversineMeters } from "@/lib/geo";
import { roadKm } from "./temple-roads";

/**
 * The trip planner's rules. No browser or database code, so the website, the console preview
 * and the tests all run exactly the same planner on whatever approved places they are given.
 */

export type TripLocale = "en" | "ta";
export const PLAN_STYLES = { road: "Road map", timeline: "Timeline", table: "Table", cards: "Day cards", route: "Route view" } as const;
export type PlanStyle = keyof typeof PLAN_STYLES;
export const QUESTION_TYPES = { text: "Short text", number: "Number", select: "Dropdown", time: "Time", date: "Date", toggle: "Yes / no", voice: "Text + voice note" } as const;
export type QuestionType = keyof typeof QUESTION_TYPES;
export const KB_KINDS = { temple: "Temple", place: "Place", restaurant: "Restaurant", driver: "Driver", priest: "Priest", vendor: "Vendor" } as const;
export type KbKind = keyof typeof KB_KINDS;
export const CIRCUITS = { nava_tirupati: "Nava Tirupati", nava_kailayam: "Nava Kailasam", tiruchendur: "Tiruchendur", other: "Other temples" } as const;
export type Circuit = keyof typeof CIRCUITS;

/** Places a trip can start from. Road distances to the stay were measured on OpenStreetMap; times allow for traffic. */
export const ARRIVALS: Record<string, { kind: "Flight" | "Train" | "Bus"; km: number; mins: number; at: readonly [lat: number, lng: number]; via: RegExp | null; ta: string }> = {
  "Thoothukudi Airport": { kind: "Flight", km: 25, mins: 45, at: [8.72643, 78.02763], via: /srivaikun/, ta: "தூத்துக்குடி விமான நிலையம்" },
  "Madurai Airport": { kind: "Flight", km: 164, mins: 210, at: [9.83631, 78.08967], via: /srivaikun/, ta: "மதுரை விமான நிலையம்" },
  "Trivandrum Airport": { kind: "Flight", km: 166, mins: 240, at: [8.48196, 76.91963], via: null, ta: "திருவனந்தபுரம் விமான நிலையம்" },
  "Tirunelveli Junction": { kind: "Train", km: 35, mins: 60, at: [8.73122, 77.70834], via: /srivaikun/, ta: "திருநெல்வேலி சந்திப்பு" },
  "Alwarthirunagari station": { kind: "Train", km: 3, mins: 10, at: [8.60158, 77.94275], via: null, ta: "ஆழ்வார்திருநகரி ரயில் நிலையம்" },
  "Nazareth station": { kind: "Train", km: 7, mins: 15, at: [8.5644, 77.97583], via: null, ta: "நாசரேத் ரயில் நிலையம்" },
  "Srivaikuntam station": { kind: "Train", km: 8, mins: 20, at: [8.62274, 77.90584], via: null, ta: "ஸ்ரீவைகுண்டம் ரயில் நிலையம்" },
  "Tiruchendur station": { kind: "Train", km: 29, mins: 50, at: [8.50246, 78.1173], via: /tenti?rupe/, ta: "திருச்செந்தூர் ரயில் நிலையம்" },
  "Thoothukudi station": { kind: "Train", km: 39, mins: 60, at: [8.806, 78.15535], via: null, ta: "தூத்துக்குடி ரயில் நிலையம்" },
  "Tirunelveli bus stand": { kind: "Bus", km: 34, mins: 60, at: [8.70267, 77.72772], via: /srivaikun/, ta: "திருநெல்வேலி பேருந்து நிலையம்" },
  "Thoothukudi bus stand": { kind: "Bus", km: 39, mins: 60, at: [8.81057, 78.13736], via: null, ta: "தூத்துக்குடி பேருந்து நிலையம்" },
  "Tiruchendur bus stand": { kind: "Bus", km: 29, mins: 50, at: [8.50208, 78.11905], via: /tenti?rupe/, ta: "திருச்செந்தூர் பேருந்து நிலையம்" },
  "Srivaikuntam bus stand": { kind: "Bus", km: 8, mins: 20, at: [8.62976, 77.91069], via: null, ta: "ஸ்ரீவைகுண்டம் பேருந்து நிலையம்" },
};

/* ------------------------------ Where the trip starts ------------------------------ */

export const STARTS = { airport: "Airport", station: "Railway station", busto: "Bus stand", home: "My own place", stay: "At Ananta Vihara" } as const;
export type StartKind = keyof typeof STARTS;
const START_VEHICLE: Record<StartKind, string> = { airport: "Flight", station: "Train", busto: "Bus", home: "Car", stay: "Car" };
/** Questions the start picker asks in its own way. */
export const START_KEYS = ["vehicle", "airport", "station", "busto"];

export function startOf(a: Answers): StartKind {
  if (a.start === "stay") return "stay";
  return a.vehicle === "Flight" ? "airport" : a.vehicle === "Train" ? "station" : a.vehicle === "Bus" ? "busto" : "home";
}
export const startPoints = (k: StartKind): string[] => Object.keys(ARRIVALS).filter((p) => ARRIVALS[p].kind === START_VEHICLE[k]);
/** The answers after choosing a kind of start, and the exact place for airports, stations and bus stands. */
export function withStart(a: Answers, kind: StartKind, point?: string): Answers {
  const next: Answers = { ...a, start: kind === "stay" ? "stay" : "", vehicle: START_VEHICLE[kind] };
  const points = startPoints(kind);
  if (points.length) next[kind] = point ?? (points.includes(asText(a[kind])) ? a[kind] : points[0]);
  return next;
}

/* ------------------------------ Questions ------------------------------ */

export const questionSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/),
  label: z.string().trim().min(2, "Write the question").max(140),
  type: z.enum(Object.keys(QUESTION_TYPES) as [QuestionType, ...QuestionType[]]),
  options: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  required: z.boolean().default(false),
  showIf: z.object({ q: z.string().max(40), op: z.enum(["is", "not"]), v: z.string().max(80) }).nullable().default(null),
  /** Drives the itinerary: may be renamed and moved, not deleted. */
  system: z.boolean().default(false),
  ph: z.string().max(200).default(""),
});
export type Question = z.infer<typeof questionSchema>;
export type Answers = Record<string, string | boolean>;

const Q = (key: string, label: string, type: QuestionType, extra: Partial<Question> = {}): Question => ({ key, label, type, options: [], required: false, showIf: null, system: false, ph: "", ...extra });
const of = (kind: string) => Object.keys(ARRIVALS).filter((k) => ARRIVALS[k].kind === kind);

export const DEFAULT_QUESTIONS: Question[] = [
  Q("from", "Coming from", "text", { required: true, system: true, ph: "e.g. Chennai" }),
  Q("people", "How many people", "number", { system: true }),
  Q("elders", "Travelling with elders (slower pace)", "toggle", { system: true }),
  Q("vehicle", "Travelling by", "select", { options: ["Car", "Train", "Flight", "Bus"], system: true }),
  Q("airport", "Which airport?", "select", { options: of("Flight"), showIf: { q: "vehicle", op: "is", v: "Flight" }, system: true }),
  Q("station", "Which railway station?", "select", { options: of("Train"), showIf: { q: "vehicle", op: "is", v: "Train" }, system: true }),
  Q("busfrom", "Boarding the bus from", "text", { showIf: { q: "vehicle", op: "is", v: "Bus" }, ph: "e.g. Chennai Koyambedu" }),
  Q("busto", "Getting down at", "select", { options: of("Bus"), showIf: { q: "vehicle", op: "is", v: "Bus" }, system: true }),
  Q("arrdate", "Arrival date", "date", { system: true }),
  Q("eta", "Arrival time", "time", { system: true }),
  Q("cab", "Need a cab from there?", "select", { options: ["Yes, arrange a cab", "No, we will manage"], showIf: { q: "vehicle", op: "not", v: "Car" }, system: true }),
  Q("days", "Days", "select", { options: ["1", "2", "3", "4", "5"], system: true }),
  Q("want", "Want to see", "select", { options: ["Nava Tirupati", "Nava Tirupati + Tiruchendur", "Nava Kailasam", "Suggest for me"], system: true }),
  Q("breaks", "Add refreshment and rest breaks", "toggle", { system: true }),
  Q("free", "Or tell us your plan (type or record a voice note)", "voice", { system: true }),
];

/** The saved questions, or the built-in ones. A damaged entry is dropped and a missing planning question restored. */
export function readQuestions(saved: unknown): Question[] {
  if (!Array.isArray(saved) || !saved.length) return DEFAULT_QUESTIONS;
  const list = saved.map((x) => questionSchema.safeParse(x)).filter((r) => r.success).map((r) => r.data);
  return [...list, ...DEFAULT_QUESTIONS.filter((d) => d.system && !list.some((q) => q.key === d.key))];
}

const asText = (v: string | boolean | undefined) => (typeof v === "boolean" ? String(v) : (v ?? ""));

export function isShown(q: Question, a: Answers, all: Question[], depth = 0): boolean {
  if (!q.showIf) return true;
  const parent = all.find((x) => x.key === q.showIf!.q);
  if (!parent || depth > 5) return true;
  if (!isShown(parent, a, all, depth + 1)) return false;
  const v = asText(a[parent.key] ?? (parent.type === "toggle" ? false : ""));
  return q.showIf.op === "not" ? v !== q.showIf.v : v === q.showIf.v;
}

export function defaultAnswers(questions: Question[], today: string): Answers {
  const first: Answers = { people: "2", arrdate: addDays(today, 1), eta: "10:30", days: "2" };
  return Object.fromEntries(questions.map((q) => [q.key, q.type === "toggle" ? false : q.type === "select" ? (q.options.includes(String(first[q.key])) ? first[q.key] : (q.options[0] ?? "")) : (first[q.key] ?? "")]));
}

/* ------------------------------ Tamil ------------------------------ */

const TA: Record<string, string> = {
  "Coming from": "எங்கிருந்து வருகிறீர்கள்", "How many people": "எத்தனை பேர்", "Travelling with elders (slower pace)": "மூத்தோர் உடன் வருகிறார்கள் (நிதானமான வேகம்)", "Travelling by": "பயண முறை",
  "Which airport?": "எந்த விமான நிலையம்?", "Which railway station?": "எந்த ரயில் நிலையம்?", "Boarding the bus from": "பேருந்து ஏறும் இடம்", "Getting down at": "இறங்கும் இடம்", "Arrival date": "வருகை தேதி", "Arrival time": "வருகை நேரம்",
  "Start time": "புறப்படும் நேரம்", "Start date": "தொடங்கும் நாள்", Airport: "விமான நிலையம்", "Railway station": "ரயில் நிலையம்", "Bus stand": "பேருந்து நிலையம்", "My own place": "என் ஊரிலிருந்து காரில்", "At Ananta Vihara": "அனந்த விஹாராவிலிருந்து",
  "Need a cab from there?": "அங்கிருந்து கார் வேண்டுமா?", Days: "நாட்கள்", "Want to see": "எதைப் பார்க்க விரும்புகிறீர்கள்", "Add refreshment and rest breaks": "சிற்றுண்டி, ஓய்வு இடைவேளைகளைச் சேர்க்கவும்",
  "Or tell us your plan (type or record a voice note)": "அல்லது உங்கள் திட்டத்தைச் சொல்லுங்கள் (எழுதலாம் அல்லது குரலில் பதிவு செய்யலாம்)",
  "Landing time at the airport": "விமானம் தரையிறங்கும் நேரம்", "Train arrival time at the station": "ரயில் வந்து சேரும் நேரம்", "Bus arrival time at the stand": "பேருந்து வந்து சேரும் நேரம்", "Expected arrival time in Thirukolur": "திருக்கோளூர் வந்து சேரும் நேரம்",
  Car: "கார்", Train: "ரயில்", Flight: "விமானம்", Bus: "பேருந்து", "Yes, arrange a cab": "ஆம், கார் ஏற்பாடு செய்யவும்", "No, we will manage": "வேண்டாம், நாங்களே பார்த்துக்கொள்கிறோம்",
  "Nava Tirupati": "நவ திருப்பதி", "Nava Tirupati + Tiruchendur": "நவ திருப்பதி + திருச்செந்தூர்", "Nava Kailasam": "நவ கைலாயம்", "Suggest for me": "நீங்களே பரிந்துரைக்கவும்",
  "e.g. Chennai": "எ.கா. சென்னை", "e.g. Chennai Koyambedu": "எ.கா. சென்னை கோயம்பேடு",
  ...Object.fromEntries(Object.entries(ARRIVALS).map(([k, v]) => [k, v.ta])),
};
/** Built-in wording in the guest's language. Text the owner wrote is shown as written. */
export const say = (text: string, locale: TripLocale) => (locale === "ta" ? (TA[text] ?? text) : text);

const ETA_LABEL: Record<string, string> = { Flight: "Landing time at the airport", Train: "Train arrival time at the station", Bus: "Bus arrival time at the stand", Car: "Expected arrival time in Thirukolur" };
export function questionLabel(q: Question, a: Answers, locale: TripLocale): string {
  const label = q.key === "eta" && q.label === "Arrival time" ? (a.start === "stay" ? "Start time" : (ETA_LABEL[asText(a.vehicle)] ?? q.label)) : q.label;
  return say(q.key === "arrdate" && q.label === "Arrival date" && a.start === "stay" ? "Start date" : label, locale);
}

/* ------------------------------ Clock ------------------------------ */

export const clock = (m: number, locale: TripLocale = "en") => {
  const h = Math.floor(m / 60) % 24;
  const t = `${h % 12 || 12}:${String(Math.round(m) % 60).padStart(2, "0")}`;
  return locale === "ta" ? `${h < 12 ? "காலை" : h < 16 ? "மதியம்" : h < 19 ? "மாலை" : "இரவு"} ${t}` : `${t} ${h < 12 ? "AM" : "PM"}`;
};
export const lasts = (m: number, locale: TripLocale = "en") => {
  const [h, min] = locale === "ta" ? ["மணி", "நிமிடம்"] : ["h", "min"];
  return m >= 60 ? `${Math.floor(m / 60)} ${h}${m % 60 ? ` ${m % 60} ${min}` : ""}` : `${m} ${min}`;
};

export type Window = [open: number, close: number];
/** The usual hours of the temples here, used when an item has no readable timings of its own. */
export const USUAL_HOURS: Window[] = [[360, 720], [1020, 1230]];

/** Reads "6 AM – 12 PM, 5 – 8:30 PM" (or 24-hour times) into minutes. Empty when nothing can be read. */
export function readHours(text: string): Window[] {
  const out: Window[] = [];
  const rx = /(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)?\s*(?:–|—|-|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)?/gi;
  for (const m of text.matchAll(rx)) {
    const at = (h: string, min: string | undefined, ap: string | undefined) => {
      const half = ap?.toLowerCase().replace(/\./g, "");
      return ((half ? (+h % 12) + (half === "pm" ? 12 : 0) : +h) * 60) + +(min ?? 0);
    };
    const close = at(m[4], m[5], m[6]);
    let open = at(m[1], m[2], m[3] ?? m[6]);
    if (open >= close && !m[3]) open = at(m[1], m[2], "am");
    if (open < close && close <= 1440) out.push([open, close]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/* ------------------------------ Free text ------------------------------ */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MRX = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";

interface Note { arr?: string; until?: string; days?: number; people?: number; vehicle?: string; elders?: boolean; eta?: string; from?: string; want?: string; arrival?: string }

/** Picks the trip details out of a guest's own words. Only reports what it can see. */
export function readNote(text: string, today: string): Note {
  const t = text.toLowerCase();
  const r: Note = {};
  if (!t.trim()) return r;
  const dateRx = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?${MRX}|${MRX}\\s*(\\d{1,2})(?!\\d)`, "g");
  const toDate = (m: RegExpMatchArray): string | undefined => {
    const day = +(m[1] || m[4]);
    const month = MONTHS.indexOf((m[2] || m[3]).slice(0, 3)) + 1;
    const make = (y: number) => `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const year = +today.slice(0, 4);
    const d = make(year) < today ? make(year + 1) : make(year);
    const real = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(real.getTime()) && real.toISOString().slice(0, 10) === d ? d : undefined;
  };
  const until = t.match(new RegExp(`(?:until|till|upto|up to|to|leave on|leaving on|return on)\\s+((?:\\d{1,2}(?:st|nd|rd|th)?\\s*(?:of\\s+)?${MRX})|(?:${MRX}\\s*\\d{1,2}(?!\\d)))`));
  if (until) {
    const m = [...until[1].matchAll(dateRx)][0];
    if (m) r.until = toDate(m);
  }
  const first = [...t.matchAll(dateRx)].find((m) => !until || !until[1].includes(m[0].trim()));
  if (first) r.arr = toDate(first);
  let m: RegExpMatchArray | null;
  if ((m = t.match(/(\d+)\s*(?:days?\b|naal|நாள்|நாட்கள்)/))) r.days = +m[1];
  if ((m = t.match(/(\d+)\s*(?:people|persons?|members|of us|adults|pax|பேர்)/)) || (m = t.match(/we are\s*(\d+)/))) r.people = +m[1];
  if (/flight|\bfly|airport|plane|விமான/.test(t)) r.vehicle = "Flight";
  else if (/train|railway|station|ரயில்/.test(t)) r.vehicle = "Train";
  else if (/\bbus\b|பேருந்து|பஸ்/.test(t)) r.vehicle = "Bus";
  else if (/\bcar\b|\bdriv(e|ing)\b|காரில்|கார்/.test(t)) r.vehicle = "Car";
  if (/elder|parents|grand(ma|pa|mother|father|parents)|\bamma\b|\bappa\b|senior|patti|thatha|பெற்றோர்|பாட்டி|தாத்தா|மூத்தோர்/.test(t)) r.elders = true;
  if ((m = t.match(new RegExp(`(?:at|around|by|reach(?:ing)?)\\s*(\\d{1,2})(?!\\d)(?:[:.](\\d{2}))?(?!\\s*(?:st|nd|rd|th)?\\s*(?:of\\s+)?${MRX})\\s*(am|pm|a\\.m|p\\.m)?`)))) {
    let h = +m[1];
    const min = +(m[2] || 0);
    const half = (m[4] || "").replace(".", "");
    if (half === "pm" && h < 12) h += 12;
    if (half === "am" && h === 12) h = 0;
    if (h < 24 && min < 60) r.eta = `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  }
  if ((m = t.match(/from\s+([a-z]{3,})/)) && !["the", "there", "here", "our", "home", ...MONTHS].includes(m[1])) r.from = m[1][0].toUpperCase() + m[1].slice(1);
  if (/th?iruchendh?ur|திருச்செந்தூர்/.test(t)) r.want = "Nava Tirupati + Tiruchendur";
  else if (/kaila(s|y)a/.test(t)) r.want = "Nava Kailasam";
  const points = Object.keys(ARRIVALS).filter((k) => (!r.vehicle || ARRIVALS[k].kind === r.vehicle) && t.includes(k.toLowerCase().split(" ")[0]));
  if (points.length) r.arrival = points[0];
  return r;
}

const POINT_KEY = { Flight: "airport", Train: "station", Bus: "busto" } as const;

/** Fills the form from the guest's note and says, in their language, what was understood. */
export function applyNote(questions: Question[], answers: Answers, today: string, locale: TripLocale = "en"): { answers: Answers; got: string[] } {
  const free = questions.find((q) => q.key === "free");
  const n = free ? readNote(asText(answers.free), today) : {};
  const a = { ...answers };
  const got: string[] = [];
  const ta = locale === "ta";
  const set = (key: string, value: string | boolean, label: string) => {
    const q = questions.find((x) => x.key === key);
    if (!q || (q.type === "select" && !q.options.includes(String(value)))) return;
    a[key] = value;
    got.push(label);
  };
  const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(ta ? "ta-IN" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  if (n.vehicle) a.start = "";
  if (n.vehicle) set("vehicle", n.vehicle, ta ? say(n.vehicle, "ta") : `by ${n.vehicle.toLowerCase()}`);
  if (n.arrival && ARRIVALS[n.arrival].kind === a.vehicle) set(POINT_KEY[ARRIVALS[n.arrival].kind], n.arrival, say(n.arrival, locale));
  if (n.from && !(n.arrival && n.arrival.toLowerCase().startsWith(n.from.toLowerCase()))) set("from", n.from, ta ? `${n.from} இலிருந்து` : `from ${n.from}`);
  if (n.people) set("people", String(Math.min(n.people, 30)), ta ? `${n.people} பேர்` : `${n.people} people`);
  if (n.elders) set("elders", true, ta ? "மூத்தோர் உடன்" : "with elders");
  if (n.eta) set("eta", n.eta, `${ta ? "வருகை" : "arriving"} ${clock(+n.eta.slice(0, 2) * 60 + +n.eta.slice(3), locale)}`);
  if (n.want) set("want", n.want, say(n.want, locale));
  if (n.arr) set("arrdate", n.arr, `${ta ? "வருகை" : "arrival"} ${day(n.arr)}`);
  const arrival = asText(a.arrdate) || today;
  const span = n.until ? daysBetween(arrival, n.until) + 1 : (n.days ?? 0);
  if (span >= 1) {
    const d = Math.min(span, 5);
    set("days", String(d), `${n.until ? `${ta ? "வரை" : "until"} ${day(n.until)} → ` : ""}${ta ? `${d} நாட்கள்` : `${d} day${d > 1 ? "s" : ""}`}${span > 5 ? (ta ? " (அதிகபட்சம் 5)" : " (the planner covers up to 5)") : ""}`);
  }
  return { answers: a, got };
}

/* ------------------------------ The plan ------------------------------ */

export interface TripItem { id: string; kind: KbKind; title: string; details: string; hours: string; circuit: string; mins: number | null; visit: number; km: number | null; approved: boolean; ai: boolean; slug?: string; at?: readonly [lat: number, lng: number] | null }
export interface PlanItem { m: number; txt: string; sub?: string; kind: "travel" | "stay" | "food" | "break" | "temple"; id?: string; slug?: string; /** Minutes of driving to get here from the stop before. */ mins?: number }
export interface TripPlan {
  days: PlanItem[][]; count: number; people: number; vehicle: string; elders: boolean; breaks: boolean; point: string; cab: boolean; from: string; start: StartKind;
  arrival: string; checkIn: string; checkOut: string; left: string[]; skipped: number; got: string[]; extra: [string, string][]; answers: Answers;
}

const TXT = {
  en: {
    land: "Land at {p}", arrive: "Arrive at {p}", busFrom: "Bus from {p}", cab: "Cab pickup · driver arranged by Ananta Vihara", noCab: "Take a cab or auto to Thirukolur", ride: "About {km} km · {t} to the stay",
    onWay: "on the way", home: "Arrive in Thirukolur", homeFrom: "Arrive in Thirukolur from {p}", parking: "Free covered parking at the villa", checkin: "Check in at Ananta Vihara, freshen up", early: "Check in at Ananta Vihara (early check-in on request), freshen up",
    start: "Start from Ananta Vihara after tea", begin: "Start from Ananta Vihara", end: "Back at Ananta Vihara · trip complete", closed: "Dinner and rest · temples are closed for the night", coffee: "Refreshment break · coffee and snacks", lunch: "Lunch break", rest: "Rest at the villa (temples close in the afternoon)", restTea: "Rest at the villa · tea at 4:30 PM",
    free: "Free day", freeSub: "Rest at the villa, or ask us about places nearby", out: "Check out before you start, keep your luggage in the car", back: "Back at Ananta Vihara · check out by {t}", drop: "Drop at {p} · safe journey", dropCab: "Drop at {p} by cab · safe journey", bye: "Head back home · safe journey",
    night: "Return to Ananta Vihara · dinner and rest", easy: "Return to Ananta Vihara · the rest of the day is free", yes: "Yes",
  },
  ta: {
    land: "{p} வந்து சேர்தல்", arrive: "{p} வந்து சேர்தல்", busFrom: "{p} இலிருந்து பேருந்து", cab: "கார் பிக்கப் · ஓட்டுநரை அனந்த விஹாரா ஏற்பாடு செய்யும்", noCab: "திருக்கோளூருக்கு கார் அல்லது ஆட்டோ", ride: "தங்குமிடத்திற்கு சுமார் {km} கி.மீ · {t}",
    onWay: "வழியில்", home: "திருக்கோளூர் வந்து சேர்தல்", homeFrom: "{p} இலிருந்து திருக்கோளூர் வந்து சேர்தல்", parking: "வில்லாவில் இலவச வாகன நிறுத்தம்", checkin: "அனந்த விஹாராவில் செக்-இன், சிறிது ஓய்வு", early: "அனந்த விஹாராவில் செக்-இன் (முன்கூட்டிய செக்-இன் கேட்டுப் பெறலாம்), சிறிது ஓய்வு",
    start: "தேநீருக்குப் பின் அனந்த விஹாராவிலிருந்து புறப்பாடு", begin: "அனந்த விஹாராவிலிருந்து புறப்பாடு", end: "அனந்த விஹாராவிற்குத் திரும்புதல் · பயணம் நிறைவு", closed: "இரவு உணவு, ஓய்வு · கோயில்கள் மூடப்பட்டிருக்கும்", coffee: "சிற்றுண்டி இடைவேளை · காபி, சிற்றுண்டி", lunch: "மதிய உணவு இடைவேளை", rest: "வில்லாவில் ஓய்வு (மதியம் கோயில்கள் மூடப்படும்)", restTea: "வில்லாவில் ஓய்வு · 4:30 மணிக்கு தேநீர்",
    free: "ஓய்வு நாள்", freeSub: "வில்லாவில் ஓய்வெடுக்கலாம், அருகிலுள்ள இடங்கள் பற்றி எங்களிடம் கேட்கலாம்", out: "புறப்படும் முன் செக்-அவுட், பைகளை காரில் வைத்துக்கொள்ளவும்", back: "அனந்த விஹாராவிற்குத் திரும்புதல் · {t} மணிக்குள் செக்-அவுட்", drop: "{p} இல் இறக்கிவிடுதல் · நல்ல பயணம்", dropCab: "{p} இல் காரில் இறக்கிவிடுதல் · நல்ல பயணம்", bye: "வீடு திரும்புதல் · நல்ல பயணம்",
    night: "அனந்த விஹாராவிற்குத் திரும்புதல் · இரவு உணவு, ஓய்வு", easy: "அனந்த விஹாராவிற்குத் திரும்புதல் · மீதி நாள் ஓய்வு", yes: "ஆம்",
  },
} as const;
const put = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

/** The temple groups a "Want to see" answer asks for. An answer naming none means all of them. */
export function wantedCircuits(want: string): Circuit[] {
  const w = want.toLowerCase();
  const list: Circuit[] = [];
  if (/tirupat/.test(w)) list.push("nava_tirupati");
  if (/kaila/.test(w)) list.push("nava_kailayam");
  if (/chendur/.test(w)) list.push("tiruchendur");
  return list.length ? list : (Object.keys(CIRCUITS) as Circuit[]);
}
/** "Srivaikuntam" and "Srivaikundam" are the same town, as are "Thenthiruperai" and "Tentiruperai". */
const plainName = (s: string) => s.toLowerCase().replace(/h/g, "").replace(/kund/g, "kunt").replace(/[^a-z]/g, "");

/** Minutes allowed between two temples when their positions aren't known. */
const BETWEEN = 15;
/** Minutes between two temples at a village-road pace: by the measured road, or the straight line with a third added. */
function between(a: TripItem, b: TripItem): number {
  const line = a.at && b.at ? (haversineMeters({ lat: a.at[0], lng: a.at[1] }, { lat: b.at[0], lng: b.at[1] }) / 1000) * 1.35 : null;
  const km = roadKm(a.slug, b.slug) ?? line;
  if (km === null) return BETWEEN;
  return Math.max(5, Math.ceil((km * 1.6) / 5) * 5);
}

export interface TripInput { answers: Answers; questions: Question[]; items: TripItem[]; sources: { inputs: boolean; web: boolean }; today: string; checkInTime: string; checkOutTime: string; locale?: TripLocale; excluded?: string[]; late?: boolean;
  /** Only these temples, whichever group they are in. */
  only?: string[];
  /** Visit in this order where opening hours allow; temples not listed come last. */
  order?: string[] }

export class TripError extends Error {
  constructor(message: string, readonly field: string) {
    super(message);
  }
}

const minutes = (hhmm: string) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5);

export function planTrip(input: TripInput): TripPlan {
  const { questions, today } = input;
  const locale = input.locale ?? "en";
  const T = TXT[locale];
  const { answers: a, got } = applyNote(questions, input.answers, today, locale);
  const shown = questions.filter((q) => isShown(q, a, questions));
  const val = (k: string) => (shown.some((q) => q.key === k) ? (a[k] ?? "") : "");
  const str = (k: string) => asText(val(k)).trim();
  const start = startOf(a);

  // Where they come from only matters when they drive from there.
  for (const q of shown) if (q.required && !(q.key === "from" && start !== "home") && q.type !== "toggle" && !str(q.key)) throw new TripError(locale === "ta" ? `நிரப்பவும்: ${questionLabel(q, a, locale)}` : `Please fill in: ${questionLabel(q, a, locale)}`, q.key);
  const arrival = str("arrdate") || today;
  if (arrival < today) throw new TripError(locale === "ta" ? "வருகை தேதி கடந்துவிட்டது" : "The arrival date has already passed", "arrdate");

  const people = Math.min(Math.max(Math.round(Number(str("people"))) || 2, 1), 30);
  const count = Math.min(Math.max(parseInt(str("days"), 10) || 1, 1), 5);
  const elders = val("elders") === true;
  const breaks = val("breaks") === true;
  const vehicle = str("vehicle") || "Car";
  const point = vehicle === "Flight" ? str("airport") : vehicle === "Train" ? str("station") : vehicle === "Bus" ? str("busto") : "";
  const A = ARRIVALS[point];
  const atVilla = start === "stay";
  const cab = vehicle !== "Car" && /^yes/i.test(str("cab"));
  const from = atVilla ? "" : str("from");
  const pointName = say(point, locale);
  const late = input.late ? 60 : 0;

  const circuits = wantedCircuits(str("want"));
  const chosen = input.only?.length ? new Set(input.only) : null;
  const temples = input.items.filter((k) => k.kind === "temple" && (chosen ? chosen.has(k.id) : (circuits as string[]).includes(k.circuit || "other")));
  const rank = new Map(input.order?.map((id, i) => [id, i]));
  const place = (k: TripItem) => rank.get(k.id) ?? Number.MAX_SAFE_INTEGER;
  const usable = temples.filter((k) => k.approved && k.mins != null && (k.ai ? input.sources.web : input.sources.inputs));
  const skipped = temples.filter((k) => !k.approved).length;
  const hours = new Map(usable.map((k) => { const h = readHours(k.hours); return [k.id, h.length ? h : USUAL_HOURS] as const; }));
  let queue = usable.filter((k) => !input.excluded?.includes(k.id)).sort((x, y) => (x.km ?? x.mins! / 2) - (y.km ?? y.mins! / 2));
  const stay = (k: TripItem) => (elders ? Math.max(k.visit, Math.round((k.visit * 50) / 35)) : k.visit);
  const openAt = (k: TripItem, at: number) => hours.get(k.id)!.some(([o, c]) => at >= o && at + stay(k) <= c);
  /** The next time this temple can be entered at or after `at` today, or null. */
  const nextOpen = (k: TripItem, at: number) => hours.get(k.id)!.map(([o]) => o).find((o) => o >= at && openAt(k, o)) ?? null;
  const food = input.items.find((k) => k.kind === "restaurant" && k.approved && (k.ai ? input.sources.web : input.sources.inputs));
  const places = input.items.filter((k) => k.kind === "place" && k.approved && (k.ai ? input.sources.web : input.sources.inputs));
  const lunchItem = (m: number): PlanItem => ({ m, txt: T.lunch, sub: food ? [food.title, food.details || food.hours].filter(Boolean).join(" · ") : undefined, kind: "food" });

  let t = minutes(/^\d\d:\d\d/.test(str("eta")) ? str("eta") : "10:30");
  const first: PlanItem[] = [];
  let ride: number | undefined;
  if (A) {
    first.push({ m: t, txt: put(vehicle === "Flight" ? T.land : T.arrive, { p: pointName }), sub: vehicle === "Bus" && str("busfrom") ? put(T.busFrom, { p: str("busfrom") }) : undefined, kind: "travel" });
    t += vehicle === "Flight" ? 25 : 10;
    first.push({ m: t, txt: cab ? T.cab : T.noCab, sub: put(T.ride, { km: A.km, t: lasts(A.mins, locale) }), kind: "travel" });
    let rest = A.mins;
    for (const k of queue.filter((x) => A.via?.test(plainName(x.title)))) {
      const leg = Math.round(rest * 0.6);
      if (!openAt(k, t + leg)) continue;
      first.push({ m: t + leg, txt: k.title, sub: [k.details, T.onWay].filter(Boolean).join(" · "), kind: "temple", id: k.id, slug: k.slug, mins: leg });
      queue = queue.filter((x) => x !== k);
      t += leg + stay(k);
      rest = Math.round(rest * 0.4);
    }
    t += rest;
    ride = rest;
  } else if (atVilla) first.push({ m: t, txt: T.begin, kind: "stay" });
  else first.push({ m: t, txt: from ? put(T.homeFrom, { p: from }) : T.home, sub: vehicle === "Car" ? T.parking : undefined, kind: "travel" });
  if (!atVilla) {
    first.push({ m: t, txt: t < minutes(input.checkInTime || "12:00") ? T.early : T.checkin, kind: "stay", mins: ride });
    t += elders ? 60 : 45;
  }

  const days: PlanItem[][] = [];
  const out = minutes(input.checkOutTime || "11:00");
  for (let d = 1; d <= count; d++) {
    const last = d === count;
    const day: PlanItem[] = d === 1 ? first : [];
    /** The temple they are at, or null at the villa. */
    let here: TripItem | null = null;
    const homeLeg = () => here?.mins ?? undefined;
    let ate = false;
    let paused = !breaks;
    if (d > 1) {
      t = 390 + late;
      day.push({ m: t, txt: T.start, kind: "stay" });
    } else if (t >= 1200) {
      day.push({ m: t, txt: T.closed, kind: "food" });
      if (last) day.push({ m: t + 60, txt: A ? put(cab ? T.dropCab : T.drop, { p: pointName }) : atVilla ? T.end : T.bye, kind: atVilla ? "stay" : "travel" });
      days.push(day);
      continue;
    } else if (t < 720) t += late;

    for (let guard = 0; queue.length && t < 1230 && guard < 60; guard++) {
      if (!paused && t >= 600 && t < 700) {
        day.push({ m: t, txt: T.coffee, kind: "break" });
        t += 25;
        paused = true;
        continue;
      }
      const leg = (k: TripItem) => (here ? between(here, k) : k.mins!);
      const reach = (k: TripItem) => t + leg(k);
      // The nearest temple that is open when they get there, or the next in the order asked for.
      const k = queue.filter((x) => openAt(x, reach(x))).sort((x, y) => place(x) - place(y) || leg(x) - leg(y))[0];
      if (k) {
        day.push({ m: reach(k), txt: k.title, sub: k.details || undefined, kind: "temple", id: k.id, slug: k.slug, mins: leg(k) });
        t = reach(k) + stay(k);
        queue = queue.filter((x) => x !== k);
        here = k;
        continue;
      }
      // Nothing is open right now: wait at the villa for the next opening today, if there is one.
      const next = queue.map((x) => ({ x, at: nextOpen(x, reach(x)) })).filter((n): n is { x: TripItem; at: number } => n.at !== null).sort((p, q) => p.at - q.at)[0];
      if (!next) break;
      const leave = next.at - next.x.mins!;
      if (!ate && t >= 660 && t < 900 && leave >= 870) {
        const at = Math.max(t, 750);
        day.push(lunchItem(at), { m: Math.min(at + 45 + (homeLeg() ?? 15), leave), txt: breaks ? T.restTea : T.rest, kind: "stay", mins: homeLeg() });
        ate = true;
      }
      here = null;
      t = Math.max(t, leave);
    }

    const visited = day.some((x) => x.kind === "temple");
    if (d > 1 && !visited) {
      day.push({ m: 480, txt: T.free, sub: places.length ? places.slice(0, 3).map((p) => p.title).join(", ") : T.freeSub, kind: "break" });
      t = Math.max(t, 540);
    }
    if (last && count > 1) {
      const back = homeLeg() ?? 15;
      if (atVilla) {
        // They are staying already, so there is no check-out to plan around.
      } else if (t + back <= out) {
        day.push({ m: t + back, txt: put(T.back, { t: clock(out, locale) }), kind: "stay", mins: homeLeg() });
        t += back + 30;
        here = null;
      } else day.unshift({ m: 390 + late, txt: T.out, kind: "stay" });
    }
    if (!ate && t >= 690 && t < 900 && (d > 1 || visited)) {
      const at = Math.max(t + 15, 750);
      day.push(lunchItem(at));
      t = at + 45;
    }
    const end = t + (homeLeg() ?? 15);
    if (last && atVilla) day.push({ m: end, txt: T.end, kind: "stay", mins: homeLeg() });
    else if (last) day.push({ m: A ? t + 15 + A.mins : t + 15, txt: A ? put(cab ? T.dropCab : T.drop, { p: pointName }) : T.bye, kind: "travel", mins: A?.mins });
    else day.push({ m: end, txt: end < 1020 ? T.easy : T.night, kind: "stay", mins: homeLeg() });
    days.push(day.map((x, i) => [x, i] as const).sort((x, y) => x[0].m - y[0].m || x[1] - y[1]).map(([x]) => x));
  }

  return {
    days, count, people, vehicle, elders, breaks, point, cab, from, start, arrival, checkIn: arrival, checkOut: addDays(arrival, Math.max(count - 1, 1)),
    left: queue.map((k) => k.title), skipped, got,
    extra: shown.filter((q) => !q.system).map((q) => [say(q.label, locale), val(q.key) === true ? T.yes : say(str(q.key), locale)] as [string, string]).filter(([, v]) => v && v !== "false"),
    answers: a,
  };
}

/** The plan as plain text, for WhatsApp. */
export function planText(p: TripPlan, title: string, dayName: (i: number) => string, locale: TripLocale = "en"): string {
  return [title, ...p.days.map((day, i) => [`*${dayName(i)}*`, ...day.map((x) => `${clock(x.m, locale)}  ${x.txt}`)].join("\n"))].join("\n\n");
}
