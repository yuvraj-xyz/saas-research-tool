import { useRef, useState } from 'react';

export default function UploadForm({ onSubmit, loading }) {
  const [jd, setJd] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  function handleFile(f) {
    if (!f) return;
    const name = f.name.toLowerCase();
    if (!name.endsWith('.pdf') && !name.endsWith('.docx')) {
      setError('Only .pdf or .docx files are accepted.');
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setError('File too large (max 10 MB).');
      return;
    }
    setError('');
    setFile(f);
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!file) return setError('Please upload your resume.');
    if (!jd.trim()) return setError('Please paste the job description.');
    setError('');
    onSubmit({ file, jd: jd.trim() });
  }

  return (
    <form onSubmit={handleSubmit} className="card p-6 sm:p-8">
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <label className="label">Job Description</label>
          <textarea
            className="textarea h-72 resize-none"
            placeholder="Paste the full job description here…"
            value={jd}
            onChange={(e) => setJd(e.target.value)}
          />
          <p className="mt-2 text-xs text-slate-500">
            Tip: include the responsibilities, requirements, and preferred skills sections.
          </p>
        </div>

        <div>
          <label className="label">Your Resume</label>
          <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className="h-72 border-2 border-dashed border-slate-300 rounded-lg flex flex-col items-center justify-center text-center px-6 cursor-pointer hover:border-brand-500 hover:bg-brand-50/40 transition"
          >
            <svg className="w-10 h-10 text-slate-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M7 16a4 4 0 01-.88-7.9 5 5 0 019.71-1.06A4 4 0 0117 16M12 12v9m0 0l-3-3m3 3l3-3" />
            </svg>
            {file ? (
              <>
                <div className="text-sm font-semibold text-slate-800">{file.name}</div>
                <div className="text-xs text-slate-500 mt-1">
                  {(file.size / 1024).toFixed(1)} KB · click to change
                </div>
              </>
            ) : (
              <>
                <div className="text-sm font-semibold text-slate-700">
                  Drop your resume or click to browse
                </div>
                <div className="text-xs text-slate-500 mt-1">.pdf or .docx · max 10 MB</div>
              </>
            )}
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
          {error}
        </div>
      )}

      <div className="mt-6 flex items-center justify-end gap-3">
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? (
            <>
              <Spinner /> Analyzing…
            </>
          ) : (
            <>Analyze Resume</>
          )}
        </button>
      </div>
    </form>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
