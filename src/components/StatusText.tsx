export function StatusText({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  let tone = 'text-slate-600';
  if (
    [
      'active',
      'approved',
      'confirmed',
      'completed',
      'resolved',
      'sent',
      'checked_in',
      'high',
    ].includes(normalized)
  ) {
    tone = 'text-emerald-700';
  } else if (
    [
      'pending',
      'pending_approval',
      'pending_verification',
      'needs_review',
      'draft_ready',
      'drafted',
      'scheduled',
      'rescheduled',
      'medium',
    ].includes(normalized)
  ) {
    tone = 'text-amber-700';
  } else if (
    ['rejected', 'cancelled', 'escalated', 'open', 'low', 'inactive'].includes(normalized)
  ) {
    if (normalized === 'open' || normalized === 'inactive') tone = 'text-slate-600';
    else if (normalized === 'low') tone = 'text-slate-600';
    else tone = 'text-red-700';
  }

  const label = value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return <span className={`text-xs font-medium whitespace-nowrap ${tone}`}>{label}</span>;
}

export function RiskText({ level }: { level: 'low' | 'medium' | 'high' }) {
  const tone =
    level === 'high'
      ? 'text-red-700'
      : level === 'medium'
        ? 'text-amber-700'
        : 'text-slate-600';
  const label = level === 'high' ? 'High risk' : level === 'medium' ? 'Medium risk' : 'Low risk';
  return <span className={`text-xs font-medium whitespace-nowrap ${tone}`}>{label}</span>;
}
