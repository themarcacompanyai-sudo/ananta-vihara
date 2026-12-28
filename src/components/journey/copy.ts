import type { CostKey } from "@/lib/domain/journey";
import type { TripLocale } from "@/lib/domain/trip";

export const put = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

const EN = {
  /* Map */
  mapLabel: "Animated map of your journey", loading: "Preparing your map…", trouble: "Some map pictures could not load. Your route is still shown.",
  noMap: "This browser can't show the animated map. Your full plan is in the Itinerary tab.",
  plan: "Plan", hidePlan: "Hide the plan", days: "Go to a day", day: "Day {n}", style: "Map style", threeD: "3D view", route: "Show the route", full: "Full screen", exitFull: "Leave full screen",
  play: "Play the journey", pause: "Pause", replay: "Play from the start", timeline: "Move through the journey", speed: "Speed", whole: "The whole journey",
  closeCard: "Close", open: "Open:", unverified: "Not yet confirmed with the temple", directions: "Directions", more: "About this temple", restNear: "Rest stop near {p}", restKey: "Suggested rest stop on a long drive",
  gestureKeys: "Hold Ctrl and scroll to zoom the map", gestureMac: "Hold ⌘ and scroll to zoom the map", gestureTouch: "Use two fingers to move the map",
  /* Header */
  title: "Your {n}-day journey", aiTitle: "Planned with AI", preview: "Preview my journey", tabMap: "Explore journey", tabPlan: "Itinerary", tabs: "Your journey",
  temples: "{n} temples", temple: "1 temple", road: "{n} km by road", driving: "{t} of driving", people: "{n} people", person: "1 person", about: "About {v}",
  busy: "The AI was busy, so this plan uses our own timings and order. It is complete; press Plan my trip again for the AI's notes.",
  unknown: "We couldn't find “{p}” on our map, so the journey is drawn from Ananta Vihara. Try the nearest town.",
  dropped: "Left out to keep the pace gentle: {p}.", partial: "No road was found for part of this day, so its distance is not complete.",
  /* Day strip */
  timelineTitle: "Day by day", from: "From {p}", leave: "leave by {t}", leaveNight: "leave by {t} the night before", noDrive: "No driving", sleep: "Night at {p}", home: "Journey ends", meals: "Food and rest", noMeals: "No breaks planned", showDay: "Show on the map",
  /* Costs */
  costs: "Estimated cost", costNote: "An estimate, not a price. Temple tickets, offerings, shopping and travel before the journey starts are not included.", total: "Total for {n}", each: "{v} per person",
  over: "About {v} more than your budget of {b}.", under: "Within your budget of {b}, with about {v} to spare.", exact: "This matches your budget of {b}.",
  roomBusy: "This room is booked on these dates. Choose other dates or ask us.", seeRoom: "See the room", noRoom: "No single room type fits your group on these dates, so the stay is not in the total. Please ask us.",
  /* Temples and advice */
  templesTitle: "Your temples", why: "Why for you", tips: "Tips for your journey", aiNote: "Written by AI from our temple notes. Distances, times and costs are not from AI.",
  /* Who it is for */
  yours: "Your details", yoursHint: "Please fill in all three. We use them for this plan and to help with your trip.", privacy: "Privacy policy",
  who: { name: "Your name", phone: "Mobile number", email: "Email" }, bad: { name: "Please enter your name.", phone: "Please enter a valid mobile number, with 10 digits.", email: "Please enter a valid email address." },
  madeFor: "Prepared for", madeBy: "{name}’s journey", planNo: "Plan number", dates: "Dates", starts: "Starting from", travellers: "Travellers",
  wa: "Get it on WhatsApp", waNote: "WhatsApp opens with your plan written out. Press send, and it stays in your chat with Ananta Vihara.", waHello: "Namaste Ananta Vihara! This is my journey plan.", waName: "Name", waFull: "Full plan and map", waShare: "Share on WhatsApp", noTemples: "No temples",
  /* Actions */
  pdf: "Download PDF", share: "Share", copied: "Link copied", save: "Save to my account", saved: "Saved in your account", signIn: "Sign in to keep this journey", failed: "That didn't work. Please try again.",
  /* Form */
  more_: "More choices", pick: "Temples you want to visit", pickHint: "Leave empty and we choose for you.", likes: "What you enjoy", budget: "Budget for the whole group (₹)", budgetPh: "Optional", ai: "Let AI arrange the order and write notes",
  steps: ["Checking temple timings…", "Asking the AI for the best order…", "Measuring the roads…", "Adding up the costs…"],
  stay: "Stay", back: "Plan another journey", shared: "Shared journey", planned: "Planned for {d}",
  credits: "Photo credits", mapCredits: "Roads: OpenStreetMap contributors, measured with OSRM. Town positions: GeoNames (CC BY 4.0).",
};
type Copy = { [K in keyof typeof EN]: (typeof EN)[K] extends string ? string : (typeof EN)[K] extends string[] ? string[] : { [P in keyof (typeof EN)[K]]: string } };

