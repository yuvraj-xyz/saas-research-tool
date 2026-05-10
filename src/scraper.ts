import * as fs from "fs";
import * as path from "path";

export interface ScrapedData {
  url: string;
  pageTitle: string;
  heroText: string;
  ctaText: string[];
  bodyText: string;
  hasVideoTag: boolean;
  videoEmbeds: VideoEmbed[];
  screenshotBase64: string | null;
  scrapedWithPuppeteer: boolean;
}

export interface VideoEmbed {
  type: "youtube" | "vimeo" | "loom" | "native_video";
  location: "hero" | "footer" | "body" | "unknown";
  src: string;
}

function detectVideoLocation(element: any, $: any): "hero" | "footer" | "body" | "unknown" {
  const parents = $(element).parents();
  let location: "hero" | "footer" | "body" | "unknown" = "unknown";

  parents.each((_: number, parent: any) => {
    const tag = (parent.tagName || "").toLowerCase();
    const classList = ($(parent).attr("class") || "").toLowerCase();
    const id = ($(parent).attr("id") || "").toLowerCase();

    if (
      tag === "header" ||
      classList.includes("hero") ||
      classList.includes("banner") ||
      classList.includes("jumbotron") ||
      id.includes("hero") ||
      id.includes("banner")
    ) {
      location = "hero";
      return false;
    }
    if (
      tag === "footer" ||
      classList.includes("footer") ||
      id.includes("footer")
    ) {
      location = "footer";
      return false;
    }
  });

  if (location === "unknown") location = "body";
  return location;
}

export async function scrapeWithPuppeteer(url: string, outputDir: string): Promise<ScrapedData> {
  let puppeteer: any;
  try {
    puppeteer = await import("puppeteer");
  } catch {
    throw new Error("Puppeteer not available");
  }

  const browser = await puppeteer.default.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-accelerated-2d-canvas",
      "--no-first-run",
      "--no-zygote",
      "--disable-gpu",
    ],
  });

  const page = await browser.newPage();

  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
  );
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  try {
    await page.goto(url, { waitUntil: "networkidle2", timeout: 20000 });
  } catch {
    // networkidle2 timed out — fall back to domcontentloaded which is faster
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
  }

  // Brief pause for JS-rendered content
  await new Promise((r) => setTimeout(r, 1500));

  // Take screenshot — clip to max 7500px height (Claude API caps at 8000px)
  const screenshotPath = path.join(outputDir, "screenshot.png");
  const pageHeight: number = await page.evaluate(() => {
    return Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight,
      document.body.offsetHeight,
      document.documentElement.offsetHeight
    );
  });
  const MAX_HEIGHT = 7500;
  try {
    if (pageHeight <= MAX_HEIGHT) {
      await page.screenshot({ path: screenshotPath, fullPage: true });
    } else {
      await page.screenshot({
        path: screenshotPath,
        clip: { x: 0, y: 0, width: 1440, height: MAX_HEIGHT },
      });
    }
  } catch (err) {
    console.warn(`  [scrape] Screenshot capture failed: ${(err as Error).message} — continuing without it`);
  }

  // Extract page data via evaluate
  const extracted = await page.evaluate(() => {
    const getTextContent = (selector: string): string => {
      const el = document.querySelector(selector);
      return el ? (el as HTMLElement).innerText.trim() : "";
    };

    const getAllText = (selector: string): string[] => {
      return Array.from(document.querySelectorAll(selector)).map((el) =>
        (el as HTMLElement).innerText.trim()
      ).filter(Boolean);
    };

    // Hero text — try common hero containers
    const heroSelectors = [
      "header h1", "section:first-of-type h1", ".hero h1", "#hero h1",
      "[class*='hero'] h1", "[class*='banner'] h1", "main h1",
      "h1"
    ];
    let heroText = "";
    for (const sel of heroSelectors) {
      heroText = getTextContent(sel);
      if (heroText) break;
    }

    // Also grab hero paragraph / subtitle
    const heroParaSelectors = [
      "header p", ".hero p", "#hero p", "[class*='hero'] p",
      "section:first-of-type p"
    ];
    let heroPara = "";
    for (const sel of heroParaSelectors) {
      heroPara = getTextContent(sel);
      if (heroPara) break;
    }
    if (heroPara && heroPara !== heroText) {
      heroText = heroText ? `${heroText}\n${heroPara}` : heroPara;
    }

    // CTA buttons
    const ctaSelectors = [
      "a[class*='cta']", "button[class*='cta']",
      "a[class*='btn']", "button[class*='btn']",
      ".hero a", ".hero button",
      "header a", "header button",
      "[class*='hero'] a", "[class*='hero'] button"
    ];
    const ctaSet = new Set<string>();
    for (const sel of ctaSelectors) {
      getAllText(sel).forEach((t) => t && ctaSet.add(t));
    }
    const ctaText = Array.from(ctaSet).slice(0, 8);

    // Check for native video tags
    const videoTags = document.querySelectorAll("video");
    const hasVideoTag = videoTags.length > 0;

    // Collect iframes
    const iframes = Array.from(document.querySelectorAll("iframe")).map((iframe) => ({
      src: iframe.src || iframe.getAttribute("data-src") || "",
      className: iframe.className,
      id: iframe.id,
    }));

    // Body text (trimmed)
    const bodyText = (document.body.innerText || "").replace(/\s+/g, " ").trim().slice(0, 3000);

    return {
      pageTitle: document.title,
      heroText,
      ctaText,
      hasVideoTag,
      iframes,
      bodyText,
    };
  });

  await browser.close();

  // Determine video embed types + locations from iframe srcs
  const videoEmbeds: VideoEmbed[] = [];

  if (extracted.hasVideoTag) {
    videoEmbeds.push({
      type: "native_video",
      location: "body",
      src: "native <video> element",
    });
  }

  for (const iframe of extracted.iframes) {
    const src = iframe.src.toLowerCase();
    if (!src) continue;

    let type: VideoEmbed["type"] | null = null;
    if (src.includes("youtube.com") || src.includes("youtu.be")) type = "youtube";
    else if (src.includes("vimeo.com")) type = "vimeo";
    else if (src.includes("loom.com")) type = "loom";

    if (type) {
      videoEmbeds.push({ type, location: "body", src: iframe.src });
    }
  }

  // Read screenshot as base64 — but verify dimensions first (Claude API rejects > 8000px)
  let screenshotBase64: string | null = null;
  if (fs.existsSync(screenshotPath)) {
    const buf = fs.readFileSync(screenshotPath);
    // PNG IHDR: width at bytes 16-19, height at 20-23 (big-endian uint32)
    const pngWidth = buf.readUInt32BE(16);
    const pngHeight = buf.readUInt32BE(20);
    const MAX_DIM = 7900;
    if (pngWidth > MAX_DIM || pngHeight > MAX_DIM) {
      console.warn(`  [scrape] Screenshot too large (${pngWidth}x${pngHeight}) — skipping image, analysis will be text-only`);
    } else {
      screenshotBase64 = buf.toString("base64");
    }
  }

  return {
    url,
    pageTitle: extracted.pageTitle,
    heroText: extracted.heroText,
    ctaText: extracted.ctaText,
    bodyText: extracted.bodyText,
    hasVideoTag: extracted.hasVideoTag,
    videoEmbeds,
    screenshotBase64,
    scrapedWithPuppeteer: true,
  };
}

