import { NextResponse } from "next/server";

const XSL_TEMPLATE = `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="2.0"
  xmlns:html="http://www.w3.org/TR/REC-html40"
  xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html xmlns="http://www.w3.org/1999/xhtml" lang="en">
      <head>
        <title>XML Sitemap - Nexus Enterprise Intelligence Platform</title>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <style type="text/css">
          :root {
            color-scheme: dark;
          }
          * {
            box-sizing: border-box;
          }
          body {
            margin: 0;
            padding: 32px 20px 48px;
            background: #08090d;
            color: #e2e8f0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
            line-height: 1.5;
          }
          .container {
            max-width: 980px;
            margin: 0 auto;
          }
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
          h1 {
            margin: 0 0 6px;
            font-size: 24px;
            font-weight: 600;
            color: #ffffff;
          }
          .subtitle {
            margin: 0 0 18px;
            font-size: 14px;
            color: #94a3b8;
          }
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
          .credits strong {
            color: #ffffff;
          }
          .credit-links {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
          }
          .pill-link {
            display: inline-block;
            padding: 4px 10px;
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
            overflow: hidden;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            text-align: left;
            font-size: 13px;
          }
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
          tbody tr:last-child td {
            border-bottom: none;
          }
          tbody tr:hover {
            background: rgba(255, 255, 255, 0.025);
          }
          .url-link {
            color: #7dd3fc;
            text-decoration: none;
            font-weight: 500;
            word-break: break-all;
          }
          .url-link:hover {
            text-decoration: underline;
            color: #bae6fd;
          }
          .priority-pill {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 12px;
            font-weight: 600;
            background: rgba(14, 165, 233, 0.14);
            color: #7dd3fc;
          }
          .freq-text {
            text-transform: capitalize;
            color: #94a3b8;
          }
          .footer {
            margin-top: 16px;
            text-align: right;
            font-size: 12px;
            color: #64748b;
          }
          .footer a {
            color: #38bdf8;
            text-decoration: none;
          }
          .footer a:hover {
            text-decoration: underline;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header-card">
            <div class="badge-row">
              <span class="badge">Sitemaps 0.9 Standard</span>
              <span class="count-badge">
                <xsl:value-of select="count(sitemap:urlset/sitemap:url)"/> Canonical Public URLs
              </span>
            </div>
            <h1>Nexus Enterprise Intelligence Platform - XML Sitemap</h1>
            <p class="subtitle">
              Public crawler index for
              <a class="url-link" href="https://nexus-enterprise-intelligence-platform.vercel.app" target="_blank" rel="noopener noreferrer">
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
              <tbody>
                <xsl:for-each select="sitemap:urlset/sitemap:url">
                  <tr>
                    <td>
                      <xsl:variable name="itemURL">
                        <xsl:value-of select="sitemap:loc"/>
                      </xsl:variable>
                      <a class="url-link" href="{$itemURL}">
                        <xsl:value-of select="sitemap:loc"/>
                      </a>
                    </td>
                    <td>
                      <span class="priority-pill">
                        <xsl:value-of select="sitemap:priority"/>
                      </span>
                    </td>
                    <td class="freq-text">
                      <xsl:value-of select="sitemap:changefreq"/>
                    </td>
                    <td>
                      <xsl:value-of select="sitemap:lastmod"/>
                    </td>
                  </tr>
                </xsl:for-each>
              </tbody>
            </table>
          </div>

          <div class="footer">
            Generated for <a href="https://nexus-enterprise-intelligence-platform.vercel.app">Nexus Intelligence</a>
          </div>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
`;

export async function GET() {
  return new NextResponse(XSL_TEMPLATE, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
