import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PREFIXES = ["/setup", "/login"];

function isPublic(pathname: string): boolean {
  return PUBLIC_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/v1") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const apiBase =
    process.env.API_INTERNAL_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "http://localhost:3001";

  let setupCompleted = true;
  try {
    const statusRes = await fetch(`${apiBase}/v1/admin/setup/status`, {
      cache: "no-store",
    });
    if (statusRes.ok) {
      const status = (await statusRes.json()) as { completed: boolean };
      setupCompleted = Boolean(status.completed);
    }
  } catch {
    // If API is down, let the page render and show errors.
  }

  if (!setupCompleted && pathname !== "/setup") {
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  if (setupCompleted && pathname === "/setup") {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (setupCompleted && !isPublic(pathname)) {
    const session = request.cookies.get("audit_session")?.value;
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  if (setupCompleted && pathname === "/login") {
    const session = request.cookies.get("audit_session")?.value;
    if (session) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
