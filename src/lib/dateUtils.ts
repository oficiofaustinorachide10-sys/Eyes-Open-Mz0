const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const DEFAULT_DAY_THEMES = [
  'Um dia especial',
  'Pequenos momentos',
  'Sorrisos inesquecíveis',
  'As nossas aventuras',
  'Palavras que ficam',
  'Recordações de amor',
];

export function getMonthNamePt(month: number): string {
  return MONTH_NAMES_PT[month - 1] || '';
}

export function getDefaultDayTheme(dayKey: string): string {
  let hash = 0;
  for (let i = 0; i < dayKey.length; i++) {
    hash = (hash * 31 + dayKey.charCodeAt(i)) | 0;
  }
  return DEFAULT_DAY_THEMES[Math.abs(hash) % DEFAULT_DAY_THEMES.length];
}

export function formatDayHeading(year: number, month: number, day: number): string {
  const monthName = getMonthNamePt(month).toUpperCase();
  return `${day} DE ${monthName} DE ${year}`;
}

export function buildDayParts(date: Date): { dayKey: string; year: number; month: number; day: number } {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return {
    dayKey: `${year}-${mm}-${dd}`,
    year,
    month,
    day,
  };
}

export function formatDateTimePt(ms: number | null | undefined): string {
  if (!ms) return 'Agora mesmo';
  return new Intl.DateTimeFormat('pt-PT', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function formatTimeOnlyPt(ms: number | null | undefined): string {
  if (!ms) return '';
  return new Intl.DateTimeFormat('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function formatRemainingHoursPt(expiresAtMs: number | null | undefined, nowMs: number): string {
  if (!expiresAtMs) return '';
  const diff = expiresAtMs - nowMs;
  if (diff <= 0) return 'A mover para o Baú...';
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hours >= 1) {
    return `No mural por mais ${hours}h`;
  }
  return `No mural por mais ${Math.max(1, minutes)} min`;
}

export function formatJoinDatePt(ms: number | null | undefined): string {
  if (!ms) return 'Recente';
  return new Intl.DateTimeFormat('pt-PT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(ms));
}
