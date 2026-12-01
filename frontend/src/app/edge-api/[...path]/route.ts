import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

  // Vercel backend service
  const explicitVercelUrl = process.env.NEXT_PUBLIC_VERCEL_BACKEND_URL?.trim();
  if (explicitVercelUrl) {
    return explicitVercelUrl.replace(/\/+$/, "");
  }

  // On Vercel, same-origin /api/* and /health rewrite to the FastAPI backend service via vercel.json
  if (process.env.VERCEL) {
    return request.nextUrl.origin.replace(/\/+$/, "");
  }

  // Local dev fallback
  return (
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    "http://127.0.0.1:8000"
  )
    .trim()
    .replace(/\/+$/, "");
}

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const joinedPath = (path || []).join("/");

  // Prevent accidental proxy recursion
  if (!joinedPath || joinedPath.startsWith("edge-api")) {
    return NextResponse.json({ detail: "Invalid proxy path" }, { status: 400 });
  }

  const target = request.headers.get("x-nexus-target") === "render" ? "render" : "vercel";
  const baseUrl = resolveTargetBase(request, target);
  const targetUrl = `${baseUrl}/${joinedPath}${request.nextUrl.search}`;

  const forwardHeaders = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) {
    forwardHeaders.set("content-type", contentType);
  }
  const authorization = request.headers.get("authorization");
  if (authorization) {
    forwardHeaders.set("authorization", authorization);
  }
  const accept = request.headers.get("accept");
  if (accept) {
    forwardHeaders.set("accept", accept);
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

    const responseHeaders = new Headers();
    const upstreamType = upstream.headers.get("content-type");
    if (upstreamType) {
      responseHeaders.set("content-type", upstreamType);
    }

    const responseBuffer = await upstream.arrayBuffer();
    return new NextResponse(responseBuffer, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upstream backend unreachable";
    return NextResponse.json(
      { error: "Bad Gateway", detail: message },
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
