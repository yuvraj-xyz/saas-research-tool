import "dotenv/config";
import express, { Request, Response } from "express";
import * as path from "path";
import * as fs from "fs";
import * as crypto from "crypto";
import { scrape } from "./scraper";
import { analyze } from "./analyzer";
import { buildMarkdownReport } from "./reporter";

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.ANTHROPIC_API_KEY) {
  console.warn("\n  [!] ANTHROPIC_API_KEY is not set in .env. Users must supply their own key via the web UI.\n");
}

// Static files
const publicDir = path.resolve(__dirname, "../public");
const reportsDir = path.resolve(__dirname, "../reports");
const screenshotsDir = path.resolve(__dirname, "../public/screenshots");

[publicDir, reportsDir, screenshotsDir].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

app.use(express.json());
app.use(express.static(publicDir));
app.use("/screenshots", express.static(screenshotsDir));

// Helpers
function slugifyDomain(url: string): string {
  try {
    const { hostname } = new URL(url);
    return hostname.replace(/^www\./, "").replace(/[^a-z0-9]/gi, "-");
  } catch {
    return "prospect";
  }
}

function validateUrl(raw: string): string {
  let url = raw.trim();
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  new URL(url);
  return url;
}

function sendEvent(res: Response, event: string, data: unknown) {
  const payload = "event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n";
  res.write(payload);
  const socket = (res as any).socket;
  if (socket) {
    socket.cork();
    socket.uncork();
  }
  console.log("  [sse] sent " + event);
}

// Health check
app.get("/api/health", (_req: Request, res: Response) => {
  const hasKey = !!process.env.ANTHROPIC_API_KEY;
  res.json({ ok: true, keySet: hasKey });
});

// SSE analysis endpoint
app.get("/api/analyze", async (req: Request, res: Response) => {
  const rawUrl = (req.query.url as string) || "";
  const founderName = (req.query.founder as string) || undefined;
  const founderEmail = (req.query.email as string) || undefined;
  const apiKeyOverride = (req.headers["x-anthropic-key"] as string) || undefined;

  console.log("\n  [sse] New request: url=" + rawUrl + " founder=" + (founderName || "(none)") + " email=" + (founderEmail || "(none)"));

  // SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.flushHeaders();

  if (req.socket) {
    req.socket.setNoDelay(true);
    req.socket.setTimeout(0);
  }

  // Prime the stream -- forces the response pipe open immediately
  res.write(": stream-open\n\n");

  const heartbeat = setInterval(() => res.write(": ping\n\n"), 8000);

  const finish = () => {
    console.log("  [sse] Connection closed\n");
    clearInterval(heartbeat);
    res.end();
  };

  try {
    if (!apiKeyOverride && !process.env.ANTHROPIC_API_KEY) {
      sendEvent(res, "fail", { message: "No API key found. Add ANTHROPIC_API_KEY to .env or enter your key in the web UI." });
      return finish();
    }

    let url: string;
    try {
      url = validateUrl(rawUrl);
    } catch {
      sendEvent(res, "fail", { message: "Invalid URL: " + rawUrl });
      return finish();
    }

    const sessionId = crypto.randomBytes(6).toString("hex");
    const domain = slugifyDomain(url);
    const sessionDir = path.join(reportsDir, domain);
    if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

    // Step 1 -- Scrape
    sendEvent(res, "step", { step: 1, phase: "start", total: 3, message: "Launching browser and scraping site..." });

    let scraped;
    try {
      scraped = await scrape(url, sessionDir);
    } catch (err) {
      sendEvent(res, "fail", { message: "Scrape failed: " + (err as Error).message });
      return finish();
    }

    const scrapeMsg = scraped.scrapedWithPuppeteer
      ? "Scraped -- screenshot captured, " + scraped.videoEmbeds.length + " video embed(s) found"
      : "Scraped (text-only -- site blocked headless browser)";
    sendEvent(res, "step", { step: 1, phase: "done", total: 3, message: scrapeMsg });

    // Copy screenshot for serving
    let screenshotUrl: string | null = null;
    const screenshotSrc = path.join(sessionDir, "screenshot.png");
    if (fs.existsSync(screenshotSrc)) {
      const screenshotDest = path.join(screenshotsDir, sessionId + ".png");
      fs.copyFileSync(screenshotSrc, screenshotDest);
      screenshotUrl = "/screenshots/" + sessionId + ".png";
    }

    // Step 2 -- Analyze
    sendEvent(res, "step", { step: 2, phase: "start", total: 3, message: "Sending to Claude for analysis..." });

    let analysis;
    try {
      analysis = await analyze(scraped, founderName, apiKeyOverride);
    } catch (err) {
      sendEvent(res, "fail", { message: "Analysis failed: " + (err as Error).message });
      return finish();
    }

    sendEvent(res, "step", {
      step: 2,
      phase: "done",
      total: 3,
      message: "Analyzed -- first impression score: " + analysis.first_impression_score + "/10",
    });

    // Step 3 -- Build report
    sendEvent(res, "step", { step: 3, phase: "start", total: 3, message: "Building report..." });

    const markdown = buildMarkdownReport(scraped, analysis, founderName, screenshotUrl ?? undefined);

    const reportFilename = domain + "-research.md";
    const reportPath = path.join(sessionDir, reportFilename);
    fs.writeFileSync(reportPath, markdown, "utf-8");

    sendEvent(res, "result", {
      url,
      domain,
      founderName: founderName ?? null,
      founderEmail: founderEmail ?? null,
      pageTitle: scraped.pageTitle,
      scrapeMethod: scraped.scrapedWithPuppeteer ? "puppeteer" : "fetch",
      screenshotUrl,
      analysis,
      markdown,
      reportFilename,
    });

    sendEvent(res, "done", {});

  } catch (err) {
    sendEvent(res, "fail", { message: "Unexpected error: " + (err as Error).message });
  }

  finish();
});

// Start
app.listen(PORT, () => {
  console.log("");
  console.log("  Prospect Research -- Web UI");
  console.log("  Running at http://localhost:" + PORT);
  console.log("  Press Ctrl+C to stop");
  console.log("");
});

export default app;
