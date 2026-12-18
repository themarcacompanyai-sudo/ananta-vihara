import { NextResponse, type NextRequest } from "next/server";
import { authMode, ensureProfile, supabaseServer } from "@/server/auth/session";
import { env } from "@/server/env";
import { safeNext } from "../safe-next";

/** Completes a Supabase magic-link / recovery sign-in (PKCE code exchange). */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const base = env().APP_URL;
  if (authMode() !== "supabase" || !code) return NextResponse.redirect(new URL("/account?error=link", base));
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user?.email) return NextResponse.redirect(new URL("/account?error=link", base));
  await ensureProfile({ id: data.user.id, email: data.user.email });
  return NextResponse.redirect(new URL(next, base));
}
