import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { Cake, Calendar, Heart, Sparkles } from 'lucide-react';
import { SpecialDateRecord, UserProfile } from '../types';
import { getMonthNamePt } from '../lib/dateUtils';
import {
  COUPLE_BIRTHDAYS,
  CoupleBirthdayPreset,
  formatCountdownLabelPt,
  getNextAnnualOccurrence,
} from '../lib/reminders';

interface BirthdaysViewProps {
  currentUser: UserProfile;
  specialDates: SpecialDateRecord[];
  nowMs: number;
  onGoToMemorableDates: () => void;
}

const WEEKDAYS_PT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const MiniBirthdayCalendar: React.FC<{
  year: number;
  month: number;
  highlightDay: number;
}> = ({ year, month, highlightDay }) => {
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = new Date(year, month - 1, 1).getDay();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div
      className="p-4 rounded-2xl border space-y-2.5"
      style={{
        backgroundColor: 'var(--va-surface-soft)',
        borderColor: 'var(--va-border)',
      }}
    >
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="uppercase tracking-[0.16em]" style={{ color: 'var(--va-gold)' }}>
          {getMonthNamePt(month)} {year}
        </span>
        <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--va-accent)' }} />
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS_PT.map((wd, idx) => (
          <span
            key={idx}
            className="text-[10px] font-semibold py-1"
            style={{ color: 'var(--va-text-muted)' }}
          >
            {wd}
          </span>
        ))}
        {cells.map((d, idx) => {
          const isSpecial = d === highlightDay;
          return (
            <div
              key={idx}
              className="h-7 rounded-lg flex items-center justify-center text-xs tabular-nums font-semibold"
              style={
                isSpecial
                  ? {
                      backgroundImage: 'var(--va-btn-gradient)',
                      color: 'var(--va-accent-fg)',
                      boxShadow: '0 4px 14px -2px var(--va-accent-glow)',
                    }
                  : {
                      color: d ? 'var(--va-text)' : 'transparent',
                    }
              }
            >
              {d ?? ''}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const BirthdaysView: React.FC<BirthdaysViewProps> = ({
  currentUser,
  specialDates,
  nowMs,
  onGoToMemorableDates,
}) => {
  const enrichedBirthdays = useMemo(() => {
    return COUPLE_BIRTHDAYS.map((preset) => {
      const occ = getNextAnnualOccurrence(preset.month, preset.day, preset.birthYear, nowMs);
      return { preset, occ };
    }).sort((a, b) => a.occ.daysUntil - b.occ.daysUntil);
  }, [nowMs]);

  const customBirthdays = useMemo(() => {
    return specialDates
      .filter((sd) => sd.category === 'aniversarios')
      .map((sd) => ({
        sd,
        occ: getNextAnnualOccurrence(sd.month, sd.day, sd.year, nowMs),
      }))
      .sort((a, b) => a.occ.daysUntil - b.occ.daysUntil);
  }, [specialDates, nowMs]);

  const nextCoupleBirthday = enrichedBirthdays[0];

  const renderCard = (item: { preset: CoupleBirthdayPreset; occ: ReturnType<typeof getNextAnnualOccurrence> }) => {
    const { preset, occ } = item;
    const isMine = currentUser.role === preset.role;

    return (
      <motion.article
        key={preset.role}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="va-surface-card va-surface-card-interactive p-6 sm:p-8 space-y-6 flex flex-col justify-between"
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.2em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                {isMine ? 'O Teu Aniversário' : 'Aniversário do Teu Parceiro'}
              </p>
              <h3 className="font-editorial text-3xl font-semibold leading-tight" style={{ color: 'var(--va-text)' }}>
                {preset.cardTitle}
              </h3>
              <p className="text-sm font-medium" style={{ color: 'var(--va-accent)' }}>
                {preset.fullName}
              </p>
            </div>

            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={
                occ.isToday
                  ? {
                      backgroundImage: 'var(--va-btn-gradient)',
                      color: 'var(--va-accent-fg)',
                      boxShadow: '0 8px 18px -6px var(--va-accent-glow)',
                    }
                  : {
                      backgroundColor: 'var(--va-accent-soft)',
                      color: 'var(--va-accent)',
                    }
              }
            >
              <Cake className="w-6 h-6" />
            </div>
          </div>

          <div
            className="grid grid-cols-2 gap-4 py-4 border-y"
            style={{ borderColor: 'var(--va-border)' }}
          >
            <div>
              <p className="text-xs" style={{ color: 'var(--va-text-muted)' }}>
                Data de nascimento
              </p>
              <p className="font-editorial text-xl sm:text-2xl font-semibold mt-0.5" style={{ color: 'var(--va-text)' }}>
                {preset.dateLabel}
              </p>
              <p className="text-xs tabular-nums" style={{ color: 'var(--va-text-muted)' }}>
                Ano {preset.birthYear}
              </p>
            </div>

            <div>
              <p className="text-xs" style={{ color: 'var(--va-text-muted)' }}>
                Próxima celebração
              </p>
              <p className="font-editorial text-xl sm:text-2xl font-semibold mt-0.5 tabular-nums" style={{ color: 'var(--va-accent)' }}>
                {formatCountdownLabelPt(occ.daysUntil)}
              </p>
              <p className="text-xs tabular-nums" style={{ color: 'var(--va-text-muted)' }}>
                {occ.turningAge ? `Fará ${occ.turningAge} anos · ${occ.nextYear}` : occ.nextDateLabelPt}
              </p>
            </div>
          </div>
        </div>

        <MiniBirthdayCalendar
          year={occ.nextYear}
          month={preset.month}
          highlightDay={preset.day}
        />
      </motion.article>
    );
  };

  return (
    <div className="space-y-8">
      {/* Header & Next Birthday Spotlight */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="va-glass-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6"
      >
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.22em] font-semibold" style={{ color: 'var(--va-gold)' }}>
            <Sparkles className="w-3.5 h-3.5" />
            <span>Calendário do Casal</span>
          </div>
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
            ANIVERSÁRIOS 🎂
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
            Cálculo automático da próxima data especial de cada um, sem necessidade de actualizações manuais.
          </p>
        </div>

        {nextCoupleBirthday && (
          <div
            className="p-5 rounded-2xl border shrink-0 min-w-[230px] space-y-1 shadow-lg"
            style={{
              backgroundImage: 'var(--va-btn-gradient)',
              borderColor: 'var(--va-accent)',
              color: 'var(--va-accent-fg)',
              boxShadow: '0 14px 28px -12px var(--va-accent-glow)',
            }}
          >
            <div className="flex items-center justify-between text-xs uppercase tracking-wider opacity-85">
              <span>Próximo a celebrar</span>
              <Heart className="w-3.5 h-3.5 fill-current" />
            </div>
            <p className="font-editorial text-2xl font-semibold">
              {nextCoupleBirthday.preset.firstName} · {nextCoupleBirthday.preset.dateLabel}
            </p>
            <p className="text-xs opacity-90 tabular-nums">
              {formatCountdownLabelPt(nextCoupleBirthday.occ.daysUntil)}
            </p>
          </div>
        )}
      </motion.section>

      {/* Main Two Cards: Alice & Ofício */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {enrichedBirthdays.map(renderCard)}
      </div>

      {/* Extra Custom Aniversários if any */}
      {customBirthdays.length > 0 && (
        <div className="va-surface-card p-6 sm:p-7 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
              Outros aniversários guardados
            </h3>
            <button
              type="button"
              onClick={onGoToMemorableDates}
              className="text-xs font-medium hover:underline cursor-pointer"
              style={{ color: 'var(--va-accent)' }}
            >
              Gerir em Memórias para Recordar
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {customBirthdays.map(({ sd, occ }) => (
              <div
                key={sd.dateId}
                className="p-4 rounded-2xl border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border)',
                }}
              >
                <div>
                  <p className="font-editorial text-xl font-semibold" style={{ color: 'var(--va-text)' }}>
                    {sd.title}
                  </p>
                  <p className="text-xs tabular-nums" style={{ color: 'var(--va-text-muted)' }}>
                    {sd.day} de {getMonthNamePt(sd.month)} · {formatCountdownLabelPt(occ.daysUntil)}
                  </p>
                </div>
                <Cake className="w-5 h-5 shrink-0" style={{ color: 'var(--va-gold)' }} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
