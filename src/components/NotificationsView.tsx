import React from 'react';
import { motion } from 'motion/react';
import { Bell, Cake, CalendarHeart, CheckCheck, Sparkles } from 'lucide-react';
import { AppTab, NotificationRecord, UserProfile } from '../types';
import { formatDateTimePt } from '../lib/dateUtils';
import { markAllNotificationsRead, markNotificationRead } from '../lib/db';
import { ReactionBadgeIcon } from './ReactionIcons';

interface NotificationsViewProps {
  currentUser: UserProfile;
  notifications: NotificationRecord[];
  onOpenPost: (postId: string) => void;
  onNavigateTab: (tab: AppTab) => void;
}

function getNotificationAccent(n: NotificationRecord): {
  color: string;
  softBg: string;
  tagLabel: string;
} {
  if (n.kind === 'reaction') {
    if (n.reactionType === 'love') {
      return {
        color: '#E11D48',
        softBg: 'rgba(225, 29, 72, 0.12)',
        tagLabel: 'AMEI',
      };
    }
    if (n.reactionType === 'like') {
      return {
        color: '#059669',
        softBg: 'rgba(5, 150, 105, 0.12)',
        tagLabel: 'GOSTEI',
      };
    }
    return {
      color: '#B91C1C',
      softBg: 'rgba(185, 28, 28, 0.12)',
      tagLabel: 'NÃO GOSTEI',
    };
  }

  return {
    color: 'var(--va-gold)',
    softBg: 'var(--va-gold-soft)',
    tagLabel: n.kind === 'birthday_reminder' ? 'ANIVERSÁRIO' : 'DATA ESPECIAL',
  };
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  currentUser,
  notifications,
  onOpenPost,
  onNavigateTab,
}) => {
  const myNotifications = notifications.filter(
    (n) => n.recipientId === currentUser.userId || n.recipientRole === currentUser.role
  );
  const unreadCount = myNotifications.filter((n) => !n.read).length;

  const handleNotificationAction = async (n: NotificationRecord) => {
    if (!n.read) {
      await markNotificationRead(n.notificationId);
    }
    if (n.kind === 'reaction' && n.postId) {
      onOpenPost(n.postId);
    } else if (n.kind === 'birthday_reminder') {
      onNavigateTab('aniversarios');
    } else if (n.kind === 'special_date') {
      onNavigateTab('recordar');
    }
  };

  return (
    <div className="space-y-8">
      <section className="va-glass-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs uppercase tracking-[0.2em] font-semibold" style={{ color: 'var(--va-gold)' }}>
            Central de Notificações
          </p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
            Notificações
          </h2>
          <p className="text-sm" style={{ color: 'var(--va-text-muted)' }}>
            Reacções às vossas publicações, datas especiais actualizadas e lembretes do ASSISTENTE VAMOS AMOR.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllNotificationsRead(myNotifications, currentUser)}
            className="min-h-[44px] px-4 py-2 rounded-2xl border text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--va-surface)',
              borderColor: 'var(--va-border)',
              color: 'var(--va-accent)',
            }}
          >
            <CheckCheck className="w-4 h-4" />
            <span>Marcar tudo como lido ({unreadCount})</span>
          </button>
        )}
      </section>

      {myNotifications.length === 0 ? (
        <div className="va-surface-card p-10 text-center space-y-3">
          <div
            className="w-14 h-14 mx-auto rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'var(--va-accent-soft)', color: 'var(--va-accent)' }}
          >
            <Bell className="w-6 h-6" />
          </div>
          <h3 className="font-editorial text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
            Nenhuma notificação por enquanto
          </h3>
          <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--va-text-muted)' }}>
            Quando o seu parceiro reagir a uma memória ou aproximar-se uma data especial, tudo ficará registado aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {myNotifications.map((n, index) => {
            const accent = getNotificationAccent(n);
            const timeMs = n.updatedAt?.toMillis() ?? n.createdAt?.toMillis() ?? null;

            return (
              <motion.article
                key={n.notificationId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.03, 0.25) }}
                className="va-surface-card va-surface-card-interactive p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                style={{
                  borderColor: n.read ? 'var(--va-border)' : accent.color,
                  boxShadow: n.read ? 'var(--va-shadow)' : `0 12px 28px -14px ${accent.color}66`,
                }}
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: accent.softBg, color: accent.color }}
                  >
                    {n.kind === 'reaction' && n.reactionType ? (
                      <ReactionBadgeIcon type={n.reactionType} active={true} className="w-6 h-6" />
                    ) : n.kind === 'birthday_reminder' ? (
                      <Cake className="w-6 h-6" />
                    ) : n.kind === 'special_date' ? (
                      <CalendarHeart className="w-6 h-6" />
                    ) : (
                      <Sparkles className="w-6 h-6" />
                    )}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold" style={{ color: accent.color }}>
                        {accent.tagLabel}
                      </span>
                      <span aria-hidden="true" style={{ color: 'var(--va-text-muted)' }}>·</span>
                      <span className="font-medium" style={{ color: 'var(--va-text)' }}>
                        {n.senderName}
                      </span>
                      {!n.read && (
                        <>
                          <span aria-hidden="true" style={{ color: 'var(--va-text-muted)' }}>·</span>
                          <span className="font-semibold" style={{ color: 'var(--va-accent)' }}>
                            Nova
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="font-editorial text-xl sm:text-2xl font-semibold" style={{ color: 'var(--va-text)' }}>
                      {n.title}
                    </h3>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
                      {n.message}
                    </p>
                    <p className="text-xs tabular-nums pt-0.5" style={{ color: 'var(--va-text-muted)' }}>
                      {formatDateTimePt(timeMs)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {n.kind === 'reaction' && n.postId && (
                    <button
                      type="button"
                      onClick={() => handleNotificationAction(n)}
                      className="va-btn-primary min-h-[42px] px-4 py-2 rounded-2xl text-xs font-medium cursor-pointer whitespace-nowrap"
                    >
                      Ver publicação
                    </button>
                  )}
                  {n.kind === 'birthday_reminder' && (
                    <button
                      type="button"
                      onClick={() => handleNotificationAction(n)}
                      className="va-btn-primary min-h-[42px] px-4 py-2 rounded-2xl text-xs font-medium cursor-pointer whitespace-nowrap"
                    >
                      Ver aniversários
                    </button>
                  )}
                  {n.kind === 'special_date' && (
                    <button
                      type="button"
                      onClick={() => handleNotificationAction(n)}
                      className="va-btn-primary min-h-[42px] px-4 py-2 rounded-2xl text-xs font-medium cursor-pointer whitespace-nowrap"
                    >
                      Ver datas
                    </button>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
};
