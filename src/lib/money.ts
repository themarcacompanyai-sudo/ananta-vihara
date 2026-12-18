/** All money is integer paise (₹1 = 100 paise). */
export type Paise = number;

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const inrTa = new Intl.NumberFormat("ta-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function formatINR(paise: Paise, locale: "en" | "ta" = "en"): string {
  return (locale === "ta" ? inrTa : inr).format(paise / 100);
}

export function rupeesToPaise(rupees: number): Paise {
  return Math.round(rupees * 100);
}

/** Percentage of an amount, rounded half-up to the nearest paisa. */
export function percentOf(amount: Paise, percent: number): Paise {
  return Math.round((amount * percent) / 100);
}

/** Round up to the next whole rupee (used for amounts collected online). */
export function ceilToRupee(paise: Paise): Paise {
  return Math.ceil(paise / 100) * 100;
}
