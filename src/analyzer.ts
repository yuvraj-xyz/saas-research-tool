import Anthropic from "@anthropic-ai/sdk";
import type { ScrapedData } from "./scraper";

export interface AnalysisResult {
  product_summary: string;
  target_audience: string;
  first_impression_score: number;
  has_explainer_video: {
    present: boolean;
    location: "hero" | "footer" | "body" | "missing";
    details: string;
  };
  conversion_gaps: string[];
  motion_design_cta: string;
  loom_script_opener: string;
  cold_email: {
    subject: string;
    body: string;
  };
}

function buildSystemPrompt(): string {
  return `You are a SaaS conversion consultant who specializes in first-impression analysis and motion design ROI.

You've spent years auditing landing pages for early-stage and growth-stage SaaS companies. You know exactly what causes visitors to bounce in the first 10 seconds — unclear value props, buried CTAs, missing social proof, no product demo.

Your job today: analyze this SaaS landing page screenshot and extracted copy with the sharp, direct eye of a conversion expert. Be brutally honest. If the site is already excellent, say so. If it's a mess, say so clearly and specifically — no fluff, no diplomatic hedging.

You will return ONLY valid JSON — no markdown fences, no commentary before or after, just the raw JSON object.`;
}

function buildUserPrompt(data: ScrapedData, founderName?: string): string {
  const founderRef = founderName ? `The founder/contact name is: ${founderName}` : "No founder name was provided.";

  const videoStatus =
    data.videoEmbeds.length > 0
      ? data.videoEmbeds
          .map((v) => `${v.type} embed (${v.location})`)
          .join(", ")
      : data.hasVideoTag
      ? "Native <video> tag present"
      : "No video embeds detected";

  const ctaList =
    data.ctaText.length > 0
      ? data.ctaText.map((c) => `"${c}"`).join(", ")
      : "None detected";

  return `Analyze this SaaS landing page and return a JSON object matching the exact schema below.

---
PAGE CONTEXT
---
URL: ${data.url}
Page Title: ${data.pageTitle || "Not found"}
${founderRef}
Scrape method: ${data.scrapedWithPuppeteer ? "Puppeteer (full browser render)" : "Fetch + HTML parse (no screenshot available — site may have blocked headless browsers)"}

---
HERO TEXT
---
${data.heroText || "Could not extract hero text."}

---
CTA BUTTONS DETECTED
---
${ctaList}

---
VIDEO EMBEDS
---
${videoStatus}

---
BODY TEXT (first 2500 chars)
---
${data.bodyText.slice(0, 2500)}

---
SCHEMA TO RETURN
---
{
  "product_summary": "2 sentences, plain English a 10-year-old understands — what does this product do?",
  "target_audience": "Who is this clearly built for? Be specific. If it's ambiguous, say so.",
  "first_impression_score": <integer 1-10 — can a first-time visitor understand the product within 10-20 seconds?>,
  "has_explainer_video": {
    "present": <true|false>,
    "location": <"hero" | "footer" | "body" | "missing">,
    "details": "One sentence on what you found or didn't find."
  },
  "conversion_gaps": [
    "Gap 1 — be specific (name the section, quote the weak copy, name the missing element)",
    "Gap 2",
    "Gap 3",
    "Gap 4 (optional)",
    "Gap 5 (optional)"
  ],
  "motion_design_cta": "A 1-2 sentence bridge line that connects the conversion gaps above to the value of a SaaS explainer video or product demo. Tone: insight-driven, not salesy. Example: 'This is exactly where a 60-second product demo could do the heavy lifting — showing the setup flow instead of describing it.' Tailor it to what this specific site is missing.",
  "loom_script_opener": "A 4-6 sentence Loom script opener. Tone: sharp, direct, peer-to-peer — NOT salesy. Reference something specific from their site (a headline, a CTA, a missing element). ${founderName ? `Start with: 'Hey ${founderName}, I was on your site...'` : "Start with 'Hey, I was on your site...' (no name)"} End with a transition into: 'so let me show you what I mean by pulling up the homepage...'",
  "cold_email": {
    "subject": "Under 10 words. MUST contain the company/product name. NO parentheses. NO brackets. The word 'Your' is BANNED. GOOD: 'Menutize's homepage is leaking signups' or '6figr's hero buries the best part'. BAD: 'Your homepage (missing one thing)'. BAD: 'Missing piece on your site'.",
    "body": "110-130 words. STRICT FORMAT RULES: ${founderName ? `Line 1 MUST be exactly 'Hey ${founderName},' — not '${founderName},' alone, not 'Dear ${founderName},'. The word Hey or Hi MUST appear before the name.` : "Line 1: 'Hey,' — no name."} Pick EXACTLY 2 of the most painful conversion gaps above and reference each with specifics from the site (quote headlines, name sections). Explain why each gap costs signups. End with ONE soft CTA sentence (reply or book a call). FINAL LINE MUST be the CTA. DO NOT add ANY sign-off after the CTA. No 'Best,', no 'Cheers,', no '[Your name]', no '[Name]', no signature block. The email literally ends mid-conversation at the CTA question. If you add a sign-off, the output is WRONG."
  }
}

${data.screenshotBase64 ? "The screenshot of the homepage is attached. Use it as your primary visual reference." : "No screenshot available — rely on the extracted text for your analysis."}

Return ONLY the JSON. Nothing else.`;
}

