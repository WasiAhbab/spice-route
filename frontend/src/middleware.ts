import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse, type NextRequest } from "next/server";

const networkHeader = "x-spice-client-network";

export function middleware(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.delete(networkHeader);

  const secret = process.env.RATE_LIMIT_PROXY_SECRET;
  // Vercel supplies this header at ingress. Other hosts use the backend's direct network limit.
  const ip = process.env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for")?.trim() : undefined;
  if (request.method === "POST" && secret && secret.length >= 32 && ip && isIP(ip)) {
    const timestamp = Math.floor(Date.now() / 1000);
    const network = createHmac("sha256", secret).update(`spice-route:network:${ip}`).digest("hex");
    const payload = `v1.${timestamp}.${network}`;
    const backendPath = request.nextUrl.pathname.replace("/api/spice/", "/api/");
    const signature = createHmac("sha256", secret)
      .update(`${payload}\n${request.method}\n${backendPath}`)
      .digest("hex");
    headers.set(networkHeader, `${payload}.${signature}`);
  }

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/api/spice/auth/:path*", "/api/spice/public/:path*"],
  runtime: "nodejs",
};
