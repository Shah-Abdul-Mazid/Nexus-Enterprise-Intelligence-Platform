import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const SESSION_COOKIE_NAME = "nexus_session";

function isAllowedProxyPath(joinedPath: string): boolean {
  if (!joinedPath || joinedPath.includes("\\")) return false;
  const segments = joinedPath.split("/");
  if (segments.some((seg) => !seg || seg === "." || seg === "..")) {
    return false;
  }
  return joinedPath === "health" || joinedPath.startsWith("api/v1/");
}

function resolveTargetBase(request: NextRequest, target: string): string {
  if (target === "render") {
    return (
      process.env.NEXT_PUBLIC_RENDER_BACKEND_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "https://nexus-enterprise-intelligence-platform.onrender.com"
    )
      .trim()
      .replace(/\/+$/, "");
  }

  const explicitVercelUrl = process.env.NEXT_PUBLIC_VERCEL_BACKEND_URL?.trim();
  if (explicitVercelUrl) {
    return explicitVercelUrl.replace(/\/+$/, "");
  }

  if (process.env.VERCEL) {
    return request.nextUrl.origin.replace(/\/+$/, "");
  }

  return (process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000")
    .trim()
    .replace(/\/+$/, "");
}

function isSecureCookie(request: NextRequest): boolean {
  return (
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https" ||
    Boolean(process.env.VERCEL)
  );
}

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const joinedPath = (path || []).join("/");

  if (!isAllowedProxyPath(joinedPath)) {
    return NextResponse.json({ detail: "Forbidden proxy path" }, { status: 403 });
  }

  // Handle logout locally by clearing the HttpOnly session cookie
  if (joinedPath === "api/v1/auth/logout" && request.method.toUpperCase() === "POST") {
    const res = NextResponse.json({ status: "logged_out" }, { status: 200 });
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureCookie(request),
      path: "/",
      maxAge: 0,
    });
    return res;
  }

  const target = request.headers.get("x-nexus-target") === "render" ? "render" : "vercel";
  const baseUrl = resolveTargetBase(request, target);
  const targetUrl = `${baseUrl}/${joinedPath}${request.nextUrl.search}`;

  const forwardHeaders = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) {
    forwardHeaders.set("content-type", contentType);
  }
  const accept = request.headers.get("accept");
  if (accept) {
    forwardHeaders.set("accept", accept);
  }

  // Inject Bearer token from HttpOnly cookie (preferred) or explicit Authorization header
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const incomingAuth = request.headers.get("authorization");
  if (sessionCookie) {
    forwardHeaders.set("authorization", `Bearer ${sessionCookie}`);
  } else if (incomingAuth) {
    forwardHeaders.set("authorization", incomingAuth);
  }

  // Inject internal firewall secret server-side so it never needs to be exposed in client JS
  const internalSecret =
    process.env.RENDER_INTERNAL_SECRET ||
    process.env.NEXT_PUBLIC_RENDER_INTERNAL_SECRET ||
    process.env.PUBLIC_RENDER_INTERNAL_SECRET;
  if (internalSecret) {
    forwardHeaders.set("X-Internal-Secret", internalSecret.trim());
  }

  const hasBody = !["GET", "HEAD"].includes(request.method.toUpperCase());
  const body = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers: forwardHeaders,
      body,
      redirect: "manual",
    });

    // On login success, store JWT in an HttpOnly cookie instead of returning it to client JS
    if (
      joinedPath === "api/v1/auth/login" &&
      request.method.toUpperCase() === "POST" &&
      upstream.ok
    ) {
      const data = (await upstream.json()) as {
        access_token?: string;
        role?: string;
        full_name?: string;
      };
      if (!data.access_token) {
        return NextResponse.json(
          { detail: "Authentication response missing token." },
          { status: 502 },
        );
      }

      const maxAgeSeconds = Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || "60") * 60;
      const res = NextResponse.json(
        {
          authenticated: true,
          role: data.role ?? "user",
          full_name: data.full_name ?? "",
        },
        { status: 200 },
      );
      res.cookies.set(SESSION_COOKIE_NAME, data.access_token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureCookie(request),
        path: "/",
        maxAge: Number.isFinite(maxAgeSeconds) && maxAgeSeconds > 0 ? maxAgeSeconds : 3600,
      });
      return res;
    }

    const responseHeaders = new Headers();
    const upstreamType = upstream.headers.get("content-type");
    if (upstreamType) {
      responseHeaders.set("content-type", upstreamType);
    }

    const responseBuffer = await upstream.arrayBuffer();
    const res = new NextResponse(responseBuffer, {
      status: upstream.status,
      headers: responseHeaders,
    });

    // Clear stale HttpOnly cookie if backend rejects credentials on protected endpoints
    if (upstream.status === 401 && joinedPath !== "api/v1/auth/login") {
      res.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureCookie(request),
        path: "/",
        maxAge: 0,
      });
    }

    return res;
  } catch {
    return NextResponse.json(
      { error: "Bad Gateway", detail: "Upstream backend service is unreachable." },
      { status: 502 },
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
export const OPTIONS = handleProxy;
