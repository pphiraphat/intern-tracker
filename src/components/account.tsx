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

/**
 * Google profile photo in a circle that fills its parent. Without a photo (still loading, no picture on the
 * account, or it failed to load): the usual grey "no user" silhouette.
 */
export function Avatar({ account }: { account: Account }) {
  const [broken, setBroken] = useState(false);
  if (account.image && !broken) {
    // eslint-disable-next-line @next/next/no-img-element -- small remote avatar; next/image would need remotePatterns config
    return <img src={account.image} alt="" referrerPolicy="no-referrer" className="size-full rounded-full object-cover" onError={() => setBroken(true)} />;
  }
  return (
    <svg viewBox="0 0 40 40" className="size-full rounded-full" aria-hidden>
      <rect width="40" height="40" fill="#c4c7c5" />
      <circle cx="20" cy="15.5" r="7" fill="#ffffff" />
      {/* shoulders run past the bottom edge so no grey shows under them */}
      <path d="M5 42c1.4-9 7.6-14 15-14s13.6 5 15 14z" fill="#ffffff" />
    </svg>
  );
}
