import { TIER_SCRIPT } from "./tier";

/**
 * Sets html[data-motion] before the first paint, so the background starts
 * at the right motion level (and Save-Data or reduced-motion visitors never
 * download or run more than they need).
 */
export function MotionTierScript() {
  return <script dangerouslySetInnerHTML={{ __html: TIER_SCRIPT }} />;
}
