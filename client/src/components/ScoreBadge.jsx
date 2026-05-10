export default function ScoreBadge({ score, label = 'ATS Score', size = 'md' }) {
  const dim = size === 'lg' ? 160 : 120;
  const stroke = size === 'lg' ? 14 : 10;
  const radius = (dim - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const safe = Math.max(0, Math.min(100, Number(score) || 0));
  const dash = circ * (1 - safe / 100);

  const tier = safe >= 85 ? 'good' : safe >= 65 ? 'mid' : 'low';
  const colors = {
    good: { ring: '#10b981', text: 'text-emerald-600', bg: 'bg-emerald-50', tag: 'Excellent' },
    mid: { ring: '#f59e0b', text: 'text-amber-600', bg: 'bg-amber-50', tag: 'Needs Work' },
    low: { ring: '#ef4444', text: 'text-red-600', bg: 'bg-red-50', tag: 'Poor' }
  }[tier];

  return (
    <div className={`flex flex-col items-center justify-center p-4 rounded-2xl ${colors.bg}`}>
      <div className="relative" style={{ width: dim, height: dim }}>
        <svg width={dim} height={dim} className="transform -rotate-90">
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={radius}
            stroke="#e5e7eb"
            strokeWidth={stroke}
            fill="none"
          />
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={radius}
            stroke={colors.ring}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dash}
            fill="none"
            style={{ transition: 'stroke-dashoffset 0.8s ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`text-3xl font-extrabold ${colors.text}`}>{safe}</span>
          <span className="text-xs text-slate-500 font-medium">/ 100</span>
        </div>
      </div>
      <div className="mt-3 text-center">
        <div className="text-sm font-semibold text-slate-700">{label}</div>
        <div className={`text-xs font-medium ${colors.text}`}>{colors.tag}</div>
      </div>
    </div>
  );
}