export async function scrapeWithFetch(url: string): Promise<ScrapedData> {
  const cheerio = await import("cheerio");

  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
  });

  if (!response.ok) {
    throw new Error(`Fetch failed: HTTP ${response.status}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  // Remove script/style noise
  $("script, style, noscript").remove();

  const pageTitle = $("title").text().trim();

  // Hero text
  const heroSelectors = [
    "header h1", ".hero h1", "#hero h1", "[class*='hero'] h1",
    "section:first-of-type h1", "main h1", "h1",
  ];
  let heroText = "";
  for (const sel of heroSelectors) {
    const found = $(sel).first().text().trim();
    if (found) { heroText = found; break; }
  }

  const heroParaSelectors = ["header p", ".hero p", "#hero p", "section:first-of-type p"];
  for (const sel of heroParaSelectors) {
    const found = $(sel).first().text().trim();
    if (found && found !== heroText) {
      heroText = heroText ? `${heroText}\n${found}` : found;
      break;
    }
  }

  // CTA buttons
  const ctaSet = new Set<string>();
  $("a[class*='cta'], button[class*='cta'], a[class*='btn'], button[class*='btn'], .hero a, header a").each((_, el) => {
    const text = $(el).text().trim();
    if (text) ctaSet.add(text);
  });
  const ctaText = Array.from(ctaSet).slice(0, 8);

  // Video detection
  const hasVideoTag = $("video").length > 0;
  const videoEmbeds: VideoEmbed[] = [];

  if (hasVideoTag) {
    videoEmbeds.push({ type: "native_video", location: "body", src: "native <video> element" });
  }

  $("iframe").each((_, el) => {
    const src = ($(el).attr("src") || $(el).attr("data-src") || "").toLowerCase();
    if (!src) return;

    let type: VideoEmbed["type"] | null = null;
    if (src.includes("youtube.com") || src.includes("youtu.be")) type = "youtube";
    else if (src.includes("vimeo.com")) type = "vimeo";
    else if (src.includes("loom.com")) type = "loom";

    if (type) {
      const location = detectVideoLocation(el, $);
      videoEmbeds.push({ type, location, src });
    }
  });

  // Body text
  const bodyText = $("body").text().replace(/\s+/g, " ").trim().slice(0, 3000);

  return {
    url,
    pageTitle,
    heroText,
    ctaText,
    bodyText,
    hasVideoTag,
    videoEmbeds,
    screenshotBase64: null,
    scrapedWithPuppeteer: false,
  };
}

export async function scrape(url: string, outputDir: string): Promise<ScrapedData> {
  console.log(`  [scrape] Starting Puppeteer for ${url}`);
  let puppeteerError = "";
  try {
    const result = await scrapeWithPuppeteer(url, outputDir);
    console.log(`  [scrape] Puppeteer done — screenshot: ${result.screenshotBase64 ? "yes" : "no"}`);
    return result;
  } catch (err) {
    puppeteerError = err instanceof Error ? err.message : String(err);
    console.warn(`  [scrape] Puppeteer failed (${puppeteerError}) — falling back to fetch+cheerio`);
  }

  try {
    const result = await scrapeWithFetch(url);
    console.log(`  [scrape] fetch+cheerio done`);
    return result;
  } catch (err) {
    const fetchError = err instanceof Error ? err.message : String(err);
    // Try once more with www. prefix if not already present
    try {
      const u = new URL(url);
      if (!u.hostname.startsWith("www.")) {
        const wwwUrl = u.protocol + "//www." + u.hostname + u.pathname + u.search;
        console.log(`  [scrape] Retrying with ${wwwUrl}`);
        const result = await scrapeWithFetch(wwwUrl);
        console.log(`  [scrape] fetch+cheerio (www) done`);
        return result;
      }
    } catch {
      // fall through to throw
    }
    throw new Error(
      `Could not load ${url}. Puppeteer error: ${puppeteerError || "n/a"}. Fetch error: ${fetchError}. The site may be blocking automated access or is unreachable.`
    );
  }
}
