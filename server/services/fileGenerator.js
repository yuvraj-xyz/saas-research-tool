const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ExternalHyperlink,
  HeadingLevel,
  AlignmentType,
  BorderStyle
} = require('docx');
const PDFDocument = require('pdfkit');

const LINK_COLOR = '0563C1';

function joinDates(start, end) {
  const s = (start || '').trim();
  const e = (end || '').trim();
  if (s && e) return `${s} – ${e}`;
  return s || e || '';
}

// Tokenize a string with optional inline [text](url) markdown links.
function tokenize(text) {
  const tokens = [];
  if (!text) return tokens;
  const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|tel:[^\s)]+)\)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) tokens.push({ type: 'text', value: text.slice(last, m.index) });
    tokens.push({ type: 'link', value: m[1], url: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) tokens.push({ type: 'text', value: text.slice(last) });
  return tokens.length ? tokens : [{ type: 'text', value: text }];
}

// ---------- DOCX ----------

function runsForText(text, runOpts = {}) {
  const tokens = tokenize(text);
  const out = [];
  for (const t of tokens) {
    if (t.type === 'link') {
      out.push(
        new ExternalHyperlink({
          link: t.url,
          children: [
            new TextRun({
              text: t.value,
              color: LINK_COLOR,
              underline: {},
              ...runOpts
            })
          ]
        })
      );
    } else if (t.value) {
      out.push(new TextRun({ text: t.value, ...runOpts }));
    }
  }
  return out.length ? out : [new TextRun({ text: text || '', ...runOpts })];
}

function sectionHeading(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 80 },
    border: {
      bottom: { color: '333333', size: 6, space: 1, style: BorderStyle.SINGLE }
    },
    children: [
      new TextRun({ text: text.toUpperCase(), bold: true, size: 24, color: '222222' })
    ]
  });
}

function bullet(text) {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 60 },
    children: runsForText(text, { size: 22 })
  });
}

function plain(text, opts = {}) {
  return new Paragraph({
    spacing: { after: opts.after ?? 60 },
    alignment: opts.align || AlignmentType.LEFT,
    children: runsForText(text, { size: opts.size || 22, bold: !!opts.bold })
  });
}

function contactRuns(c = {}) {
  const items = [];
  if (c.email) {
    items.push({ text: c.email, url: c.email.startsWith('mailto:') ? c.email : `mailto:${c.email}` });
  }
  if (c.phone) {
    items.push({ text: c.phone, url: `tel:${c.phone.replace(/[^+\d]/g, '')}` });
  }
  if (c.location) items.push({ text: c.location });
  if (c.linkedin) items.push({ text: cleanDisplay(c.linkedin), url: ensureProtocol(c.linkedin) });
  if (c.github) items.push({ text: cleanDisplay(c.github), url: ensureProtocol(c.github) });
  if (c.website) items.push({ text: cleanDisplay(c.website), url: ensureProtocol(c.website) });

  const runs = [];
  items.forEach((it, i) => {
    if (i > 0) runs.push(new TextRun({ text: '  |  ', size: 20, color: '888888' }));
    if (it.url) {
      runs.push(
        new ExternalHyperlink({
          link: it.url,
          children: [new TextRun({ text: it.text, size: 20, color: LINK_COLOR, underline: {} })]
        })
      );
    } else {
      runs.push(new TextRun({ text: it.text, size: 20, color: '444444' }));
    }
  });
  return runs;
}

async function buildDocx(resume) {
  const children = [];

  if (resume.name) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 60 },
        children: [new TextRun({ text: resume.name, bold: true, size: 36 })]
      })
    );
  }

  const cRuns = contactRuns(resume.contact);
  if (cRuns.length) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 120 },
        children: cRuns
      })
    );
  }

  if (resume.summary) {
    children.push(sectionHeading('Professional Summary'));
    children.push(plain(resume.summary));
  }

  if (resume.skills?.length) {
    children.push(sectionHeading('Skills'));
    children.push(plain(resume.skills.join(' • ')));
  }

  if (resume.experience?.length) {
    children.push(sectionHeading('Experience'));
    resume.experience.forEach(job => {
      const titleLine = [job.title, job.company].filter(Boolean).join(' — ');
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 20 },
          children: [new TextRun({ text: titleLine, bold: true, size: 24 })]
        })
      );
      const meta = [job.location, joinDates(job.start, job.end)].filter(Boolean).join(' | ');
      if (meta) {
        children.push(
          new Paragraph({
            spacing: { after: 60 },
            children: [new TextRun({ text: meta, italics: true, size: 20, color: '555555' })]
          })
        );
      }
      (job.bullets || []).forEach(b => children.push(bullet(b)));
    });
  }

  if (resume.projects?.length) {
    children.push(sectionHeading('Projects'));
    resume.projects.forEach(p => {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 20 },
          children: runsForText(p.name, { bold: true, size: 24 })
        })
      );
      if (p.description) children.push(plain(p.description));
      (p.bullets || []).forEach(b => children.push(bullet(b)));
    });
  }

  if (resume.education?.length) {
    children.push(sectionHeading('Education'));
    resume.education.forEach(ed => {
      const head = [ed.degree, ed.institution].filter(Boolean).join(' — ');
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 20 },
          children: [new TextRun({ text: head, bold: true, size: 24 })]
        })
      );
      const meta = [ed.location, joinDates(ed.start, ed.end)].filter(Boolean).join(' | ');
      if (meta) {
        children.push(
          new Paragraph({
            spacing: { after: 60 },
            children: [new TextRun({ text: meta, italics: true, size: 20, color: '555555' })]
          })
        );
      }
      if (ed.details) children.push(plain(ed.details));
    });
  }

  if (resume.certifications?.length) {
    children.push(sectionHeading('Certifications'));
    resume.certifications.forEach(c => children.push(bullet(c)));
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: 'Calibri', size: 22 }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 }
          }
        },
        children
      }
    ]
  });

  return Packer.toBuffer(doc);
}

