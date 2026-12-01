import { NextResponse } from "next/server";

const SITE_URL = "https://nexus-enterprise-intelligence-platform.vercel.app";

type SitemapImage = {
  loc: string;
  title?: string;
  caption?: string;
};

type PublicRouteEntry = {
  path: string;
  lastmod: string;
  changefreq: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority: string;
  images?: SitemapImage[];
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeComment(comment: string): string {
  // XML 1.0 forbids "--" inside comment bodies
  return comment.replace(/--+/g, "-");
}

function getPublicRoutes(): PublicRouteEntry[] {
  const buildTimestamp = process.env.NEXT_PUBLIC_BUILD_TIMESTAMP || new Date().toISOString();

  // Publicly accessible routes only; private and internal endpoints are excluded.
  const routes: PublicRouteEntry[] = [
    {
      path: "/",
      lastmod: buildTimestamp,
      changefreq: "weekly",
      priority: "1.0",
    },
    {
      path: "/auth/login",
      lastmod: buildTimestamp,
      changefreq: "monthly",
      priority: "0.7",
    },
    {
      path: "/auth/register",
      lastmod: buildTimestamp,
      changefreq: "monthly",
      priority: "0.6",
    },
  ];

  return routes.filter((entry) => {
    const cleanPath = entry.path.startsWith("/") ? entry.path : `/${entry.path}`;
    return (
      !cleanPath.startsWith("/dashboard") &&
      !cleanPath.startsWith("/api") &&
      !cleanPath.startsWith("/edge-api")
    );
  });
}

function buildSitemapXml(routes: PublicRouteEntry[]): string {
  const hasImages = routes.some((route) => route.images && route.images.length > 0);
  const namespaces = hasImages
    ? 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'
    : 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';

  const headerLines = [
    "=========================================================================",
    "Nexus Enterprise Intelligence Platform - Dynamic XML Sitemap",
    `Public Canonical URLs: ${routes.length} | Standard: sitemaps.org 0.9`,
    "Engineer  : Shah Abdul Mazid (AI & ML Engineer)",
    "Portfolio : https://shahabdulmazidezan.me",
    "GitHub    : https://github.com/Shah-Abdul-Mazid",
    "LinkedIn  : https://linkedin.com/in/shahabdulmazid",
    "=========================================================================",
  ]
    .map((line) => `<!-- ${sanitizeComment(line)} -->`)
    .join("\n");

  const urlNodes = routes
    .map((route) => {
      const normalizedPath = route.path === "/" ? "" : route.path.replace(/\/+$/, "");
      const loc = `${SITE_URL}${normalizedPath}`;

      const imageNodes = (route.images ?? [])
        .map((img) => {
          const titleTag = img.title ? `\n      <image:title>${escapeXml(img.title)}</image:title>` : "";
          const captionTag = img.caption
            ? `\n      <image:caption>${escapeXml(img.caption)}</image:caption>`
            : "";
          return [
            "    <image:image>",
            `      <image:loc>${escapeXml(img.loc)}</image:loc>${titleTag}${captionTag}`,
            "    </image:image>",
          ].join("\n");
        })
        .join("\n");

      return [
        "  <url>",
        `    <loc>${escapeXml(loc)}</loc>`,
        `    <lastmod>${escapeXml(route.lastmod)}</lastmod>`,
        `    <changefreq>${route.changefreq}</changefreq>`,
        `    <priority>${route.priority}</priority>`,
        imageNodes,
        "  </url>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>',
    headerLines,
    `<urlset ${namespaces}>`,
    urlNodes,
    "</urlset>",
    "",
  ].join("\n");
}

export async function GET() {
  const routes = getPublicRoutes();
  const xml = buildSitemapXml(routes);

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
