import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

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

function escapeText(value: string): string {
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
          const titleTag = img.title ? `\n      <image:title>${escapeText(img.title)}</image:title>` : "";
          const captionTag = img.caption
            ? `\n      <image:caption>${escapeText(img.caption)}</image:caption>`
            : "";
          return [
            "    <image:image>",
            `      <image:loc>${escapeText(img.loc)}</image:loc>${titleTag}${captionTag}`,
            "    </image:image>",
          ].join("\n");
        })
        .join("\n");

      return [
        "  <url>",
        `    <loc>${escapeText(loc)}</loc>`,
        `    <lastmod>${escapeText(route.lastmod)}</lastmod>`,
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
    headerLines,
    `<urlset ${namespaces}>`,
    urlNodes,
    "</urlset>",
    "",
  ].join("\n");
}

function buildSitemapHtml(routes: PublicRouteEntry[]): string {
  const rows = routes
    .map((route) => {
      const normalizedPath = route.path === "/" ? "" : route.path.replace(/\/+$/, "");
      const loc = `${SITE_URL}${normalizedPath}`;
      const safeLoc = escapeText(loc);
      return `
        <tr>
          <td><a class="url-link" href="${safeLoc}">${safeLoc}</a></td>
          <td><span class="priority-pill">${escapeText(route.priority)}</span></td>
          <td class="freq-text">${escapeText(route.changefreq)}</td>
          <td>${escapeText(route.lastmod)}</td>
        </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>XML Sitemap - Nexus Enterprise Intelligence Platform</title>
    <style>
      :root { color-scheme: dark; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 32px 20px 48px;
        background: #08090d;
        color: #e2e8f0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
        line-height: 1.5;
      }
      .container { max-width: 980px; margin: 0 auto; }
      .header-card {
        background: #101218;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        padding: 24px 28px;
        margin-bottom: 24px;
        box-shadow: 0 20px 45px rgba(0, 0, 0, 0.35);
      }
      .badge-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      .badge {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 600;
        background: rgba(56, 189, 248, 0.12);
        color: #7dd3fc;
        border: 1px solid rgba(56, 189, 248, 0.25);
      }
      .count-badge {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 600;
        background: rgba(16, 185, 129, 0.12);
        color: #6ee7b7;
        border: 1px solid rgba(16, 185, 129, 0.25);
      }
      h1 { margin: 0 0 6px; font-size: 24px; font-weight: 600; color: #ffffff; }
      .subtitle { margin: 0 0 18px; font-size: 14px; color: #94a3b8; }
      .credits {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px 18px;
        padding-top: 14px;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        font-size: 13px;
        color: #cbd5e1;
      }
      .credits strong { color: #ffffff; }
      .credit-links { display: flex; flex-wrap: wrap; gap: 10px; }
      .pill-link {
        display: inline-block;
        padding: 5px 12px;
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: #38bdf8;
        text-decoration: none;
        font-size: 12px;
        font-weight: 500;
      }
      .pill-link:hover {
        background: rgba(56, 189, 248, 0.14);
        border-color: rgba(56, 189, 248, 0.4);
      }
      .table-card {
        background: #101218;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        overflow-x: auto;
      }
      table { width: 100%; border-collapse: collapse; text-align: left; font-size: 13px; }
      thead th {
        padding: 13px 18px;
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #94a3b8;
        background: rgba(255, 255, 255, 0.03);
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      tbody td {
        padding: 14px 18px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        color: #cbd5e1;
      }
      tbody tr:last-child td { border-bottom: none; }
      tbody tr:hover { background: rgba(255, 255, 255, 0.025); }
      .url-link {
        color: #7dd3fc;
        text-decoration: none;
        font-weight: 500;
        word-break: break-all;
      }
      .url-link:hover { text-decoration: underline; color: #bae6fd; }
      .priority-pill {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        background: rgba(14, 165, 233, 0.14);
        color: #7dd3fc;
      }
      .freq-text { text-transform: capitalize; color: #94a3b8; }
      .footer {
        margin-top: 16px;
        display: flex;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        font-size: 12px;
        color: #64748b;
      }
      .footer a { color: #38bdf8; text-decoration: none; }
      .footer a:hover { text-decoration: underline; }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header-card">
        <div class="badge-row">
          <span class="badge">Sitemaps 0.9 Standard</span>
          <span class="count-badge">${routes.length} Canonical Public URLs</span>
        </div>
        <h1>Nexus Enterprise Intelligence Platform - XML Sitemap</h1>
        <p class="subtitle">
          Public crawler index for
          <a class="url-link" href="${SITE_URL}" target="_blank" rel="noopener noreferrer">
            nexus-enterprise-intelligence-platform.vercel.app
          </a>.
          Private dashboard and internal API endpoints are excluded.
        </p>
        <div class="credits">
          <span>Engineered by <strong>Shah Abdul Mazid</strong> (AI &amp; ML Engineer)</span>
          <div class="credit-links">
            <a class="pill-link" href="https://shahabdulmazidezan.me" target="_blank" rel="noopener noreferrer">Portfolio</a>
            <a class="pill-link" href="https://github.com/Shah-Abdul-Mazid" target="_blank" rel="noopener noreferrer">GitHub</a>
            <a class="pill-link" href="https://linkedin.com/in/shahabdulmazid" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <a class="pill-link" href="/sitemap.xml?format=xml">Raw XML</a>
          </div>
        </div>
      </div>

      <div class="table-card">
        <table>
          <thead>
            <tr>
              <th>URL</th>
              <th>Priority</th>
              <th>Change Freq</th>
              <th>Last Modified</th>
            </tr>
          </thead>
          <tbody>${rows}
          </tbody>
        </table>
      </div>

      <div class="footer">
        <span>Generated for <a href="${SITE_URL}">Nexus Intelligence</a></span>
        <span>Search crawlers automatically receive <code>application/xml</code></span>
      </div>
    </div>
  </body>
</html>`;
}

export async function GET(request: NextRequest) {
  const routes = getPublicRoutes();
  const format = request.nextUrl.searchParams.get("format");
  const accept = request.headers.get("accept") || "";
  const userAgent = request.headers.get("user-agent") || "";
  const isCrawler = /bot|crawler|spider|slurp|bingpreview|google/i.test(userAgent);

  if (format !== "xml" && !isCrawler && accept.includes("text/html")) {
    return new NextResponse(buildSitemapHtml(routes), {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
        Vary: "Accept",
      },
    });
  }

  const xml = buildSitemapXml(routes);
  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      Vary: "Accept",
    },
  });
}
