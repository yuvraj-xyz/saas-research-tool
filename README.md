# Job-Ready Resume Builder

AI-powered resume optimizer that rewrites your resume to target 95+ ATS 
score — without fabricating anything.

## What it does

1. **Analyze** — Upload your resume + paste a job description. 
   Get an ATS score (0–100), keyword matches, mismatches, and suggestions.
2. **Optimize** — One click rewrites your resume targeting 95+ ATS score, 
   preserving all your real experience and hyperlinks.
3. **Export** — Download as .docx (real hyperlinks) or .pdf (link annotations).

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | React 18 + Vite + Tailwind CSS |
| Backend | Node.js + Express |
| AI | Anthropic Claude (claude-sonnet-4-20250514) |
| PDF parsing | pdf-parse + pdfjs-dist |
| DOCX parsing | mammoth |
| DOCX export | docx npm library |
| PDF export | pdfkit |
| Uploads | multer |

## Setup

```bash
# 1. Clone
git clone https://github.com/yuvraj-xyz/job-ready-resume-builder
cd job-ready-resume-builder

# 2. Install dependencies
cd server && npm install
cd ../client && npm install

# 3. Add your API key (server only — optional if using UI setup)
cp server/.env.example server/.env
# Edit server/.env and add your Anthropic API key

# 4. Run
# Terminal 1:
cd server && node index.js

# Terminal 2:
cd client && npm run dev
```

Open http://localhost:5173 — you'll be prompted to enter your 
Anthropic API key on first load.

## API Keys Needed

| Key | Get it at |
|---|---|
| Anthropic API Key | console.anthropic.com |

No database. No auth. No payments. Fully stateless.

## Built by

Yuvraj — [acticio.com](https://acticio.com) · [LinkedIn](https://linkedin.com/in/YOUR_HANDLE)
