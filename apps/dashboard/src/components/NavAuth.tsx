"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { logout } from "@/lib/api";

export function NavAuth() {
  const router = useRouter();
  const pathname = usePathname();

  if (pathname === "/setup" || pathname === "/login") {
    return null;
  }

  return (
    <>
      <Link href="/">Investigate</Link>
      <Link href="/integrity">Integrity</Link>
      <Link href="/settings">Settings</Link>
      <button
        type="button"
        className="linkish"
        onClick={async () => {
          try {
            await logout();
          } catch {
            // ignore
          }
          router.push("/login");
          router.refresh();
        }}
      >
        Sign out
      </button>
    </>
  );
}
