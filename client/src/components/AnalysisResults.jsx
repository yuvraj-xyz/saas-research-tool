import ScoreBadge from './ScoreBadge.jsx';

function ListCard({ title, items, tone = 'neutral', icon }) {
  const tones = {
    green: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    red: 'bg-red-50 border-red-200 text-red-900',
    blue: 'bg-blue-50 border-blue-200 text-blue-900'
  };
  const dot = {
    green: 'bg-emerald-500',
    red: 'bg-red-500',
    blue: 'bg-blue-500'
  };
  return (
    <div className={`card p-5 border ${tones[tone] || ''}`}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-lg">{icon}</span>
        <h3 className="font-semibold text-slate-900">{title}</h3>
        <span className="ml-auto text-xs font-medium text-slate-500">{items?.length || 0}</span>
      </div>
      {items?.length ? (
        <ul className="space-y-2">
          {items.map((it, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-slate-800">
              <span className={`mt-1.5 w-1.5 h-1.5 rounded-full flex-none ${dot[tone] || 'bg-slate-400'}`} />
              <span>{it}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">Nothing here.</p>
      )}
    </div>
  );
}

export default function AnalysisResults({
  analysis,
  onGenerate,
  generating,
  onReset
}) {
  return (
    <div className="space-y-6">
      <div className="card p-6 sm:p-8 flex flex-col md:flex-row gap-6 items-center md:items-stretch">
        <ScoreBadge score={analysis.old_ats_score} label="Old ATS Score" size="lg" />
        <div className="flex-1">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Resume Analysis</h2>
          <p className="text-slate-600 mt-1">
            We analyzed your resume against the job description for ATS compatibility,
            keyword match, and overall alignment.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={onGenerate}
              className="btn-primary"
              disabled={generating}
            >
              {generating ? 'Generating Optimized Resume…' : 'Generate Optimized Resume →'}
            </button>
            <button onClick={onReset} className="btn-ghost" disabled={generating}>
              Start Over
            </button>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <ListCard
          title="Top Matches"
          items={analysis.top_matches}
          tone="green"
          icon="✅"
        />
        <ListCard
          title="Mismatches & Missing Keywords"
          items={analysis.mismatches}
          tone="red"
          icon="❌"
        />
      </div>

      {analysis.improvement_suggestions?.length > 0 && (
        <ListCard
          title="Improvement Suggestions"
          items={analysis.improvement_suggestions}
          tone="blue"
          icon="💡"
        />
      )}
    </div>
  );
}
