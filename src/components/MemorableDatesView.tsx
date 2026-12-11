import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarHeart,
  Edit3,
  Heart,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  SpecialDateCategory,
  SpecialDateRecord,
  UserProfile,
} from '../types';
import { getMonthNamePt } from '../lib/dateUtils';
import {
  COUPLE_BIRTHDAYS,
  formatCountdownLabelPt,
  getNextAnnualOccurrence,
} from '../lib/reminders';
import {
  MAX_SPECIAL_DATE_DESC,
  MAX_SPECIAL_DATE_TITLE,
  createSpecialDate,
  deleteSpecialDate,
  updateSpecialDate,
} from '../lib/db';
import { formatUserErrorMessage } from '../lib/errorHandler';

interface MemorableDatesViewProps {
  currentUser: UserProfile;
  partnerUser?: UserProfile | null;
  specialDates: SpecialDateRecord[];
  nowMs: number;
  onGoToBirthdays: () => void;
}

const CATEGORIES: { id: SpecialDateCategory; label: string }[] = [
  { id: 'aniversarios', label: 'Aniversários' },
  { id: 'datas_especiais', label: 'Datas especiais' },
  { id: 'momentos_importantes', label: 'Momentos importantes' },
  { id: 'nossa_historia', label: 'Datas da nossa história' },
];

function getCategoryLabel(cat: SpecialDateCategory): string {
  return CATEGORIES.find((c) => c.id === cat)?.label || 'Datas especiais';
}

