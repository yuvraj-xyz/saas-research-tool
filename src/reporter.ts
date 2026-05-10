import * as fs from "fs";
import * as path from "path";
import type { ScrapedData } from "./scraper";
import type { AnalysisResult } from "./analyzer";

function scoreBar(score: number): string {
  const filled = Math.round(score);
  const empty = 10 - filled;
  return "█".repeat(filled) + "░".repeat(empty) + ` ${score}/10`;
}

function formatVideoStatus(result: AnalysisResult): string {
  const { has_explainer_video } = result;
  const icon = has_explainer_video.present ? "✅" : "❌";
  const location =
    has_explainer_video.location === "missing"
      ? "Not found"
      : `Found in **${has_explainer_video.location}**`;
  return `${icon} ${location} — ${has_explainer_video.details}`;
}

function formatConversionGaps(gaps: string[]): string {
  return gaps.map((gap, i) => `${i + 1}. ${gap}`).join("\n");
}

function slugifyDomain(url: string): string {
  try {
    const { hostname } = new URL(url);
    return hostname.replace(/^www\./, "").replace(/[^a-z0-9]/gi, "-");
  } catch {
    return "prospect";
  }
}

export function buildMarkdownReport(
  data: ScrapedData,
  result: AnalysisResult,
  founderName?: string,
  screenshotRelativePath?: string
): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeStr = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const domain = slugifyDomain(data.url);
  const founderLabel = founderName ? `**${founderName}**` : "*(name not provided)*";
  const scrapeNote = data.scrapedWithPuppeteer
    ? "Full browser render (Puppeteer)"
    : "HTML parse fallback (Puppeteer blocked — no screenshot)";

  const lines: string[] = [
    `# Prospect Research Report`,
    ``,
    `> **Site:** [${data.url}](${data.url})`,
    `> **Contact:** ${founderLabel}`,
    `> **Generated:** ${dateStr} at ${timeStr}`,
    `> **Scrape method:** ${scrapeNote}`,
    ``,
    `---`,
    ``,
    `## 1. Product Summary`,
    ``,
    result.product_summary,
    ``,
    `---`,
    ``,
    `## 2. Target Audience`,
    ``,
    result.target_audience,
    ``,
    `---`,
    ``,
    `## 3. First Impression Score`,
    ``,
    `\`\`\``,
    scoreBar(result.first_impression_score),
    `\`\`\``,
    ``,
    `*Can a first-time visitor understand what this product does within 10–20 seconds?*`,
    ``,
    `---`,
    ``,
    `## 4. Explainer Video`,
    ``,
    formatVideoStatus(result),
    ``,
    `---`,
    ``,
    `## 5. Conversion Gaps`,
    ``,
    formatConversionGaps(result.conversion_gaps),
    ``,
    `---`,
    ``,
    `## 6. The Motion Design Opportunity`,
    ``,
    `> ${result.motion_design_cta}`,
    ``,
    `---`,
    ``,
    `## 7. Loom Script Opener`,
    ``,
    `> ${result.loom_script_opener.split("\n").join("\n> ")}`,
    ``,
    `---`,
    ``,
    `## 8. Cold Email`,
    ``,
    `**Subject:** ${result.cold_email.subject}`,
    ``,
    `---`,
    ``,
    result.cold_email.body,
    ``,
    `---`,
    ``,
  ];

  if (screenshotRelativePath) {
    lines.push(`## Screenshot`, ``);
    lines.push(`![Homepage screenshot](${screenshotRelativePath})`, ``);
    lines.push(`---`, ``);
  }

  lines.push(
    `## Raw Scrape Data`,
    ``,
    `<details>`,
    `<summary>Click to expand raw extracted data</summary>`,
    ``,
    `**Page Title:** ${data.pageTitle || "N/A"}`,
    ``,
    `**Detected CTAs:**`,
    data.ctaText.length > 0
      ? data.ctaText.map((c) => `- "${c}"`).join("\n")
      : "- None detected",
    ``,
    `**Video Tags/Embeds:**`,
    data.videoEmbeds.length > 0
      ? data.videoEmbeds.map((v) => `- \`${v.type}\` in ${v.location}: ${v.src}`).join("\n")
      : data.hasVideoTag
      ? "- Native `<video>` tag detected"
      : "- None detected",
    ``,
    `</details>`,
    ``
  );

  return lines.join("\n");
}

export function saveReport(
  outputDir: string,
  url: string,
  markdown: string
): string {
  const slug = slugifyDomain(url);
  const filename = `${slug}-research.md`;
  const filepath = path.join(outputDir, filename);
  fs.writeFileSync(filepath, markdown, "utf-8");
  return filepath;
}
