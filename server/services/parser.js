const path = require('path');
const mammoth = require('mammoth');
const pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');

async function extractResume(buffer, originalName) {
  const ext = path.extname(originalName || '').toLowerCase();
  if (ext === '.pdf') return extractPdf(buffer);
  if (ext === '.docx') return extractDocx(buffer);
  const err = new Error('Unsupported file type. Upload .pdf or .docx.');
  err.status = 400;
  throw err;
}

async function extractDocx(buffer) {
  const [rawResult, htmlResult] = await Promise.all([
    mammoth.extractRawText({ buffer }),
    mammoth.convertToHtml({ buffer })
  ]);
  const text = cleanText(rawResult.value);
  const links = extractLinksFromHtml(htmlResult.value);
  return { text, links };
}

function extractLinksFromHtml(html) {
  const links = [];
  const seen = new Set();
  const re = /<a\s+[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = decodeEntities(m[1].trim());
    const text = decodeEntities(m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
    if (!url) continue;
    const key = `${text}|${url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ text: text || url, url });
  }
  return links;
}

function decodeEntities(s) {
  return (s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

async function extractPdf(buffer) {
  const uint8 = new Uint8Array(buffer);
  const doc = await pdfjsLib.getDocument({
    data: uint8,
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true
  }).promise;

  let fullText = '';
  const links = [];
  const seen = new Set();

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const items = content.items;

    fullText += itemsToText(items) + '\n\n';

    const annotations = await page.getAnnotations();
    for (const ann of annotations) {
      if (ann.subtype !== 'Link') continue;
      const url = ann.url || ann.unsafeUrl || '';
      if (!url) continue;
      const text = textInsideRect(items, ann.rect) || url;
      const key = `${text}|${url}`;
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({ text, url });
    }
  }

  return { text: cleanText(fullText), links };
}

function itemsToText(items) {
  let out = '';
  let prevY = null;
  for (const it of items) {
    const y = it.transform?.[5];
    if (prevY !== null && y !== undefined && Math.abs(y - prevY) > 2) out += '\n';
    out += it.str;
    if (it.hasEOL) out += '\n';
    else if (!it.str.endsWith(' ')) out += ' ';
    prevY = y;
  }
  return out;
}

function textInsideRect(items, rect) {
  if (!rect || rect.length < 4) return '';
  const [x1, y1, x2, y2] = rect;
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  const bottom = Math.min(y1, y2);
  const top = Math.max(y1, y2);
  const inside = items.filter(it => {
    const x = it.transform?.[4];
    const y = it.transform?.[5];
    if (x === undefined || y === undefined) return false;
    const w = it.width || 0;
    const h = it.height || 0;
    return x + w >= left && x <= right && y + h >= bottom && y <= top;
  });
  return inside.map(it => it.str).join('').replace(/\s+/g, ' ').trim();
}

function cleanText(text) {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

module.exports = { extractResume };
