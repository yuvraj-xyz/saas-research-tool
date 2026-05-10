import { useState } from 'react';
import ScoreBadge from './ScoreBadge.jsx';
import { downloadResume } from '../api.js';

const LINK_RE = /\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|tel:[^\s)]+)\)/g;

function RichText({ text }) {
  if (!text) return null;
  const parts = [];
  let last = 0;
  let m;
  LINK_RE.lastIndex = 0;
  while ((m = LINK_RE.exec(text)) !== null) {
    if (m.index > last) parts.push({ type: 'text', value: text.slice(last, m.index) });
    parts.push({ type: 'link', value: m[1], url: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });
  if (!parts.length) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) =>
        p.type === 'link' ? (
          <a
            key={i}
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-600 underline hover:text-brand-700"
          >
            {p.value}
          </a>
        ) : (
          <span key={i}>{p.value}</span>
        )
      )}
    </>
  );
}

function ensureProtocol(url) {
  if (!url) return '';
  if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
  return `https://${url}`;
}
function cleanDisplay(url) {
  return (url || '').replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

function ContactLine({ contact = {} }) {
  const items = [];
  if (contact.email) {
    items.push({
      text: contact.email,
      url: contact.email.startsWith('mailto:') ? contact.email : `mailto:${contact.email}`
    });
  }
  if (contact.phone) {
    items.push({ text: contact.phone, url: `tel:${contact.phone.replace(/[^+\d]/g, '')}` });
  }
  if (contact.location) items.push({ text: contact.location });
  if (contact.linkedin) items.push({ text: cleanDisplay(contact.linkedin), url: ensureProtocol(contact.linkedin) });
  if (contact.github) items.push({ text: cleanDisplay(contact.github), url: ensureProtocol(contact.github) });
  if (contact.website) items.push({ text: cleanDisplay(contact.website), url: ensureProtocol(contact.website) });

  if (!items.length) return null;
  return (
    <div className="text-xs text-slate-500 mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-3">
          {it.url ? (
            <a
              href={it.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-600 underline hover:text-brand-700"
            >
              {it.text}
            </a>
          ) : (
            <span>{it.text}</span>
          )}
          {i < items.length - 1 && <span className="text-slate-300">|</span>}
        </span>
      ))}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="mb-6">
      <h3 className="text-xs font-bold tracking-widest text-slate-500 uppercase border-b border-slate-200 pb-1 mb-2">
        {title}
      </h3>
      <div className="text-sm text-slate-800 leading-relaxed">{children}</div>
    </section>
  );
}

function dateRange(s, e) {
  const a = (s || '').trim();
  const b = (e || '').trim();
  if (a && b) return `${a} – ${b}`;
  return a || b || '';
}

export default function OptimizedResume({ resume, onBack }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function dl(fmt) {
    try {
      setBusy(fmt);
      setError('');
      await downloadResume(fmt, resume);
    } catch (e) {
      setError(e.message || 'Download failed.');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="space-y-6">
      <div className="card p-6 sm:p-8 flex flex-col md:flex-row items-center md:items-stretch gap-6">
        <ScoreBadge score={resume.new_ats_score} label="New ATS Score" size="lg" />
        <div className="flex-1">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Optimized Resume Ready</h2>
          <p className="text-slate-600 mt-1">
            Rewritten to mirror the JD's language with missing keywords surfaced naturally.
            Single-column, ATS-friendly layout, no tables or graphics. Embedded hyperlinks preserved.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={() => dl('docx')} disabled={!!busy} className="btn-primary">
              {busy === 'docx' ? 'Preparing .docx…' : '⬇ Download .DOCX'}
            </button>
            <button onClick={() => dl('pdf')} disabled={!!busy} className="btn-primary">
              {busy === 'pdf' ? 'Preparing .pdf…' : '⬇ Download .PDF'}
            </button>
            <button onClick={onBack} className="btn-ghost" disabled={!!busy}>
              Back to Analysis
            </button>
          </div>
          {error && (
            <div className="mt-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2">
              {error}
            </div>
          )}
        </div>
      </div>

      <div className="card p-8 sm:p-10 max-w-3xl mx-auto">
        <header className="text-center mb-6">
          <h1 className="text-2xl font-extrabold text-slate-900">{resume.name || 'Your Name'}</h1>
          <ContactLine contact={resume.contact} />
        </header>

        {resume.summary && (
          <Section title="Professional Summary">
            <RichText text={resume.summary} />
          </Section>
        )}

        {resume.skills?.length > 0 && (
          <Section title="Skills">
            <div className="flex flex-wrap gap-1.5">
              {resume.skills.map((s, i) => (
                <span
                  key={i}
                  className="text-xs bg-slate-100 text-slate-700 rounded px-2 py-0.5"
                >
                  {s}
                </span>
              ))}
            </div>
          </Section>
        )}

        {resume.experience?.length > 0 && (
          <Section title="Experience">
            {resume.experience.map((job, i) => (
              <div key={i} className="mb-4 last:mb-0">
                <div className="flex flex-wrap justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    {[job.title, job.company].filter(Boolean).join(' — ')}
                  </div>
                  <div className="text-xs text-slate-500">
                    {[job.location, dateRange(job.start, job.end)].filter(Boolean).join(' | ')}
                  </div>
                </div>
                {job.bullets?.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 space-y-1">
                    {job.bullets.map((b, j) => (
                      <li key={j}>
                        <RichText text={b} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </Section>
        )}

        {resume.projects?.length > 0 && (
          <Section title="Projects">
            {resume.projects.map((p, i) => (
              <div key={i} className="mb-4 last:mb-0">
                <div className="font-semibold text-slate-900">
                  <RichText text={p.name} />
                </div>
                {p.description && (
                  <div>
                    <RichText text={p.description} />
                  </div>
                )}
                {p.bullets?.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 space-y-1">
                    {p.bullets.map((b, j) => (
                      <li key={j}>
                        <RichText text={b} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </Section>
        )}

        {resume.education?.length > 0 && (
          <Section title="Education">
            {resume.education.map((ed, i) => (
              <div key={i} className="mb-3 last:mb-0">
                <div className="flex flex-wrap justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    {[ed.degree, ed.institution].filter(Boolean).join(' — ')}
                  </div>
                  <div className="text-xs text-slate-500">
                    {[ed.location, dateRange(ed.start, ed.end)].filter(Boolean).join(' | ')}
                  </div>
                </div>
                {ed.details && (
                  <div className="text-slate-700">
                    <RichText text={ed.details} />
                  </div>
                )}
              </div>
            ))}
          </Section>
        )}

        {resume.certifications?.length > 0 && (
          <Section title="Certifications">
            <ul className="list-disc pl-5 space-y-1">
              {resume.certifications.map((c, i) => (
                <li key={i}>
                  <RichText text={c} />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}
