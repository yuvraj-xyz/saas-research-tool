import { useState } from 'react';
import UploadForm from './components/UploadForm.jsx';
import AnalysisResults from './components/AnalysisResults.jsx';
import OptimizedResume from './components/OptimizedResume.jsx';
import { analyzeResume, generateResume } from './api.js';

const STEP = { UPLOAD: 'upload', ANALYSIS: 'analysis', RESUME: 'resume' };
const KEY_NAME = 'anthropic_api_key';

function ApiKeySetup({ onSave }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');

  function handleSave() {
    const trimmed = key.trim();
    if (!trimmed.startsWith('sk-ant-')) {
      setError('Key should start with sk-ant-');
      return;
    }
    localStorage.setItem(KEY_NAME, trimmed);
    onSave();
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="card p-8 w-full max-w-md">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-brand-500 text-white flex items-center justify-center font-bold text-lg">
            R
          </div>
          <div>
            <h1 className="font-bold text-slate-900">Job-Ready Resume Builder</h1>
            <p className="text-xs text-slate-500">Powered by Claude AI</p>
          </div>
        </div>

        <h2 className="text-lg font-bold text-slate-900 mb-1">Setup — Enter your Anthropic API Key</h2>
        <p className="text-sm text-slate-500 mb-6">
          Your key is stored locally in your browser only. Never sent to any server except Anthropic.
        </p>

        <label className="label">Anthropic API Key</label>
        <input
          type="password"
          className="input mb-2"
          placeholder="sk-ant-..."
          value={key}
          onChange={(e) => { setKey(e.target.value); setError(''); }}
          onKeyDown={(e) => e.key === 'Enter' && handleSave()}
          autoFocus
        />
        {error && <p className="text-xs text-red-600 mb-3">{error}</p>}

        <button onClick={handleSave} className="btn-primary w-full mt-4">
          Save &amp; Continue
        </button>

        <p className="text-xs text-slate-400 text-center mt-4">
          Get your API key at{' '}
          <a
            href="https://console.anthropic.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-600 underline hover:text-brand-700"
          >
            console.anthropic.com
          </a>
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const [hasKey, setHasKey] = useState(() => !!localStorage.getItem(KEY_NAME));
  const [showSetup, setShowSetup] = useState(() => !localStorage.getItem(KEY_NAME));

  const [step, setStep] = useState(STEP.UPLOAD);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const [resumeText, setResumeText] = useState('');
  const [jd, setJd] = useState('');
  const [links, setLinks] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [optimized, setOptimized] = useState(null);

  function handleKeySaved() {
    setHasKey(true);
    setShowSetup(false);
  }

  function clearKey() {
    localStorage.removeItem(KEY_NAME);
    setHasKey(false);
    setShowSetup(true);
    reset();
  }

  async function handleAnalyze({ file, jd }) {
    setLoading(true);
    setError('');
    try {
      const data = await analyzeResume({ file, jd });
      setResumeText(data.resumeText);
      setJd(data.jd);
      setLinks(data.links || []);
      setAnalysis(data.analysis);
      setStep(STEP.ANALYSIS);
    } catch (e) {
      setError(e.message || 'Analysis failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    setError('');
    try {
      const data = await generateResume({
        resumeText,
        jd,
        mismatches: analysis?.mismatches || [],
        links
      });
      setOptimized(data.resume);
      setStep(STEP.RESUME);
    } catch (e) {
      setError(e.message || 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  function reset() {
    setStep(STEP.UPLOAD);
    setResumeText('');
    setJd('');
    setLinks([]);
    setAnalysis(null);
    setOptimized(null);
    setError('');
  }

  if (showSetup) {
    return <ApiKeySetup onSave={handleKeySaved} />;
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-brand-500 text-white flex items-center justify-center font-bold">
              R
            </div>
            <div>
              <h1 className="font-bold text-slate-900 leading-tight">Job-Ready Resume Builder</h1>
              <p className="text-xs text-slate-500">ATS analysis & optimization powered by Claude</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Stepper current={step} />
            <button
              onClick={clearKey}
              className="text-xs text-slate-400 hover:text-slate-600 flex items-center gap-1"
              title="Change API Key"
            >
              ⚙ Change API Key
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {error && (
          <div className="mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </div>
        )}

        {step === STEP.UPLOAD && (
          <>
            <Hero />
            <UploadForm onSubmit={handleAnalyze} loading={loading} />
          </>
        )}

        {step === STEP.ANALYSIS && analysis && (
          <AnalysisResults
            analysis={analysis}
            onGenerate={handleGenerate}
            generating={generating}
            onReset={reset}
          />
        )}

        {step === STEP.RESUME && optimized && (
          <OptimizedResume
            resume={optimized}
            onBack={() => setStep(STEP.ANALYSIS)}
          />
        )}
      </main>

      <footer className="py-8 text-center text-xs text-slate-400">
        Built with React, Tailwind &amp; Claude Sonnet 4
      </footer>
    </div>
  );
}

function Hero() {
  return (
    <div className="text-center mb-8">
      <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
        Land more interviews with an ATS-optimized resume
      </h2>
      <p className="mt-2 text-slate-600 max-w-2xl mx-auto">
        Upload your resume and a job description. We'll score it, surface what's missing,
        and rewrite it to mirror the JD — without fabricating anything.
      </p>
    </div>
  );
}

function Stepper({ current }) {
  const steps = [
    { id: STEP.UPLOAD, label: 'Upload' },
    { id: STEP.ANALYSIS, label: 'Analyze' },
    { id: STEP.RESUME, label: 'Optimize' }
  ];
  const idx = steps.findIndex((s) => s.id === current);
  return (
    <ol className="hidden sm:flex items-center gap-2 text-xs font-medium">
      {steps.map((s, i) => (
        <li key={s.id} className="flex items-center gap-2">
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center font-bold ${
              i <= idx ? 'bg-brand-500 text-white' : 'bg-slate-200 text-slate-500'
            }`}
          >
            {i + 1}
          </span>
          <span className={i <= idx ? 'text-slate-900' : 'text-slate-400'}>{s.label}</span>
          {i < steps.length - 1 && <span className="text-slate-300">›</span>}
        </li>
      ))}
    </ol>
  );
}
