"use client";
// Signed-in account (email + Google photo) for the header menus, read from Auth.js's /api/auth/session.
// Read on the client so the server-rendered header stays static.
import { useEffect, useState } from "react";

export type Account = { email: string | null; image: string | null };

export function useAccount(): Account {
  const [account, setAccount] = useState<Account>({ email: null, image: null });
  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((s: { user?: { email?: string; image?: string } } | null) => setAccount({ email: s?.user?.email ?? null, image: s?.user?.image ?? null }))
      .catch(() => {});
  }, []);
  return account;
}

/** Google profile photo in a circle that fills its parent; first letter of the email if there is no photo. */
export function Avatar({ account }: { account: Account }) {
  const [broken, setBroken] = useState(false);
  if (account.image && !broken) {
    // eslint-disable-next-line @next/next/no-img-element -- small remote avatar; next/image would need remotePatterns config
    return <img src={account.image} alt="" referrerPolicy="no-referrer" className="size-full rounded-full object-cover" onError={() => setBroken(true)} />;
  }
  const initial = account.email?.trim()[0]?.toUpperCase();
  if (initial) return <span className="text-sm font-semibold">{initial}</span>;
  // still loading, or no session info: a person icon instead of an empty circle
  return (
    <svg viewBox="0 0 24 24" className="size-5 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" />
    </svg>
  );
}