function extractCompanyName(url: string): string {
  try {
    const { hostname } = new URL(url);
    // Remove www. and TLD, capitalize first letter
    const name = hostname.replace(/^www\./, "").split(".")[0];
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return "";
  }
}

function fixColdEmail(
  email: { subject: string; body: string },
  url: string,
  founderName?: string
): { subject: string; body: string } {
  let { subject, body } = email;
  const company = extractCompanyName(url);

  // --- FIX SUBJECT ---
  // Remove parenthetical asides: "(missing one thing)", "(here's why)", etc.
  subject = subject.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  // Remove bracketed asides: "[missing one thing]"
  subject = subject.replace(/\s*\[[^\]]*\]\s*/g, " ").trim();
  // Replace "Your" with company name if possible
  if (company && /\bYour\b/i.test(subject)) {
    subject = subject.replace(/\bYour\b/i, company + "'s");
  }
  // If subject still doesn't contain company name, prepend it
  if (company && !subject.toLowerCase().includes(company.toLowerCase())) {
    subject = company + "'s " + subject.charAt(0).toLowerCase() + subject.slice(1);
  }

  // --- FIX BODY GREETING ---
  const lines = body.split("\n");
  if (founderName) {
    // Find index of first non-empty line
    let idx = 0;
    while (idx < lines.length && lines[idx].trim() === "") idx++;

    if (idx < lines.length) {
      const firstLine = lines[idx].trim();
      const greetingPattern = /^(Hey|Hi|Hello)\b/i;
      const escapedName = founderName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      if (!greetingPattern.test(firstLine)) {
        // Any first line without a proper greeting gets replaced with "Hey <Name>,"
        // This covers: "eric,", "Eric,", "Dear Eric,", or even an opening sentence
        const nameOnlyPattern = new RegExp("^" + escapedName + "\\s*[,!:]?\\s*$", "i");
        const dearPattern = new RegExp("^(Dear|Greetings)\\s+" + escapedName + "\\s*[,!:]?\\s*$", "i");
        if (nameOnlyPattern.test(firstLine) || dearPattern.test(firstLine)) {
          lines[idx] = "Hey " + founderName + ",";
        } else {
          // First line is something else entirely — prepend greeting as a new line
          lines.splice(idx, 0, "Hey " + founderName + ",", "");
        }
      }
    }
  }

  // --- FIX SIGN-OFF ---
  // Remove trailing sign-off lines: "Best,", "Cheers,", "[Your name]", "[Name]", signatures
  while (lines.length > 0) {
    const last = lines[lines.length - 1].trim();
    if (
      last === "" ||
      /^(Best|Cheers|Regards|Warm regards|Thanks|Thank you|Sincerely|All the best)[,.]?\s*$/i.test(last) ||
      /^\[.*\]$/.test(last) ||
      /^[-—]\s*.+$/.test(last) ||
      /^(Your name|Name|Signature)$/i.test(last)
    ) {
      lines.pop();
    } else {
      break;
    }
  }

  body = lines.join("\n").trim();

  return { subject, body };
}

export async function analyze(
  data: ScrapedData,
  founderName?: string,
  apiKeyOverride?: string
): Promise<AnalysisResult> {
  const apiKey = apiKeyOverride || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Add it to your .env file or provide it via the web UI."
    );
  }

  const client = new Anthropic({ apiKey });

  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt(data, founderName);

  // Build the message content — include screenshot if available
  const messageContent: Anthropic.MessageParam["content"] = [];

  if (data.screenshotBase64) {
    messageContent.push({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/png",
        data: data.screenshotBase64,
      },
    });
  }

  messageContent.push({ type: "text", text: userPrompt });

  console.log("  Sending to Claude for analysis...");

  let response;
  try {
    response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 2048,
      system: systemPrompt,
      messages: [{ role: "user", content: messageContent }],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Claude rejected the image (size or other) — retry text-only
    if (data.screenshotBase64 && /image|pixels|dimensions/i.test(msg)) {
      console.warn("  [analyze] Image rejected by Claude — retrying text-only");
      response = await client.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2048,
        system: systemPrompt,
        messages: [{ role: "user", content: [{ type: "text", text: userPrompt }] }],
      });
    } else {
      throw err;
    }
  }

  const rawText =
    response.content[0].type === "text" ? response.content[0].text : "";

  // Strip any accidental markdown fences Claude might add
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: AnalysisResult;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error(
      `Claude returned invalid JSON. Raw response:\n${rawText.slice(0, 500)}`
    );
  }

  // Validate required fields exist
  const required: (keyof AnalysisResult)[] = [
    "product_summary",
    "target_audience",
    "first_impression_score",
    "has_explainer_video",
    "conversion_gaps",
    "motion_design_cta",
    "loom_script_opener",
    "cold_email",
  ];
  for (const field of required) {
    if (!(field in parsed)) {
      throw new Error(`Claude response missing required field: "${field}"`);
    }
  }

  // Post-process cold email to fix common Claude non-compliance
  parsed.cold_email = fixColdEmail(parsed.cold_email, data.url, founderName);

  return parsed;
}
