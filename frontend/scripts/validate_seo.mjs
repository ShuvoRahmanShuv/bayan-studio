/**
 * Bayan Studio — Automated Build-Time Technical SEO, AEO & GEO Validator
 *
 * Runs automatically at the end of `npm run build` in frontend/ to guarantee:
 * - Zero missing or duplicate <title> and <meta name="description"> across all public pages
 * - Exactly one meaningful <h1> per public page
 * - Consistent self-referencing canonical URLs on https://bayan-studio.pages.dev
 * - 100% parity between public HTML pages and sitemap.xml (zero noindex pages in sitemap)
 * - Zero broken internal links (verified against dist/ files and public/_redirects)
 * - Zero broken local image/poster assets and zero missing <img> alt attributes
 * - Valid JSON-LD structured data with zero fabricated ratings or reviews
 * - Explicit search & AI search crawler rules in robots.txt blocking /studio/
 * - Consistent product version across homepage, Studio, and package.json
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(FRONTEND_DIR, "dist");
const SITE_ORIGIN = "https://bayan-studio.pages.dev";

const errors = [];
const warnings = [];

function walkHtml(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(full, list);
    else if (entry.isFile() && entry.name.endsWith(".html")) list.push(full);
  }
  return list;
}

function toUrlPath(filePath) {
  const rel = path.relative(DIST_DIR, filePath).replace(/\\/g, "/");
  if (rel === "index.html") return "/";
  if (rel.endsWith("/index.html")) return "/" + rel.slice(0, -"index.html".length);
  return "/" + rel;
}

function loadRedirectSources() {
  const redirPath = path.join(DIST_DIR, "_redirects");
  const set = new Set();
  if (!fs.existsSync(redirPath)) return set;
  for (const line of fs.readFileSync(redirPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const parts = trimmed.split(/\s+/);
    if (parts[0]) set.add(parts[0]);
  }
  return set;
}

function resolveDistTarget(href, redirectSources) {
  const clean = href.split("#")[0].split("?")[0];
  if (!clean || clean === "/") return fs.existsSync(path.join(DIST_DIR, "index.html"));
  if (redirectSources.has(clean)) return true;
  const rel = clean.replace(/^\/+/, "");
  const direct = path.join(DIST_DIR, rel);
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return true;
  const asDir = path.join(DIST_DIR, rel, "index.html");
  if (fs.existsSync(asDir)) return true;
  if (clean.endsWith("/")) {
    const noSlash = clean.slice(0, -1);
    if (redirectSources.has(noSlash)) return true;
  } else {
    if (redirectSources.has(`${clean}/`)) return true;
  }
  return false;
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error(`dist/ not found at ${DIST_DIR}`);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(FRONTEND_DIR, "package.json"), "utf8"));
  const expectedVer = pkg.version;
  const expectedMinor = expectedVer.split(".").slice(0, 2).join(".");

  // 1. Validate robots.txt
  const robotsPath = path.join(DIST_DIR, "robots.txt");
  if (!fs.existsSync(robotsPath)) {
    errors.push("Missing dist/robots.txt");
  } else {
    const robots = fs.readFileSync(robotsPath, "utf8");
    for (const required of [
      "User-agent: Googlebot",
      "User-agent: Bingbot",
      "User-agent: OAI-SearchBot",
      "User-agent: PerplexityBot",
      "Disallow: /studio/",
      `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
      `Sitemap: ${SITE_ORIGIN}/sitemap.txt`,
    ]) {
      if (!robots.includes(required)) {
        errors.push(`robots.txt missing required directive: ${required}`);
      }
    }
  }

  // 2. Validate sitemap.xml and plain-text fallback sitemap.txt
  const sitemapPath = path.join(DIST_DIR, "sitemap.xml");
  const sitemapSet = new Set();
  if (!fs.existsSync(sitemapPath)) {
    errors.push("Missing dist/sitemap.xml");
  } else {
    const rawBuf = fs.readFileSync(sitemapPath);
    if (rawBuf.length >= 3 && rawBuf[0] === 0xef && rawBuf[1] === 0xbb && rawBuf[2] === 0xbf) {
      errors.push("sitemap.xml must not contain a UTF-8 BOM");
    }
    const sm = rawBuf.toString("utf8");
    if (!sm.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
      errors.push("sitemap.xml must begin with exact XML UTF-8 declaration at byte 0");
    }
    if (!sm.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')) {
      errors.push("sitemap.xml missing required http://www.sitemaps.org/schemas/sitemap/0.9 namespace");
    }
    const locs = [...sm.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1].trim());
    if (locs.length === 0) errors.push("sitemap.xml contains 0 <loc> entries");
    for (const loc of locs) {
      if (!loc.startsWith(SITE_ORIGIN)) errors.push(`sitemap.xml non-canonical host: ${loc}`);
      if (sitemapSet.has(loc)) errors.push(`sitemap.xml duplicate URL: ${loc}`);
      sitemapSet.add(loc);
    }
  }

  const sitemapTxtPath = path.join(DIST_DIR, "sitemap.txt");
  if (!fs.existsSync(sitemapTxtPath)) {
    errors.push("Missing dist/sitemap.txt fallback");
  } else {
    const txtBuf = fs.readFileSync(sitemapTxtPath);
    if (txtBuf.length >= 3 && txtBuf[0] === 0xef && txtBuf[1] === 0xbb && txtBuf[2] === 0xbf) {
      errors.push("sitemap.txt must not contain a UTF-8 BOM");
    }
    const lines = txtBuf
      .toString("utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length !== sitemapSet.size) {
      errors.push(`sitemap.txt URL count (${lines.length}) does not match sitemap.xml (${sitemapSet.size})`);
    }
    for (const line of lines) {
      if (!sitemapSet.has(line)) errors.push(`sitemap.txt URL mismatch: ${line}`);
    }
  }

  // 3. Audit every built HTML file
  const redirectSources = loadRedirectSources();
  const htmlFiles = walkHtml(DIST_DIR);
  const titleMap = new Map();
  const descMap = new Map();
  const publicUrlPaths = new Set();

  for (const file of htmlFiles) {
    const urlPath = toUrlPath(file);
    const html = fs.readFileSync(file, "utf8");
    const robotsMeta = (html.match(/<meta[^>]+name="robots"[^>]+content="([^"]*)"/i) || [, ""])[1].trim();
    const isNoindex = /noindex/i.test(robotsMeta) || urlPath === "/404.html" || urlPath.startsWith("/studio");

    // Version & permanent Google Search Console verification guard on homepage
    if (urlPath === "/") {
      if (!html.includes(`"softwareVersion": "${expectedVer}"`)) {
        errors.push(`Homepage JSON-LD softwareVersion does not match package.json (${expectedVer})`);
      }
      if (!html.includes('<meta name="google-site-verification" content="iuepT4r-_7xyEVTkhAefT85tP5vPMoj5BGlL0_KNF6s"')) {
        errors.push("Homepage missing permanent Google Search Console verification meta tag");
      }
    }
    if (urlPath === "/studio/") {
      if (!isNoindex) errors.push("/studio/ MUST carry meta robots noindex, nofollow");
      if (!html.includes(`v${expectedMinor}`) && !html.includes(expectedVer)) {
        errors.push(`/studio/ visible version label out of sync with v${expectedVer}`);
      }
      continue;
    }

    if (isNoindex) {
      const fullUrl = `${SITE_ORIGIN}${urlPath}`;
      if (sitemapSet.has(fullUrl)) {
        errors.push(`Noindex page accidentally listed in sitemap.xml: ${fullUrl}`);
      }
      continue;
    }

    // Public indexable page checks
    publicUrlPaths.add(urlPath);
    const fullUrl = `${SITE_ORIGIN}${urlPath}`;
    if (!sitemapSet.has(fullUrl)) {
      errors.push(`Public page missing from sitemap.xml: ${fullUrl}`);
    }

    // Title (measure decoded text length as rendered in SERPs)
    const decodeEntities = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? decodeEntities(titleMatch[1].replace(/\s+/g, " ").trim()) : "";
    if (!title) {
      errors.push(`[${urlPath}] Missing <title>`);
    } else {
      if (title.length > 72) errors.push(`[${urlPath}] <title> too long (${title.length} chars > 72): ${title}`);
      else if (title.length > 64) warnings.push(`[${urlPath}] <title> slightly long (${title.length} chars): ${title}`);
      if (titleMap.has(title)) errors.push(`[${urlPath}] Duplicate <title> also used on ${titleMap.get(title)}`);
      titleMap.set(title, urlPath);
    }

    // Description
    const descMatch = html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i);
    const desc = descMatch ? descMatch[1].replace(/\s+/g, " ").trim() : "";
    if (!desc) {
      errors.push(`[${urlPath}] Missing meta description`);
    } else {
      if (desc.length < 70) warnings.push(`[${urlPath}] Short meta description (${desc.length} chars)`);
      if (desc.length > 168) errors.push(`[${urlPath}] Meta description too long (${desc.length} chars > 168)`);
      if (descMap.has(desc)) errors.push(`[${urlPath}] Duplicate meta description also used on ${descMap.get(desc)}`);
      descMap.set(desc, urlPath);
    }

    // Canonical
    const canonMatch = html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]*)"/i);
    const canon = canonMatch ? canonMatch[1].trim() : "";
    if (!canon) {
      errors.push(`[${urlPath}] Missing canonical tag`);
    } else if (canon !== fullUrl) {
      errors.push(`[${urlPath}] Canonical conflict: found "${canon}", expected "${fullUrl}"`);
    }

    // H1 check
    const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
      m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    );
    if (h1s.length === 0) errors.push(`[${urlPath}] Missing <h1>`);
    else if (h1s.length > 1) errors.push(`[${urlPath}] Multiple <h1> tags (${h1s.length})`);

    // Internal links check
    for (const m of html.matchAll(/<a[^>]+href="(\/[^"]*)"/gi)) {
      const href = m[1];
      if (!resolveDistTarget(href, redirectSources)) {
        errors.push(`[${urlPath}] Broken internal link: ${href}`);
      }
    }

    // Local image & poster assets + alt attributes
    for (const m of html.matchAll(/<img\b([^>]*)>/gi)) {
      const attrs = m[1];
      if (!/\balt\s*=/i.test(attrs)) {
        errors.push(`[${urlPath}] <img> missing alt attribute: <img ${attrs.slice(0, 80)}>`);
      }
      const srcM = attrs.match(/\bsrc="(\/[^"?#]+)/i);
      if (srcM && !resolveDistTarget(srcM[1], redirectSources)) {
        errors.push(`[${urlPath}] Broken local image asset: ${srcM[1]}`);
      }
    }
    for (const m of html.matchAll(/\bposter="(\/[^"?#]+)/gi)) {
      if (!resolveDistTarget(m[1], redirectSources)) {
        errors.push(`[${urlPath}] Broken local video poster asset: ${m[1]}`);
      }
    }

    // JSON-LD structured data validation
    const ldBlocks = [...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
    if (ldBlocks.length === 0) {
      errors.push(`[${urlPath}] Missing JSON-LD structured data`);
    }
    for (let i = 0; i < ldBlocks.length; i++) {
      try {
        const parsed = JSON.parse(ldBlocks[i][1]);
        if (parsed["@context"] !== "https://schema.org") {
          errors.push(`[${urlPath}] JSON-LD #${i + 1} invalid @context`);
        }
        const rawStr = JSON.stringify(parsed);
        if (/"aggregateRating"|"reviewCount"|"ratingValue"/i.test(rawStr)) {
          errors.push(`[${urlPath}] JSON-LD #${i + 1} contains disallowed fabricated rating/review markup`);
        }
      } catch (e) {
        errors.push(`[${urlPath}] Invalid JSON-LD #${i + 1}: ${e.message}`);
      }
    }
  }

  // Ensure every sitemap URL actually exists in dist/
  for (const loc of sitemapSet) {
    const p = new URL(loc).pathname;
    if (!publicUrlPaths.has(p)) {
      errors.push(`sitemap.xml references missing or non-public page: ${loc}`);
    }
  }

  console.log(
    `[validate_seo] Checked ${publicUrlPaths.size} public pages, ${sitemapSet.size} sitemap URLs, ${warnings.length} warnings, ${errors.length} errors.`
  );
  if (warnings.length > 0) {
    for (const w of warnings) console.warn(`  [WARN] ${w}`);
  }
  if (errors.length > 0) {
    for (const e of errors) console.error(`  [ERROR] ${e}`);
    process.exit(1);
  }
}

main();
