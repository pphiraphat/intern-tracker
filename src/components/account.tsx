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
  return <span className="text-sm font-semibold">{account.email?.trim()[0]?.toUpperCase() ?? ""}</span>;
}
