const Anthropic = require('@anthropic-ai/sdk');

const MODEL = 'claude-sonnet-4-20250514';

function getClient(apiKey) {
  const key = apiKey || process.env.ANTHROPIC_API_KEY;
  if (!key) {
    const err = new Error('Anthropic API key is required. Enter it in the setup screen.');
    err.status = 401;
    throw err;
  }
  return new Anthropic({ apiKey: key });
}

function extractJson(text) {
  if (!text) throw new Error('Empty response from Claude.');
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('Could not locate JSON object in Claude response.');
  }
  const json = candidate.slice(start, end + 1);
  return JSON.parse(json);
}

function formatLinks(links) {
  if (!Array.isArray(links) || !links.length) return '(no embedded hyperlinks found)';
  return links.map((l, i) => `${i + 1}. "${l.text}" → ${l.url}`).join('\n');
}

async function analyzeResume({ resumeText, jd, links = [], apiKey }) {
  const client = getClient(apiKey);

  const system = `You are an expert ATS (Applicant Tracking System) analyzer and senior technical recruiter.
You evaluate resumes against job descriptions with rigor and return ONLY valid JSON.
Never fabricate facts; only assess what is present.`;

  const user = `Analyze the RESUME against the JOB DESCRIPTION on these dimensions:
1. ATS compatibility (formatting hints inferable from text — columns, tables, graphics, fonts, headings)
2. Keyword match rate (hard skills, soft skills, tools, frameworks, certifications)
3. Job title alignment
4. Experience relevance (domains, scope, seniority, outcomes)
5. Education match
6. Missing keywords/phrases the JD emphasizes

Return ONLY a JSON object with this exact shape (no prose, no markdown):
{
  "old_ats_score": <integer 0-100>,
  "top_matches": [<string>, ...],
  "mismatches": [<string>, ...],
  "improvement_suggestions": [<string>, ...]
}

Guidelines:
- "top_matches": concrete things in the resume that align (skills, titles, achievements).
- "mismatches": missing keywords, weak alignments, formatting risks.
- "improvement_suggestions": specific, actionable rewrites or additions.
- Score harshly — most real resumes score 40-70. Reserve 90+ for near-perfect alignment.

=== JOB DESCRIPTION ===
${jd}

=== RESUME TEXT ===
${resumeText}

=== EMBEDDED HYPERLINKS (already present in resume) ===
${formatLinks(links)}`;

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 2000,
    system,
    messages: [{ role: 'user', content: user }]
  });

  const text = response.content
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('\n');

  const parsed = extractJson(text);

  return {
    old_ats_score: clampScore(parsed.old_ats_score),
    top_matches: toStringArray(parsed.top_matches),
    mismatches: toStringArray(parsed.mismatches),
    improvement_suggestions: toStringArray(parsed.improvement_suggestions)
  };
}

