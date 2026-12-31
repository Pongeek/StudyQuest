// Stand-in for @clerk/nextjs/server in end-to-end tests only (see next.config.ts).
// The signed-in user is whatever the e2e-user cookie says.
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "e2e-user";

export async function auth() {
  return { userId: (await cookies()).get(COOKIE)?.value ?? null };
}

export async function currentUser() {
  const { userId } = await auth();
  return userId
    ? { id: userId, firstName: userId, lastName: null, fullName: userId, username: userId, imageUrl: "", emailAddresses: [] }
    : null;
}

export function createRouteMatcher(patterns: string[]) {
  const matchers = patterns.map((p) => new RegExp(`^${p}$`));
  return (request: NextRequest) => matchers.some((m) => m.test(request.nextUrl.pathname));
}

type Handler = (auth: { protect: () => Promise<void> }, request: NextRequest) => Promise<unknown>;

export function clerkMiddleware(handler: Handler) {
  return async (request: NextRequest) => {
    let blocked = false;
    await handler(
      { protect: async () => { blocked = !request.cookies.get(COOKIE)?.value; } },
      request,
    );
    return blocked ? new NextResponse("Not found", { status: 404 }) : NextResponse.next();
  };
}
