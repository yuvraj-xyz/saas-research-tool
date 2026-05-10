# SaaS Product Research Tool

Give it a SaaS URL, get a full research report for sales outreach or competitor analysis.

## How it works

1. **Scrape** — Puppeteer visits the URL, captures a screenshot, and extracts hero text, CTAs, and video embeds. Falls back to Cheerio if the site blocks headless browsers.
2. **Analyze** — The scraped content and screenshot are sent to Claude (`claude-sonnet-4-20250514`), which returns structured JSON: product summary, target audience, first-impression score, conversion gaps, and a personalised cold email + Loom script.
3. **Report** — The JSON is rendered into a markdown file saved to `reports/<domain>/`.

## Tech stack

- TypeScript · Node.js
- [Puppeteer](https://pptr.dev/) (scraping + screenshots)
- [Cheerio](https://cheerio.js.org/) (fallback HTML parsing)
- [Claude API](https://docs.anthropic.com/) — `claude-sonnet-4-20250514`
- Express (web UI server)

## Usage

### Setup

```bash
git clone https://github.com/yuvraj-xyz/saas-research-tool.git
cd saas-research-tool
npm install
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY
```

### Web UI

```bash
npm run serve
# Open http://localhost:3000
```

Enter your Anthropic API key in the key field (saved in your browser). Paste any SaaS URL and click Analyze.

### CLI

```bash
npx ts-node src/prospect.ts --url https://example.com --founder "Sarah"
npx ts-node src/prospect.ts --url stripe.com   # no founder name
```

Reports are saved to `reports/<domain>/<domain>-research.md`.

## Screenshot

[Add a screenshot of the web UI here]

---

Built by [Yuvraj](https://github.com/yuvraj-xyz)
