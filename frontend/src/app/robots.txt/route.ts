import { NextResponse } from "next/server";

const SITE_URL = "https://nexus-enterprise-intelligence-platform.vercel.app";

export async function GET() {
  const body = [
    "User-agent: *",
    "Allow: /",
    "Allow: /auth/login",
    "Allow: /auth/register",
    "Disallow: /dashboard",
    "Disallow: /api/",
    "Disallow: /edge-api/",
    "",
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    "",
  ].join("\n");

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