// ---------- PDF (pdfkit) ----------

function ensureProtocol(url) {
  if (!url) return '';
  if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
  return `https://${url}`;
}

function cleanDisplay(url) {
  return (url || '').replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

function writeRichText(doc, text, opts = {}) {
  const tokens = tokenize(text || '');
  if (!tokens.length) {
    doc.text('', opts);
    return;
  }
  const baseColor = opts.color || '#222';
  const baseFont = opts.bold ? 'Helvetica-Bold' : 'Helvetica';
  tokens.forEach((tok, i) => {
    const isLast = i === tokens.length - 1;
    const segOpts = { ...opts, continued: !isLast };
    delete segOpts.color;
    delete segOpts.bold;
    if (tok.type === 'link') {
      doc
        .font(baseFont)
        .fillColor('#0563C1')
        .text(tok.value, { ...segOpts, link: tok.url, underline: true });
    } else {
      doc
        .font(baseFont)
        .fillColor(baseColor)
        .text(tok.value, { ...segOpts, link: null, underline: false });
    }
  });
}

function buildPdf(resume) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margins: { top: 50, bottom: 50, left: 54, right: 54 }
    });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    if (resume.name) {
      doc
        .font('Helvetica-Bold')
        .fontSize(20)
        .fillColor('#111')
        .text(resume.name, { align: 'center' });
    }

    writeContactPdf(doc, resume.contact);
    doc.moveDown(0.4);

    const heading = (text) => {
      doc.moveDown(0.6);
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#222').text(text.toUpperCase());
      const y = doc.y + 2;
      doc
        .strokeColor('#333')
        .lineWidth(0.7)
        .moveTo(doc.page.margins.left, y)
        .lineTo(doc.page.width - doc.page.margins.right, y)
        .stroke();
      doc.moveDown(0.4);
    };
    const para = (text, opts = {}) => {
      doc.fontSize(opts.size || 10.5);
      writeRichText(doc, text, {
        bold: !!opts.bold,
        color: opts.color || '#222',
        align: opts.align || 'left'
      });
    };
    const bulletLine = (text) => {
      doc.fontSize(10.5);
      // bullet marker
      doc
        .font('Helvetica')
        .fillColor('#222')
        .text('• ', { indent: 10, continued: true, paragraphGap: 2, lineGap: 1 });
      writeRichText(doc, text, { color: '#222' });
    };

    if (resume.summary) {
      heading('Professional Summary');
      para(resume.summary);
    }

    if (resume.skills?.length) {
      heading('Skills');
      para(resume.skills.join(' • '));
    }

    if (resume.experience?.length) {
      heading('Experience');
      resume.experience.forEach((job, idx) => {
        if (idx > 0) doc.moveDown(0.4);
        para([job.title, job.company].filter(Boolean).join(' — '), { bold: true, size: 11 });
        const meta = [job.location, joinDates(job.start, job.end)].filter(Boolean).join(' | ');
        if (meta) para(meta, { color: '#555', size: 10 });
        doc.moveDown(0.15);
        (job.bullets || []).forEach(bulletLine);
      });
    }

    if (resume.projects?.length) {
      heading('Projects');
      resume.projects.forEach((p, idx) => {
        if (idx > 0) doc.moveDown(0.4);
        para(p.name, { bold: true, size: 11 });
        if (p.description) para(p.description);
        (p.bullets || []).forEach(bulletLine);
      });
    }

    if (resume.education?.length) {
      heading('Education');
      resume.education.forEach((ed, idx) => {
        if (idx > 0) doc.moveDown(0.4);
        para([ed.degree, ed.institution].filter(Boolean).join(' — '), { bold: true, size: 11 });
        const meta = [ed.location, joinDates(ed.start, ed.end)].filter(Boolean).join(' | ');
        if (meta) para(meta, { color: '#555', size: 10 });
        if (ed.details) para(ed.details);
      });
    }

    if (resume.certifications?.length) {
      heading('Certifications');
      resume.certifications.forEach(bulletLine);
    }

    doc.end();
  });
}

function writeContactPdf(doc, c = {}) {
  const items = [];
  if (c.email) items.push({ text: c.email, url: c.email.startsWith('mailto:') ? c.email : `mailto:${c.email}` });
  if (c.phone) items.push({ text: c.phone, url: `tel:${c.phone.replace(/[^+\d]/g, '')}` });
  if (c.location) items.push({ text: c.location });
  if (c.linkedin) items.push({ text: cleanDisplay(c.linkedin), url: ensureProtocol(c.linkedin) });
  if (c.github) items.push({ text: cleanDisplay(c.github), url: ensureProtocol(c.github) });
  if (c.website) items.push({ text: cleanDisplay(c.website), url: ensureProtocol(c.website) });
  if (!items.length) return;

  doc.moveDown(0.2);
  doc.font('Helvetica').fontSize(10);
  items.forEach((it, i) => {
    const isLast = i === items.length - 1;
    if (it.url) {
      doc
        .fillColor('#0563C1')
        .text(it.text, {
          continued: !isLast,
          link: it.url,
          underline: true,
          align: 'center'
        });
    } else {
      doc
        .fillColor('#444')
        .text(it.text, { continued: !isLast, link: null, underline: false, align: 'center' });
    }
    if (!isLast) {
      doc.fillColor('#888').text('  |  ', { continued: true, link: null, underline: false });
    }
  });
}

module.exports = { buildDocx, buildPdf };
