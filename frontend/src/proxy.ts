import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://nexus-enterprise-intelligence-platform.onrender.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

// Lazy-initialize Upstash Redis to prevent crashes if env vars are missing
let apiLimiter: Ratelimit | null = null;
let authLimiter: Ratelimit | null = null;

function getRateLimiters(): { api: Ratelimit; auth: Ratelimit } | null {
  if (apiLimiter && authLimiter) return { api: apiLimiter, auth: authLimiter };

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (url && token && !url.includes("<your-") && !token.includes("<your-")) {
    try {
      const redis = new Redis({ url, token });
      apiLimiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(30, "1 m"),
        prefix: "nexus_rl_api",
        analytics: true,
      });
      authLimiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(10, "1 m"),
        prefix: "nexus_rl_auth",
        analytics: true,
      });
      return { api: apiLimiter, auth: authLimiter };
    } catch (err) {
      console.warn("[Proxy] Upstash Redis initialization error:", err);
      apiLimiter = null;
      authLimiter = null;
    }
  }
  return null;
}

export async function proxy(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "127.0.0.1";
  const path = request.nextUrl.pathname;
  const userAgent = request.headers.get("user-agent") || "";

  const isApiOrEdge = path.startsWith("/api/") || path.startsWith("/edge-api/");
  const isAuthPath =
    path.startsWith("/api/v1/auth/") || path.startsWith("/edge-api/api/v1/auth/");

  // 1. Block Automated Malicious Scanners on API & Edge Proxy routes
  if (isApiOrEdge) {
    const maliciousScanners = [
      "sqlmap",
      "nikto",
      "masscan",
      "acunetix",
      "havij",
    ];
    if (maliciousScanners.some((bot) => userAgent.toLowerCase().includes(bot))) {
      return new NextResponse(
        JSON.stringify({
          error: "Access Denied",
          message: "Automated scan signature detected.",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      );
    }
  }

  // 2. Rate Limiting via Upstash Redis (stricter limit on auth routes)
  const limiters = getRateLimiters();
  if (limiters && isApiOrEdge) {
    try {
      const limiter = isAuthPath ? limiters.auth : limiters.api;
      const bucket = isAuthPath ? `auth_${ip}` : `rate_${ip}`;
      const { success, limit, remaining, reset } = await limiter.limit(bucket);
      if (!success) {
        return new NextResponse(
          JSON.stringify({
            error: "Too Many Requests",
            message: "Rate limit exceeded. Please wait a minute before retrying.",
          }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "X-RateLimit-Limit": limit.toString(),
              "X-RateLimit-Remaining": remaining.toString(),
              "X-RateLimit-Reset": reset.toString(),
            },
          },
        );
      }
    } catch (rateLimitErr) {
      console.warn("[Proxy] Rate limiting check failed:", rateLimitErr);
    }
  }

  // 3. Inject Strict OWASP Security Headers + CSP
  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
