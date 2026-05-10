# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Type-check without emitting
npx tsc --noEmit

# Compile to dist/
npm run build

# Run CLI directly (no compile step)
npx ts-node src/prospect.ts --url https://example.com --founder "Sarah"
npx ts-node src/prospect.ts --url stripe.com            # no founder name
npx ts-node src/prospect.ts -u https://linear.app -f "Karri" -o ./my-reports

# Run web UI (development)
npm run serve                  # ts-node src/server.ts → http://localhost:3000

# Run web UI (production — compile first)
npm run serve:prod
```

`ANTHROPIC_API_KEY` must be set in `.env` (see `.env.example`) before running either mode.

## Architecture

The pipeline is linear: **scrape → analyze → report**. Two entry points share the same three core modules.

```
src/
  prospect.ts   CLI entry (Commander.js) — validates URL, orchestrates the 3 steps, prints progress
  server.ts     Web entry (Express) — wraps the same 3 steps behind a GET /api/analyze SSE endpoint
  scraper.ts    Puppeteer (primary) + fetch+cheerio (fallback) — returns ScrapedData
  analyzer.ts   Anthropic SDK call — sends screenshot + text to Claude, returns AnalysisResult JSON
  reporter.ts   Builds the markdown string and writes <domain>-research.md to disk

public/
  index.html    Single-file web UI — vanilla JS, no framework, SSE client
```

### Data flow

1. **`scrape(url, outputDir)`** — tries Puppeteer first; on any failure falls back to `scrapeWithFetch`. Returns `ScrapedData` (hero text, CTA strings, video embeds, `screenshotBase64 | null`, `scrapedWithPuppeteer` flag).

2. **`analyze(scrapedData, founderName?)`** — builds a system prompt establishing Claude as a "SaaS conversion consultant", then a user prompt containing the extracted text + video info + (if available) the screenshot as a base64 image block. Calls `claude-sonnet-4-20250514` with `max_tokens: 2048`. Expects raw JSON back (no fences); strips accidental fences then validates all 7 required keys before returning `AnalysisResult`.

3. **`buildMarkdownReport(scraped, analysis, founderName?, screenshotPath?)`** — assembles the `.md` string. `saveReport()` writes it to `reports/<domain>/<domain>-research.md`.

### Web UI specifics

- The SSE endpoint (`GET /api/analyze?url=...&founder=...`) streams three named event types: `step` (progress), `result` (final payload), `error`. A 15-second heartbeat comment keeps the connection alive through Puppeteer's long load times.
- Screenshots are copied from `reports/<domain>/screenshot.png` → `public/screenshots/<sessionId>.png` so Express can serve them statically at `/screenshots/<sessionId>.png`.
- The client receives the full markdown string in the `result` event and triggers a Blob download client-side — no separate download endpoint needed.

### Claude prompt contract

The user prompt instructs Claude to return **only raw JSON** matching `AnalysisResult`. The schema is embedded verbatim in the prompt. If `founderName` is absent, the Loom script starts with `"Hey, I was on your site..."` — never insert a placeholder name. The system prompt never changes; only the user prompt varies per request.

### Scraper fallback behaviour

`scrapeWithPuppeteer` saves `screenshot.png` to `outputDir`, reads it back as base64, and returns it on `ScrapedData`. `scrapeWithFetch` always returns `screenshotBase64: null` and `scrapedWithPuppeteer: false`. The analyzer checks this flag and omits the image block from the Claude message when no screenshot is available.

### Output locations

| Artefact | Path |
|---|---|
| Report (CLI) | `reports/<domain>/<domain>-research.md` |
| Screenshot (CLI) | `reports/<domain>/screenshot.png` |
| Report (web) | `reports/<domain>/<domain>-research.md` |
| Screenshot (web, served) | `public/screenshots/<sessionId>.png` |

`reports/` and `public/screenshots/` are git-ignored.
