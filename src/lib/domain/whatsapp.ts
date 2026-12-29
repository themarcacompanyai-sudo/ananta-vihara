/** Rules for WhatsApp Business messages, shared by the server and the console. */

export const WA_KINDS = {
  confirmation: { label: "Booking confirmation", when: "When a booking is confirmed" },
  advance_link: { label: "Advance payment link", when: "When you send a booking link" },
  welcome: { label: "Welcome message", when: "At check-in" },
  wifi: { label: "Wi-Fi details", when: "At check-in" },
  balance: { label: "Balance payment link", when: "At check-in, if money is due" },
  reminder: { label: "Balance reminder", when: "Before check-out, until paid" },
  thanks: { label: "Payment thank-you", when: "When the stay is fully paid" },
  checkout: { label: "Review request", when: "After check-out" },
  staff_booking: { label: "Alert to your team", when: "When a guest sends a booking request" },
} as const;
export type WaKind = keyof typeof WA_KINDS;

/** Wording that isn't edited on the Automations page. */
export const CONFIRMATION_TEXT =
  "Vanakkam {name}! Your stay at Ananta Vihara is confirmed.\nBooking: {reference}\nRoom: {room}\nCheck-in: {check_in}\nCheck-out: {check_out}\nPaid so far: {amount}\nBalance: {balance}\nSee your booking here: {link}\nWe look forward to welcoming you.";
// Meta refuses templates that ask for ID papers, so this only names the page; the page itself asks for the ID.
export const ADVANCE_TEXT =
  "Vanakkam {name}! Your {room} at Ananta Vihara is held for {stay}. Please open this link to pay the {amount} advance and complete your booking: {link}";
export const STAFF_BOOKING_TEXT =
  "New booking request {reference} from the website.\nGuest: {name}\nPhone: {phone}\nRoom: {room}\nCheck-in: {check_in}\nCheck-out: {check_out}\nGuests: {guests}\nOpen Bookings in the admin to confirm or cancel it.";

/** Examples Meta's reviewers see, and what a test message shows. */
export const WA_EXAMPLES: Record<string, string> = {
  name: "Kumar", room: "The Villa", balance: "₹2,500", amount: "₹1,000", link: "https://www.anantavihara.com/pay/AV-EXAMPLE", phone: "+91 86086 15550",
  ssid: "AnantaVihara", pass: "example-pass", review_link: "https://g.page/r/example", stay: "10-01-2027 to 12-01-2027", reference: "AV-EXAMPLE",
  check_in: "10 Jan 2027", check_out: "12 Jan 2027", guests: "2 adults",
};

const CLOSING = "Ananta Vihara, Thirukolur";

/** Our wording in the form Meta accepts, or why it can't be. */
export function metaBody(text: string): { body: string; error: string | null } {
  let t = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  // Meta refuses a message that starts or ends with a changing word.
  if (/^\{\w+\}/.test(t)) t = `Vanakkam! ${t}`;
  if (/\{\w+\}[^\p{L}\p{N}]*$/u.test(t)) t = `${t}\n${CLOSING}`;
  const body = t.replace(/\{(\w+)\}/g, "{{$1}}");
  const unknown = [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).find((k) => !(k in WA_EXAMPLES));
  const error = !t ? "The message is empty."
    : unknown ? `{${unknown}} isn't a word the site can fill in.`
    : /\}\s*\{/.test(t) ? "Put a word between two {…} parts that follow each other."
    : body.length > 1024 ? "The message is longer than the 1,024 characters Meta allows."
    : null;
  return { body, error };
}

/** The words a template uses, each once, in order. */
export const bodyWords = (body: string): string[] => [...new Set([...body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))];

/** Meta refuses line breaks, tabs and long gaps inside a filled-in word, and empty ones. */
export const cleanWord = (v: string | undefined): string => (v ?? "").replace(/\s+/g, " ").trim().slice(0, 600) || "-";

export const fillBody = (body: string, vars: Record<string, string>): string => body.replace(/\{\{(\w+)\}\}/g, (_, k: string) => cleanWord(vars[k]));

/** A phone number as WhatsApp wants it: country code first, digits only. Ten digits are Indian. */
export function waNumber(phone: string | null | undefined): string | null {
  let d = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

/** WhatsApp allows ordinary replies only within a day of the guest's last message. */
export const REPLY_HOURS = 24;
export const canReply = (lastInbound: string | Date | null, now = Date.now()): boolean =>
  lastInbound !== null && now - new Date(lastInbound).getTime() < REPLY_HOURS * 3_600_000;

const REASONS: Record<number, string> = {
  0: "The access token is not valid any more. Make a new one in Meta and put it in Vercel as WHATSAPP_ACCESS_TOKEN.",
  190: "The access token has expired or is not valid. Make a permanent one in Meta and put it in Vercel as WHATSAPP_ACCESS_TOKEN.",
  10: "The access token isn't allowed to do this. Give the system user full control of the WhatsApp account, then make a new token.",
  200: "The access token isn't allowed to do this. Give the system user full control of the WhatsApp account, then make a new token.",
  100: "Meta didn't accept one of the details. Check that the Phone number ID and the account ID were copied into the right places.",
  130429: "Too many messages were sent at once. Try again in a minute.",
  131026: "This number can't receive the message. It may not be on WhatsApp.",
  131030: "Meta's test number can only write to numbers you added under “To” on the Try it out (API Setup) page. Add this number there first.",
  131037: "Meta hasn't approved the display name of your number yet.",
  131042: "Meta needs a working payment method on the WhatsApp account.",
  131047: "More than 24 hours have passed since the guest last wrote, so only an approved message can be sent.",
  131049: "Meta held this message back to protect the guest from too many messages.",
  132000: "The message doesn't match the approved wording. Press Refresh on the WhatsApp page.",
  132001: "Meta has no approved message with this name yet.",
  132015: "Meta has paused this message because guests marked it as unwanted.",
  132016: "Meta has switched this message off.",
  133005: "That PIN doesn't match the one set for this number.",
  133010: "This phone number isn't registered yet. Use “Register number” on the WhatsApp page.",
  133016: "Too many tries at registering. Wait 72 hours, then try again.",
};

/** What a Meta error means and what to do, in plain words. */
export function waReason(code: number | undefined, message: string): string {
  const known = code === undefined ? undefined : REASONS[code];
  const said = message.replace(/^\(#\d+\)\s*/, "").slice(0, 300);
  if (!known) return said || "Meta gave no reason.";
  return code === 100 && said ? `${known} Meta said: ${said}` : known;
}
