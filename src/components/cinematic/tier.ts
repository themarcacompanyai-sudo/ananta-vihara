import type { MotionTier } from "./store";

/**
 * Runs inline before first paint (see MotionTierScript), so CSS can pick the
 * right motion level without a flash. Keep in step with detectTier().
 */
export const TIER_SCRIPT = `(function(){try{var d=document.documentElement,m=function(q){return window.matchMedia(q).matches},c=navigator.connection||{},mem=navigator.deviceMemory,cpu=navigator.hardwareConcurrency;var t=m("(prefers-reduced-motion: reduce)")?"calm":(c.saveData||/2g/.test(c.effectiveType||"")||(mem&&mem<=2)||(cpu&&cpu<=2))?"frugal":(m("(pointer: fine)")&&m("(min-width: 1024px)"))?"full":"lite";d.dataset.motion=t;if(t==="full"||t==="lite"){d.classList.add("rv");setTimeout(function(){if(!window.__avMotion)d.classList.remove("rv")},4000)}localStorage.removeItem("av-motion")}catch(e){}})();`;

/** Same rules as TIER_SCRIPT, for changes after load (e.g. the OS motion setting is toggled). */
export function detectTier(): MotionTier {
  const m = (q: string) => window.matchMedia(q).matches;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
  const c = nav.connection ?? {};
  if (m("(prefers-reduced-motion: reduce)")) return "calm";
  if (c.saveData || /2g/.test(c.effectiveType ?? "") || (nav.deviceMemory && nav.deviceMemory <= 2) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2)) return "frugal";
  if (m("(pointer: fine)") && m("(min-width: 1024px)")) return "full";
  return "lite";
}
