"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { apiCall } from "./ApiForm";

export function LoginForm({ mode, next, devAccounts }: { mode: "dev" | "supabase" | "unconfigured"; next: string; devAccounts: { email: string; label: string }[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  async function login(e?: React.FormEvent, asEmail?: string) {
    e?.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await apiCall<{ mfa: boolean }>("/api/v1/admin/auth/login", "POST", { email: asEmail ?? email, password: password || undefined });
      router.push(r.mfa ? "/admin/mfa" : next);
      router.refresh();
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
      setBusy(false);
    }
  }

  if (mode === "unconfigured") return <p className="text-sm text-stone">Staff sign-in is not configured. Set the Supabase environment variables (see DEPLOYMENT_GUIDE.md).</p>;
  if (mode === "dev")
    return (
      <div className="space-y-3">
        <p className="rounded-md bg-gold/15 px-3 py-2 text-xs text-[#6b5228]">Development only — sign in as a demo staff account. This picker does not exist in staging or production.</p>
        {devAccounts.map((a) => (
          <button key={a.email} type="button" disabled={busy} onClick={() => login(undefined, a.email)} className="adm-btn adm-btn-secondary w-full justify-between">
            <span>{a.label}</span>
            <span className="text-xs text-stone">{a.email}</span>
          </button>
        ))}
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      </div>
    );
  return (
    <form onSubmit={login} className="space-y-4">
      <label className="block">
        <span className="adm-label">Email</span>
        <input className="adm-input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block">
        <span className="adm-label">Password</span>
        <input className="adm-input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <button type="submit" disabled={busy} className="adm-btn adm-btn-primary w-full">
        {busy && <Loader2 size={14} className="animate-spin" />} Sign in
      </button>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <button
        type="button"
        className="text-xs text-stone underline"
        onClick={async () => {
          if (!email) return setErr("Enter your email first, then choose “Forgot password”.");
          await apiCall("/api/v1/admin/auth/reset", "POST", { email }).catch(() => undefined);
          setResetSent(true);
        }}
      >
        Forgot password?
      </button>
      {resetSent && <p role="status" className="text-xs text-emerald">If that address has an account, a reset link is on its way.</p>}
    </form>
  );
}

export function NewPasswordForm() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (pw !== pw2) return setErr("The passwords do not match.");
        setBusy(true);
        try {
          await apiCall("/api/v1/admin/auth/password", "POST", { password: pw });
          router.push("/admin");
        } catch (x) {
          setErr(x instanceof Error ? x.message : String(x));
          setBusy(false);
        }
      }}
    >
      <label className="block">
        <span className="adm-label">New password (12+ characters)</span>
        <input className="adm-input" type="password" autoComplete="new-password" minLength={12} required value={pw} onChange={(e) => setPw(e.target.value)} />
      </label>
      <label className="block">
        <span className="adm-label">Repeat password</span>
        <input className="adm-input" type="password" autoComplete="new-password" minLength={12} required value={pw2} onChange={(e) => setPw2(e.target.value)} />
      </label>
      <button className="adm-btn adm-btn-primary w-full" disabled={busy}>Set password</button>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
    </form>
  );
}

export function MfaForm() {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      try {
        const s = await apiCall<{ factorId: string | null }>("/api/v1/admin/auth/mfa", "POST", { step: "status" });
        if (s.factorId) setFactorId(s.factorId);
        else {
          const en = await apiCall<{ factorId: string; qr: string; secret: string }>("/api/v1/admin/auth/mfa", "POST", { step: "enroll" });
          setFactorId(en.factorId);
          setQr(en.qr);
          setSecret(en.secret);
        }
      } catch (x) {
        setErr(x instanceof Error ? x.message : String(x));
      } finally {
        setLoading(false);
      }
    })();
  }, []);
  if (loading) return <Loader2 className="animate-spin text-stone" />;
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await apiCall("/api/v1/admin/auth/mfa", "POST", { step: "verify", factorId, code });
          router.push("/admin");
          router.refresh();
        } catch (x) {
          setErr(x instanceof Error ? x.message : String(x));
        }
      }}
    >
      {qr && (
        <div className="space-y-2 text-sm">
          <p>Scan this code with an authenticator app (Google Authenticator, 1Password, Authy), then enter the 6-digit code.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Authenticator QR code" className="h-44 w-44 border border-mist bg-white p-2" />
          {secret && <p className="font-mono text-xs break-all text-stone">Manual key: {secret}</p>}
        </div>
      )}
      <label className="block">
        <span className="adm-label">Authentication code</span>
        <input className="adm-input tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
      </label>
      <button className="adm-btn adm-btn-primary w-full" disabled={!factorId}>Verify</button>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
    </form>
  );
}
