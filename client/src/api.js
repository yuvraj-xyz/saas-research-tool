const BASE = '/api';
const KEY_NAME = 'anthropic_api_key';

function getKey() {
  return localStorage.getItem(KEY_NAME) || '';
}

function authHeaders(extra = {}) {
  return { 'X-Anthropic-Key': getKey(), ...extra };
}

async function jsonOrThrow(res) {
  const ct = res.headers.get('content-type') || '';
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    if (ct.includes('application/json')) {
      const body = await res.json().catch(() => null);
      if (body?.error) msg = body.error;
    }
    throw new Error(msg);
  }
  return res.json();
}

export async function analyzeResume({ file, jd }) {
  const fd = new FormData();
  fd.append('resume', file);
  fd.append('jd', jd);
  const res = await fetch(`${BASE}/analyze`, {
    method: 'POST',
    headers: authHeaders(),
    body: fd
  });
  return jsonOrThrow(res);
}

export async function generateResume({ resumeText, jd, mismatches, links }) {
  const res = await fetch(`${BASE}/generate`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ resumeText, jd, mismatches, links })
  });
  return jsonOrThrow(res);
}

export async function downloadResume(format, resume) {
  const res = await fetch(`${BASE}/download/${format}`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ resume })
  });
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch (_) {}
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = (resume.name || 'resume').replace(/[^A-Za-z0-9-_ ]/g, '').replace(/\s+/g, '_');
  a.href = url;
  a.download = `${safe || 'resume'}_Optimized.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
