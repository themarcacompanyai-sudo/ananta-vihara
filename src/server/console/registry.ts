import "server-only";
import type { ConsoleAction } from "./action";
import { adActions } from "./ads";
import { bookingActions } from "./bookings";
import { leadActions } from "./leads";
import { settingsActions } from "./settings";
import { operationActions } from "./operations";
import { plannerActions } from "./planner";
import { seoActions } from "./seo";
import { homeAdActions } from "./home-ads";
import { pictureActions } from "./pictures";
import { websiteActions } from "./website";
import { socialActions } from "./social";
import { staffActions } from "./staff";
import { whatsappActions } from "./whatsapp";

/** Every console action by name. The API route checks the permission and input before running one. */
export const CONSOLE_ACTIONS: Readonly<Record<string, ConsoleAction>> = {
  ...staffActions,
  ...adActions,
  ...bookingActions,
  ...operationActions,
  ...settingsActions,
  ...leadActions,
  ...plannerActions,
  ...seoActions,
  ...socialActions,
  ...websiteActions,
  ...pictureActions,
  ...homeAdActions,
  ...whatsappActions,
};