async function generateOptimizedResume({ resumeText, jd, mismatches, links = [], apiKey }) {
  const client = getClient(apiKey);

  const system = `You are an expert resume writer specializing in ATS-optimized resumes.
Your rewrites mirror the language of the target job description, surface missing keywords naturally,
and never fabricate experience. You return ONLY valid JSON in the requested schema.

LINK PRESERVATION (critical): The original resume contains embedded hyperlinks. You MUST preserve every one of them in the output:
- For personal/contact links (LinkedIn, GitHub, portfolio, personal website, email, phone), put the full URL into the appropriate "contact" field.
- For all OTHER in-content links (project links, publication links, "see live", company pages, certification verifications, etc.), embed them inline using markdown link syntax: [link text](https://url) directly inside the relevant string field (summary, bullet, project description, certification name, etc.).
- Never drop a link. Never invent a new link. Only use URLs from the provided HYPERLINKS list (or URLs already visible in the resume text).
- Keep the visible link text natural — usually the original anchor text, or a short descriptive phrase.`;

  const user = `Rewrite the RESUME to maximize ATS score (target 95+) for the JOB DESCRIPTION.

Rules:
- Naturally incorporate the MISSING KEYWORDS into existing experience bullets, summary, or skills.
- Reframe job titles and skills to mirror JD language where truthful.
- Make it ATS-friendly: single column, standard sections, no tables or graphics.
- Strong action verbs, quantified outcomes where the original implies them.
- TRUTHFUL: only expand, rephrase, or reorganize what is already in the resume. Do NOT invent jobs, degrees, certifications, dates, employers, or metrics.
- Keep candidate's real name, contact info, employers, dates, and degrees intact.
- PRESERVE EVERY HYPERLINK from the EMBEDDED HYPERLINKS list (see system instructions for placement rules).

Return ONLY a JSON object with this exact shape (no prose, no markdown fences around the JSON):
{
  "name": <string>,
  "contact": {
    "email": <string>,
    "phone": <string>,
    "location": <string>,
    "linkedin": <string — full URL>,
    "website": <string — full URL>,
    "github": <string — full URL>
  },
  "summary": <string — may contain inline [text](url) links>,
  "skills": [<string>, ...],
  "experience": [
    {
      "title": <string>,
      "company": <string>,
      "location": <string>,
      "start": <string>,
      "end": <string>,
      "bullets": [<string — may contain inline [text](url) links>, ...]
    }
  ],
  "education": [
    {
      "degree": <string>,
      "institution": <string>,
      "location": <string>,
      "start": <string>,
      "end": <string>,
      "details": <string — may contain inline [text](url) links>
    }
  ],
  "certifications": [<string — may contain inline [text](url) links>, ...],
  "projects": [
    {
      "name": <string>,
      "description": <string — may contain inline [text](url) links>,
      "bullets": [<string — may contain inline [text](url) links>, ...]
    }
  ],
  "new_ats_score": <integer 0-100>
}

Use empty strings or empty arrays for fields with no data — never omit a key.

=== JOB DESCRIPTION ===
${jd}

=== MISSING KEYWORDS / MISMATCHES ===
${(mismatches || []).map((m, i) => `${i + 1}. ${m}`).join('\n')}

=== EMBEDDED HYPERLINKS (must be preserved — every one) ===
${formatLinks(links)}

=== ORIGINAL RESUME TEXT ===
${resumeText}`;

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 4000,
    system,
    messages: [{ role: 'user', content: user }]
  });

  const text = response.content
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('\n');

  const parsed = extractJson(text);
  return normalizeResume(parsed);
}

function normalizeResume(r) {
  return {
    name: str(r.name),
    contact: {
      email: str(r.contact?.email),
      phone: str(r.contact?.phone),
      location: str(r.contact?.location),
      linkedin: str(r.contact?.linkedin),
      website: str(r.contact?.website),
      github: str(r.contact?.github)
    },
    summary: str(r.summary),
    skills: toStringArray(r.skills),
    experience: Array.isArray(r.experience)
      ? r.experience.map(e => ({
          title: str(e.title),
          company: str(e.company),
          location: str(e.location),
          start: str(e.start),
          end: str(e.end),
          bullets: toStringArray(e.bullets)
        }))
      : [],
    education: Array.isArray(r.education)
      ? r.education.map(e => ({
          degree: str(e.degree),
          institution: str(e.institution),
          location: str(e.location),
          start: str(e.start),
          end: str(e.end),
          details: str(e.details)
        }))
      : [],
    certifications: toStringArray(r.certifications),
    projects: Array.isArray(r.projects)
      ? r.projects.map(p => ({
          name: str(p.name),
          description: str(p.description),
          bullets: toStringArray(p.bullets)
        }))
      : [],
    new_ats_score: clampScore(r.new_ats_score)
  };
}

function str(v) {
  return v == null ? '' : String(v);
}

function toStringArray(v) {
  if (!Array.isArray(v)) return [];
  return v.filter(x => x != null).map(x => String(x).trim()).filter(Boolean);
}

function clampScore(n) {
  const num = Math.round(Number(n));
  if (Number.isNaN(num)) return 0;
  return Math.min(100, Math.max(0, num));
}

module.exports = { analyzeResume, generateOptimizedResume };
