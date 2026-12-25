import { createHmac } from "node:crypto";

/** Lets the proxy call the site's own counter without exposing it: a signature only this server can make. */
export const internalKey = (): string => createHmac("sha256", process.env.SESSION_SECRET || "dev-only-insecure-session-secret-change-me-0000").update("av-internal").digest("hex");