const TA: Copy = {
  mapLabel: "உங்கள் பயணத்தின் அசையும் வரைபடம்", loading: "வரைபடம் தயாராகிறது…", trouble: "சில வரைபடப் படங்கள் வரவில்லை. உங்கள் பாதை காட்டப்படுகிறது.",
  noMap: "இந்த உலாவியில் அசையும் வரைபடத்தைக் காட்ட முடியவில்லை. முழுத் திட்டம் ‘பயணத் திட்டம்’ பகுதியில் உள்ளது.",
  plan: "திட்டம்", hidePlan: "திட்டத்தை மறை", days: "நாளைத் தேர்ந்தெடு", day: "நாள் {n}", style: "வரைபட வடிவம்", threeD: "3D காட்சி", route: "பாதையைக் காட்டு", full: "முழுத் திரை", exitFull: "முழுத் திரையை மூடு",
  play: "பயணத்தை இயக்கு", pause: "நிறுத்து", replay: "தொடக்கத்திலிருந்து இயக்கு", timeline: "பயணத்தில் நகர்", speed: "வேகம்", whole: "முழுப் பயணம்",
  closeCard: "மூடு", open: "திறப்பு:", unverified: "கோயிலில் இன்னும் உறுதி செய்யப்படவில்லை", directions: "வழி", more: "கோயில் பற்றி", restNear: "{p} அருகே ஓய்வு", restKey: "நீண்ட பயணத்தில் ஓய்வு எடுக்க ஏற்ற இடம்",
  gestureKeys: "வரைபடத்தைப் பெரிதாக்க Ctrl அழுத்தி உருட்டவும்", gestureMac: "வரைபடத்தைப் பெரிதாக்க ⌘ அழுத்தி உருட்டவும்", gestureTouch: "வரைபடத்தை நகர்த்த இரு விரல்களைப் பயன்படுத்தவும்",
  title: "உங்கள் {n} நாள் பயணம்", aiTitle: "AI உதவியுடன் திட்டமிடப்பட்டது", preview: "என் பயணத்தைக் காட்டு", tabMap: "பயணத்தைப் பார்", tabPlan: "பயணத் திட்டம்", tabs: "உங்கள் பயணம்",
  temples: "{n} கோயில்கள்", temple: "1 கோயில்", road: "சாலை வழி {n} கி.மீ", driving: "{t} பயணம்", people: "{n} பேர்", person: "1 நபர்", about: "சுமார் {v}",
  busy: "AI இப்போது கிடைக்கவில்லை; எனவே இது எங்கள் நேரங்கள், வரிசைப்படி அமைந்த முழுத் திட்டம். AI குறிப்புகளுக்கு மீண்டும் திட்டமிடவும்.",
  unknown: "“{p}” எங்கள் வரைபடத்தில் இல்லை; எனவே பயணம் அனந்த விஹாராவிலிருந்து காட்டப்படுகிறது. அருகிலுள்ள ஊரை முயற்சிக்கவும்.",
  dropped: "நிதானமான பயணத்திற்காக விடப்பட்டவை: {p}.", partial: "இந்த நாளின் ஒரு பகுதிக்குச் சாலை கிடைக்கவில்லை; எனவே தூரம் முழுமையானது அல்ல.",
  timelineTitle: "நாள் வாரியாக", from: "{p} இலிருந்து", leave: "{t}-க்குள் புறப்படவும்", leaveNight: "முந்தைய நாள் {t}-க்குள் புறப்படவும்", noDrive: "பயணம் இல்லை", sleep: "இரவு தங்கல்: {p}", home: "பயணம் நிறைவு", meals: "உணவு, ஓய்வு", noMeals: "இடைவேளை இல்லை", showDay: "வரைபடத்தில் காட்டு",
  costs: "தோராயச் செலவு", costNote: "இது மதிப்பீடு மட்டுமே; விலை அல்ல. கோயில் சீட்டு, காணிக்கை, கடைச் செலவு, பயணம் தொடங்கும் முன் ஆகும் செலவு சேர்க்கப்படவில்லை.", total: "மொத்தம் ({n})", each: "ஒருவருக்கு {v}",
  over: "உங்கள் {b} பட்ஜெட்டை விடச் சுமார் {v} கூடுதல்.", under: "உங்கள் {b} பட்ஜெட்டுக்குள்; சுமார் {v} மீதம்.", exact: "உங்கள் {b} பட்ஜெட்டுக்குப் பொருந்துகிறது.",
  roomBusy: "இந்தத் தேதிகளில் இந்த அறை முன்பதிவாகியுள்ளது. வேறு தேதிகளைத் தேர்ந்தெடுக்கவும் அல்லது எங்களைக் கேட்கவும்.", seeRoom: "அறையைப் பார்", noRoom: "இந்தத் தேதிகளில் உங்கள் குழுவுக்குப் பொருந்தும் அறை இல்லை; எனவே தங்கும் செலவு மொத்தத்தில் இல்லை. எங்களைக் கேட்கவும்.",
  templesTitle: "உங்கள் கோயில்கள்", why: "உங்களுக்கு ஏன்", tips: "பயணக் குறிப்புகள்", aiNote: "எங்கள் கோயில் குறிப்புகளிலிருந்து AI எழுதியது. தூரம், நேரம், செலவு AI தந்தவை அல்ல.",
  yours: "உங்கள் விவரங்கள்", yoursHint: "மூன்றையும் நிரப்பவும். இந்தத் திட்டத்திற்கும் உங்கள் பயணத்தில் உதவுவதற்கும் பயன்படுத்துகிறோம்.", privacy: "தனியுரிமைக் கொள்கை",
  who: { name: "உங்கள் பெயர்", phone: "கைபேசி எண்", email: "மின்னஞ்சல்" }, bad: { name: "உங்கள் பெயரை உள்ளிடவும்.", phone: "சரியான 10 இலக்கக் கைபேசி எண்ணை உள்ளிடவும்.", email: "சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்." },
  madeFor: "பயணி", madeBy: "{name} அவர்களின் பயணம்", planNo: "திட்ட எண்", dates: "தேதிகள்", starts: "தொடக்கம்", travellers: "பயணிகள்",
  wa: "WhatsApp-இல் பெறுக", waNote: "உங்கள் திட்டம் எழுதப்பட்ட நிலையில் WhatsApp திறக்கும். அனுப்பினால், அனந்த விஹாரா உரையாடலில் அது இருக்கும்.", waHello: "வணக்கம் அனந்த விஹாரா! இது என் பயணத் திட்டம்.", waName: "பெயர்", waFull: "முழுத் திட்டமும் வரைபடமும்", waShare: "WhatsApp-இல் பகிர்", noTemples: "கோயில்கள் இல்லை",
  pdf: "PDF பதிவிறக்கு", share: "பகிர்", copied: "இணைப்பு நகலெடுக்கப்பட்டது", save: "என் கணக்கில் சேமி", saved: "உங்கள் கணக்கில் சேமிக்கப்பட்டது", signIn: "இந்தப் பயணத்தைச் சேமிக்க உள்நுழையவும்", failed: "முடியவில்லை. மீண்டும் முயற்சிக்கவும்.",
  more_: "மேலும் விருப்பங்கள்", pick: "நீங்கள் காண விரும்பும் கோயில்கள்", pickHint: "காலியாக விட்டால் நாங்கள் தேர்ந்தெடுப்போம்.", likes: "உங்களுக்குப் பிடித்தவை", budget: "முழுக் குழுவின் பட்ஜெட் (₹)", budgetPh: "விருப்பம்", ai: "AI வரிசைப்படுத்தி குறிப்புகள் எழுதட்டும்",
  steps: ["கோயில் நேரங்களைப் பார்க்கிறது…", "சிறந்த வரிசையை AI-இடம் கேட்கிறது…", "சாலைகளை அளக்கிறது…", "செலவைக் கணக்கிடுகிறது…"],
  stay: "தங்குமிடம்", back: "வேறு பயணத்தைத் திட்டமிடு", shared: "பகிரப்பட்ட பயணம்", planned: "பயண நாள்: {d}",
  credits: "புகைப்பட உரிமைகள்", mapCredits: "சாலைகள்: OpenStreetMap பங்களிப்பாளர்கள்; OSRM கொண்டு அளக்கப்பட்டது. ஊர்களின் இடங்கள்: GeoNames (CC BY 4.0).",
};

export const JCOPY: Record<TripLocale, Copy> = { en: EN, ta: TA };

export const COST_NAMES: Record<CostKey, Record<TripLocale, string>> = {
  room: { en: "Stay", ta: "தங்குமிடம்" },
  cab: { en: "Cab", ta: "வாடகைக் கார்" },
  fuel: { en: "Fuel", ta: "எரிபொருள்" },
  food: { en: "Food", ta: "உணவு" },
};

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
export const rupees = (n: number) => `₹${whole.format(n)}`;
export const kmText = (d: { km: number; partial?: boolean }, locale: TripLocale) => `${whole.format(d.km)}${d.partial ? "+" : ""} ${locale === "ta" ? "கி.மீ" : "km"}`;