export const MemorableDatesView: React.FC<MemorableDatesViewProps> = ({
  currentUser,
  partnerUser,
  specialDates,
  nowMs,
  onGoToBirthdays,
}) => {
  const [activeCategory, setActiveCategory] = useState<'all' | SpecialDateCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SpecialDateRecord | null>(null);

  const [titleInput, setTitleInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<SpecialDateCategory>('datas_especiais');
  const [dayInput, setDayInput] = useState<number>(14);
  const [monthInput, setMonthInput] = useState<number>(2);
  const [yearInput, setYearInput] = useState<string>('');
  const [recurringInput, setRecurringInput] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingItem(null);
    setTitleInput('');
    setDescInput('');
    setCategoryInput(activeCategory === 'all' ? 'datas_especiais' : activeCategory);
    setDayInput(new Date(nowMs).getDate());
    setMonthInput(new Date(nowMs).getMonth() + 1);
    setYearInput(String(new Date(nowMs).getFullYear()));
    setRecurringInput(true);
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: SpecialDateRecord) => {
    setEditingItem(item);
    setTitleInput(item.title);
    setDescInput(item.description);
    setCategoryInput(item.category);
    setDayInput(item.day);
    setMonthInput(item.month);
    setYearInput(item.year ? String(item.year) : '');
    setRecurringInput(item.recurringYearly);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const parsedYear = yearInput.trim() ? parseInt(yearInput.trim(), 10) : null;
    if (parsedYear !== null && (Number.isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2150)) {
      setError('Indique um ano válido (ou deixe em branco).');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await updateSpecialDate({
          existing: editingItem,
          editor: currentUser,
          partnerUser,
          title: titleInput,
          description: descInput,
          category: categoryInput,
          month: monthInput,
          day: dayInput,
          year: parsedYear,
          recurringYearly: recurringInput,
        });
      } else {
        await createSpecialDate({
          author: currentUser,
          partnerUser,
          title: titleInput,
          description: descInput,
          category: categoryInput,
          month: monthInput,
          day: dayInput,
          year: parsedYear,
          recurringYearly: recurringInput,
        });
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setError(formatUserErrorMessage(err, 'Não foi possível guardar esta data.'));
    } finally {
      setSaving(false);
    }
  };

  const sortedDates = useMemo(() => {
    const filtered =
      activeCategory === 'all'
        ? specialDates
        : specialDates.filter((d) => d.category === activeCategory);

    return [...filtered].sort((a, b) => {
      const occA = getNextAnnualOccurrence(a.month, a.day, a.year, nowMs).daysUntil;
      const occB = getNextAnnualOccurrence(b.month, b.day, b.year, nowMs).daysUntil;
      return occA - occB;
    });
  }, [specialDates, activeCategory, nowMs]);

  const showBirthdayAnchors = activeCategory === 'all' || activeCategory === 'aniversarios';

  return (
    <div className="space-y-8">
      {/* Romantic Editorial Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="va-glass-card p-6 sm:p-9 relative overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, var(--va-surface-glass) 0%, var(--va-gold-soft) 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute -bottom-16 -left-12 w-56 h-56 rounded-full blur-3xl opacity-25"
          style={{ backgroundColor: 'var(--va-gold)' }}
          aria-hidden="true"
        />
        <div className="relative grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-8 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.22em] font-semibold" style={{ color: 'var(--va-gold)' }}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Datas Inesquecíveis</span>
            </div>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold leading-tight" style={{ color: 'var(--va-text)' }}>
              MEMÓRIAS PARA RECORDAR ❤️
            </h2>
            <p className="font-editorial italic text-xl sm:text-2xl" style={{ color: 'var(--va-accent)' }}>
              “Existem datas que merecem nunca ser esquecidas.”
            </p>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
              Um espaço dedicado aos vossos marcos, aniversários e capítulos especiais. Sempre que guardarem ou actualizarem uma data, o parceiro é notificado pelo ASSISTENTE VAMOS AMOR.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openCreateModal}
                className="va-btn-primary min-h-[46px] px-5 py-2.5 rounded-2xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span className="whitespace-nowrap">Guardar nova data especial</span>
              </button>
              <button
                type="button"
                onClick={onGoToBirthdays}
                className="min-h-[46px] px-5 py-2.5 rounded-2xl text-sm font-medium border inline-flex items-center gap-2 transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--va-surface)',
                  borderColor: 'var(--va-border)',
                  color: 'var(--va-text)',
                }}
              >
                <CalendarHeart className="w-4 h-4" style={{ color: 'var(--va-accent)' }} />
                <span className="whitespace-nowrap">Calendário de Aniversários</span>
              </button>
            </div>
          </div>

          {/* Custom Inline SVG Romantic Calendar Keepsake Illustration */}
          <div className="md:col-span-4 flex justify-center">
            <svg viewBox="0 0 220 180" className="w-48 sm:w-56 h-auto" aria-hidden="true">
              <defs>
                <linearGradient id="recCardGrad" x1="20" y1="20" x2="200" y2="160" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="var(--va-accent)" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="var(--va-gold)" stopOpacity="0.26" />
                </linearGradient>
              </defs>
              <rect x="28" y="26" width="164" height="132" rx="22" fill="url(#recCardGrad)" stroke="var(--va-border-strong)" strokeWidth="1.5" />
              <rect x="44" y="42" width="132" height="100" rx="16" fill="var(--va-surface)" stroke="var(--va-border)" strokeWidth="1.2" />
              <path d="M44 68H176" stroke="var(--va-border)" strokeWidth="1.2" />
              <circle cx="76" cy="42" r="4" fill="var(--va-gold)" />
              <circle cx="144" cy="42" r="4" fill="var(--va-gold)" />
              <path
                d="M110 122C110 122 86 107.2 86 91.5C86 83.8 92 78 99.2 78C103.8 78 107.5 80.5 110 84.1C112.5 80.5 116.2 78 120.8 78C128 78 134 83.8 134 91.5C134 107.2 110 122 110 122Z"
                fill="var(--va-accent)"
              />
              <circle cx="164" cy="34" r="2.5" fill="var(--va-gold)" />
              <circle cx="52" cy="148" r="2" fill="var(--va-accent)" />
            </svg>
          </div>
        </div>
      </motion.section>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveCategory('all')}
          className="min-h-[44px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-medium border transition-all cursor-pointer whitespace-nowrap"
          style={
            activeCategory === 'all'
              ? {
                  backgroundImage: 'var(--va-btn-gradient)',
                  color: 'var(--va-accent-fg)',
                  borderColor: 'var(--va-accent)',
                  boxShadow: '0 8px 18px -8px var(--va-accent-glow)',
                }
              : {
                  backgroundColor: 'var(--va-surface)',
                  color: 'var(--va-text)',
                  borderColor: 'var(--va-border)',
                }
          }
        >
          Todas
        </button>
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className="min-h-[44px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-medium border transition-all cursor-pointer whitespace-nowrap"
              style={
                active
                  ? {
                      backgroundImage: 'var(--va-btn-gradient)',
                      color: 'var(--va-accent-fg)',
                      borderColor: 'var(--va-accent)',
                      boxShadow: '0 8px 18px -8px var(--va-accent-glow)',
                    }
                  : {
                      backgroundColor: 'var(--va-surface)',
                      color: 'var(--va-text)',
                      borderColor: 'var(--va-border)',
                    }
              }
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Permanent Couple Birthday Cards when viewing Todas or Aniversários */}
      {showBirthdayAnchors && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {COUPLE_BIRTHDAYS.map((b) => {
            const occ = getNextAnnualOccurrence(b.month, b.day, b.birthYear, nowMs);
            return (
              <div
                key={b.role}
                className="va-surface-card va-surface-card-interactive p-6 flex items-start justify-between gap-4 hover:-translate-y-0.5"
              >
                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-[0.18em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                    Aniversário Permanente
                  </p>
                  <h3 className="font-editorial text-2xl sm:text-3xl font-semibold leading-tight" style={{ color: 'var(--va-text)' }}>
                    {b.cardTitle}
                  </h3>
                  <p className="text-sm font-medium" style={{ color: 'var(--va-accent)' }}>
                    {b.fullBirthDateLabel}
                  </p>
                  <p className="text-xs tabular-nums" style={{ color: 'var(--va-text-muted)' }}>
                    {formatCountdownLabelPt(occ.daysUntil)} · Próximo em {occ.nextDateLabelPt}
                  </p>
                </div>
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--va-accent-soft)', color: 'var(--va-accent)' }}
                >
                  <Heart className="w-5 h-5 fill-current" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Custom Saved Special Dates */}
      {sortedDates.length === 0 ? (
        <div className="va-surface-card p-8 text-center space-y-3">
          <p className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
            Ainda não registaram datas nesta categoria
          </p>
          <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--va-text-muted)' }}>
            Adicionem o vosso primeiro encontro, viagem inesquecível ou qualquer data da vossa história que mereça ser lembrada para sempre.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={openCreateModal}
              className="va-btn-primary min-h-[44px] px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="whitespace-nowrap">Adicionar primeira data</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {sortedDates.map((item) => {
            const occ = getNextAnnualOccurrence(item.month, item.day, item.year, nowMs);
            return (
              <motion.article
                key={item.dateId}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="va-surface-card va-surface-card-interactive p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div
                        className="w-14 h-14 rounded-2xl flex flex-col items-center justify-center shrink-0 overflow-hidden border"
                        style={{
                          backgroundColor: 'var(--va-surface-soft)',
                          borderColor: 'var(--va-border-strong)',
                        }}
                      >
                        <span
                          className="w-full py-0.5 text-[9px] uppercase tracking-wider font-bold text-center"
                          style={{
                            backgroundImage: 'var(--va-btn-gradient)',
                            color: 'var(--va-accent-fg)',
                          }}
                        >
                          {getMonthNamePt(item.month).slice(0, 3)}
                        </span>
                        <span
                          className="flex-1 flex items-center justify-center text-lg font-bold leading-none tabular-nums"
                          style={{ color: 'var(--va-text)' }}
                        >
                          {String(item.day).padStart(2, '0')}
                        </span>
                      </div>

                      <div>
                        <p className="text-xs uppercase tracking-[0.16em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                          {getCategoryLabel(item.category)}
                        </p>
                        <h3 className="font-editorial text-2xl font-semibold leading-tight" style={{ color: 'var(--va-text)' }}>
                          {item.title}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label="Editar data especial"
                        className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer"
                        style={{ color: 'var(--va-text-muted)' }}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.dateId)}
                        aria-label="Apagar data especial"
                        className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer hover:text-red-500"
                        style={{ color: 'var(--va-text-muted)' }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {confirmDeleteId === item.dateId && (
                    <div
                      className="p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs"
                      style={{ backgroundColor: 'var(--va-surface-soft)', borderColor: 'var(--va-border-strong)' }}
                    >
                      <span>Apagar esta data?</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border cursor-pointer"
                          style={{ borderColor: 'var(--va-border)' }}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteSpecialDate(item.dateId);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-red-600 text-white font-medium cursor-pointer"
                        >
                          Confirmar
                        </button>
                      </div>
                    </div>
                  )}

                  {item.description && (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--va-text-muted)' }}>
                      {item.description}
                    </p>
                  )}
                </div>

                <div
                  className="pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                  style={{ borderColor: 'var(--va-border)', color: 'var(--va-text-muted)' }}
                >
                  <span>
                    {item.day} de {getMonthNamePt(item.month)}
                    {item.year ? ` de ${item.year}` : ''}
                    {item.recurringYearly ? ' · Anual' : ''}
                  </span>
                  <span className="font-medium" style={{ color: 'var(--va-accent)' }}>
                    {item.recurringYearly ? formatCountdownLabelPt(occ.daysUntil) : `Guardada por ${item.createdByName.split(' ')[0]}`}
                  </span>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Guardar data especial"
        >
          <div className="va-surface-card w-full max-w-lg p-6 sm:p-8 space-y-5 my-auto">
            <div className="flex items-center justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--va-border)' }}>
              <div>
                <p className="text-xs uppercase tracking-[0.18em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                  Memórias para Recordar
                </p>
                <h3 className="font-editorial text-2xl sm:text-3xl font-semibold" style={{ color: 'var(--va-text)' }}>
                  {editingItem ? 'Editar data especial' : 'Nova data especial'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--va-text-muted)' }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--va-text)' }}>
                  Título da data *
                </label>
                <input
                  type="text"
                  required
                  maxLength={MAX_SPECIAL_DATE_TITLE}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Ex: O dia em que nos conhecemos"
                  className="w-full min-h-[44px] px-4 rounded-2xl border text-sm focus:outline-none"
                  style={{
                    backgroundColor: 'var(--va-surface-soft)',
                    borderColor: 'var(--va-border)',
                    color: 'var(--va-text)',
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium" style={{ color: 'var(--va-text)' }}>
                    Categoria
                  </label>
                  <select
                    value={categoryInput}
                    onChange={(e) => setCategoryInput(e.target.value as SpecialDateCategory)}
                    className="w-full min-h-[44px] px-3 rounded-2xl border text-sm focus:outline-none"
                    style={{
                      backgroundColor: 'var(--va-surface-soft)',
                      borderColor: 'var(--va-border)',
                      color: 'var(--va-text)',
                    }}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium" style={{ color: 'var(--va-text)' }}>
                      Dia
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      required
                      value={dayInput}
                      onChange={(e) => setDayInput(Math.max(1, Math.min(31, Number(e.target.value) || 1)))}
                      className="w-full min-h-[44px] px-2.5 rounded-2xl border text-sm text-center tabular-nums focus:outline-none"
                      style={{
                        backgroundColor: 'var(--va-surface-soft)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-text)',
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium" style={{ color: 'var(--va-text)' }}>
                      Mês
                    </label>
                    <select
                      value={monthInput}
                      onChange={(e) => setMonthInput(Number(e.target.value))}
                      className="w-full min-h-[44px] px-1.5 rounded-2xl border text-xs focus:outline-none"
                      style={{
                        backgroundColor: 'var(--va-surface-soft)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-text)',
                      }}
                    >
                      {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                        <option key={m} value={m}>
                          {getMonthNamePt(m).slice(0, 3)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium" style={{ color: 'var(--va-text)' }}>
                      Ano
                    </label>
                    <input
                      type="number"
                      min={1900}
                      max={2150}
                      placeholder="Opc."
                      value={yearInput}
                      onChange={(e) => setYearInput(e.target.value)}
                      className="w-full min-h-[44px] px-2 rounded-2xl border text-xs text-center tabular-nums focus:outline-none"
                      style={{
                        backgroundColor: 'var(--va-surface-soft)',
                        borderColor: 'var(--va-border)',
                        color: 'var(--va-text)',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--va-text)' }}>
                  História ou nota especial
                </label>
                <textarea
                  rows={3}
                  maxLength={MAX_SPECIAL_DATE_DESC}
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  placeholder="Escreva porque este dia é inesquecível..."
                  className="w-full p-3.5 rounded-2xl border text-sm focus:outline-none resize-none"
                  style={{
                    backgroundColor: 'var(--va-surface-soft)',
                    borderColor: 'var(--va-border)',
                    color: 'var(--va-text)',
                  }}
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs sm:text-sm cursor-pointer" style={{ color: 'var(--va-text)' }}>
                <input
                  type="checkbox"
                  checked={recurringInput}
                  onChange={(e) => setRecurringInput(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <span>Recordar automaticamente todos os anos</span>
              </label>

              {error && (
                <p className="text-xs text-red-500 font-medium">{error}</p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-2xl border text-xs sm:text-sm font-medium cursor-pointer"
                  style={{ borderColor: 'var(--va-border)', color: 'var(--va-text-muted)' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="va-btn-primary min-h-[44px] px-6 rounded-2xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingItem ? 'Guardar alterações' : 'Guardar data'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
