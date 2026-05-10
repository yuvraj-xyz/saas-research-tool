#!/usr/bin/env node
import "dotenv/config";
import { Command } from "commander";
import * as fs from "fs";
import * as path from "path";
import { scrape } from "./scraper";
import { analyze } from "./analyzer";
import { buildMarkdownReport, saveReport } from "./reporter";

// ─── Helpers ────────────────────────────────────────────────────────────────

function validateUrl(raw: string): string {
  let url = raw.trim();
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  try {
    new URL(url);
    return url;
  } catch {
    throw new Error(`"${raw}" is not a valid URL.`);
  }
}

function slugifyDomain(url: string): string {
  try {
    const { hostname } = new URL(url);
    return hostname.replace(/^www\./, "").replace(/[^a-z0-9]/gi, "-");
  } catch {
    return "prospect";
  }
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function printBanner(): void {
  console.log("");
  console.log("╔══════════════════════════════════════════╗");
  console.log("║   Prospect Research CLI  •  Motion SaaS  ║");
  console.log("╚══════════════════════════════════════════╝");
  console.log("");
}

function printStep(step: number, total: number, label: string): void {
  console.log(`[${step}/${total}] ${label}`);
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function run(rawUrl: string, founderName: string | undefined, outputDir: string) {
  printBanner();

  // 1. Validate URL
  let url: string;
  try {
    url = validateUrl(rawUrl);
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}`);
    process.exit(1);
  }

  const domain = slugifyDomain(url);
  const reportDir = path.resolve(outputDir, domain);
  ensureDir(reportDir);

  console.log(`  Target:   ${url}`);
  console.log(`  Contact:  ${founderName ?? "(no name given)"}`);
  console.log(`  Output:   ${reportDir}`);
  console.log("");

  // 2. Scrape
  printStep(1, 3, "Scraping site...");
  let scraped;
  try {
    scraped = await scrape(url, reportDir);
  } catch (err) {
    console.error(`\n  Scrape failed: ${(err as Error).message}`);
    process.exit(1);
  }

  const scrapeMethod = scraped.scrapedWithPuppeteer
    ? "Puppeteer (screenshot captured)"
    : "fetch + cheerio (no screenshot)";
  console.log(`  Done — ${scrapeMethod}`);
  console.log(`  Page title: "${scraped.pageTitle || "N/A"}"`);
  console.log(`  Hero text: "${(scraped.heroText || "N/A").slice(0, 80)}${scraped.heroText.length > 80 ? "…" : ""}"`);
  console.log(`  CTAs found: ${scraped.ctaText.length}`);
  console.log(`  Video embeds: ${scraped.videoEmbeds.length || (scraped.hasVideoTag ? "native <video>" : 0)}`);
  console.log("");

  // 3. Analyze with Claude
  printStep(2, 3, "Analyzing with Claude...");
  let analysis;
  try {
    analysis = await analyze(scraped, founderName);
  } catch (err) {
    console.error(`\n  Analysis failed: ${(err as Error).message}`);
    process.exit(1);
  }
  console.log(`  Done — First impression score: ${analysis.first_impression_score}/10`);
  console.log(`  Conversion gaps: ${analysis.conversion_gaps.length} identified`);
  console.log("");

  // 4. Build and save report
  printStep(3, 3, "Generating markdown report...");

  const screenshotPath = path.join(reportDir, "screenshot.png");
  const screenshotExists = fs.existsSync(screenshotPath);
  const screenshotRelative = screenshotExists ? "./screenshot.png" : undefined;

  const markdown = buildMarkdownReport(scraped, analysis, founderName, screenshotRelative);
  const reportPath = saveReport(reportDir, url, markdown);

  console.log(`  Report saved: ${reportPath}`);
  if (screenshotExists) {
    console.log(`  Screenshot:   ${screenshotPath}`);
  }
  console.log("");
  console.log("─────────────────────────────────────────────");
  console.log("  DONE");
  console.log(`  Open: ${reportPath}`);
  console.log("─────────────────────────────────────────────");
  console.log("");
}

// ─── CLI Definition ───────────────────────────────────────────────────────────

const program = new Command();

program
  .name("prospect")
  .description("Research a SaaS prospect — screenshot, scrape, and Claude AI analysis in one shot")
  .version("1.0.0")
  .requiredOption("-u, --url <url>", "Target website URL (e.g. https://example.com)")
  .option("-f, --founder <name>", "Founder or contact name for personalized scripts")
  .option(
    "-o, --output <dir>",
    "Output directory for reports",
    "./reports"
  )
  .addHelpText(
    "after",
    `
Examples:
  $ npx ts-node src/prospect.ts --url https://example.com --founder "Sarah"
  $ npx ts-node src/prospect.ts --url stripe.com
  $ npx ts-node src/prospect.ts -u https://linear.app -f "Karri" -o ./my-reports
`
  )
  .action(async (options: { url: string; founder?: string; output: string }) => {
    await run(options.url, options.founder, options.output);
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(`\nUnexpected error: ${err.message}`);
  process.exit(1);
});
