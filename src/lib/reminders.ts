import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { getMonthNamePt } from './dateUtils';
import {
  AuthorizedFullName,
  NotificationRecord,
  ParticipantRole,
  SpecialDateRecord,
  UserProfile,
} from '../types';

export interface CoupleBirthdayPreset {
  role: ParticipantRole;
  fullName: AuthorizedFullName;
  firstName: string;
  day: number;
  month: number;
  birthYear: number;
  cardTitle: string;
  dateLabel: string;
  fullBirthDateLabel: string;
}

export const COUPLE_BIRTHDAYS: CoupleBirthdayPreset[] = [
  {
    role: 'alice',
    fullName: 'Alice Samuel Banda',
    firstName: 'Alice',
    day: 21,
    month: 1,
    birthYear: 2004,
    cardTitle: 'Dia especial da Alice ❤️',
    dateLabel: '21 de Janeiro',
    fullBirthDateLabel: '21 de Janeiro de 2004',
  },
  {
    role: 'oficio',
    fullName: 'Ofício Faustino Rachide',
    firstName: 'Ofício',
    day: 28,
    month: 12,
    birthYear: 2003,
    cardTitle: 'Dia especial do Ofício ❤️',
    dateLabel: '28 de Dezembro',
    fullBirthDateLabel: '28 de Dezembro de 2003',
  },
];

export interface UpcomingOccurrenceInfo {
  nextYear: number;
  month: number;
  day: number;
  daysUntil: number;
  isToday: boolean;
  turningAge: number | null;
  nextDateLabelPt: string;
}

export function getNextAnnualOccurrence(
  month: number,
  day: number,
  birthOrStartYear: number | null | undefined,
  nowMs: number
): UpcomingOccurrenceInfo {
  const now = new Date(nowMs);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  let targetYear = now.getFullYear();
  let candidate = new Date(targetYear, month - 1, day).getTime();
  if (candidate < todayStart) {
    targetYear += 1;
    candidate = new Date(targetYear, month - 1, day).getTime();
  }

  const daysUntil = Math.round((candidate - todayStart) / (1000 * 60 * 60 * 24));
  const turningAge =
    typeof birthOrStartYear === 'number' && birthOrStartYear > 0
      ? targetYear - birthOrStartYear
      : null;

  return {
    nextYear: targetYear,
    month,
    day,
    daysUntil,
    isToday: daysUntil === 0,
    turningAge,
    nextDateLabelPt: `${day} de ${getMonthNamePt(month)} de ${targetYear}`,
  };
}

export function formatCountdownLabelPt(daysUntil: number): string {
  if (daysUntil === 0) return 'É hoje!';
  if (daysUntil === 1) return 'Amanhã (falta 1 dia)';
  if (daysUntil < 30) return `Faltam ${daysUntil} dias`;
  const months = Math.floor(daysUntil / 30);
  const remDays = daysUntil % 30;
  if (remDays === 0) {
    return months === 1 ? 'Falta 1 mês' : `Faltam ${months} meses`;
  }
  return `${months === 1 ? '1 mês' : `${months} meses`} e ${remDays} ${remDays === 1 ? 'dia' : 'dias'}`;
}

export async function syncAssistantReminders(params: {
  currentUser: UserProfile;
  specialDates: SpecialDateRecord[];
  existingNotifications: NotificationRecord[];
  nowMs: number;
}): Promise<void> {
  const { currentUser, specialDates, existingNotifications, nowMs } = params;
  const existingIds = new Set(existingNotifications.map((n) => n.notificationId));

  const partnerPreset = COUPLE_BIRTHDAYS.find((b) => b.role !== currentUser.role);
  if (partnerPreset) {
    const info = getNextAnnualOccurrence(
      partnerPreset.month,
      partnerPreset.day,
      partnerPreset.birthYear,
      nowMs
    );

    let windowKey: '0d' | '7d' | '30d' | null = null;
    let title = '';
    let message = '';

    if (info.daysUntil === 0) {
      windowKey = '0d';
      title = `Hoje é o aniversário de ${partnerPreset.firstName}! 🎂`;
      message = `Hey! ❤️ Hoje é o dia especial de ${partnerPreset.firstName}! Vai às opções abaixo e clica em ANIVERSÁRIOS para celebrar este momento.`;
    } else if (info.daysUntil <= 7) {
      windowKey = '7d';
      title = `Aniversário de ${partnerPreset.firstName} está quase a chegar!`;
      message = `Hey! ❤️ Lembras-te do aniversário do teu parceiro (${partnerPreset.dateLabel})? Faltam ${info.daysUntil} ${info.daysUntil === 1 ? 'dia' : 'dias'}! Vai às opções abaixo e clica em ANIVERSÁRIOS.`;
    } else if (info.daysUntil <= 30) {
      windowKey = '30d';
      title = 'Uma data especial está a aproximar-se!';
      message =
        'Hey! ❤️ Lembras-te do aniversário do teu parceiro? Uma data especial está a aproximar-se! Vai às opções abaixo e clica em ANIVERSÁRIOS.';
    }

    if (windowKey) {
      const notificationId = `notif_assist_bday_${partnerPreset.role}_${currentUser.role}_${info.nextYear}_${windowKey}`;
      if (!existingIds.has(notificationId)) {
        const ref = doc(db, 'notifications', notificationId);
        const snap = await getDoc(ref).catch(() => null);
        if (!snap || !snap.exists()) {
          await setDoc(ref, {
            notificationId,
            recipientId: currentUser.userId,
            recipientRole: currentUser.role,
            senderId: currentUser.userId,
            senderRole: 'assistant',
            senderName: 'ASSISTENTE VAMOS AMOR',
            kind: 'birthday_reminder',
            reactionType: null,
            postId: null,
            specialDateId: null,
            title,
            message,
            read: false,
            animationPlayed: true,
            visibility: 'couple',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
    }
  }

  for (const sd of specialDates.slice(0, 40)) {
    if (!sd.recurringYearly && sd.year && sd.year < new Date(nowMs).getFullYear()) {
      continue;
    }
    const occ = getNextAnnualOccurrence(sd.month, sd.day, sd.year ?? null, nowMs);
    if (occ.daysUntil > 3) continue;

    const bucket = occ.daysUntil === 0 ? '0d' : '3d';
    const notificationId = `notif_assist_sd_${sd.dateId}_${currentUser.role}_${occ.nextYear}_${bucket}`;
    if (existingIds.has(notificationId)) continue;

    const ref = doc(db, 'notifications', notificationId);
    const snap = await getDoc(ref).catch(() => null);
    if (snap && snap.exists()) continue;

    const title =
      occ.daysUntil === 0
        ? `Hoje celebram: ${sd.title} ❤️`
        : `Lembrete de data especial: ${sd.title}`;
    const message =
      occ.daysUntil === 0
        ? `Hoje assinala-se «${sd.title}» (${sd.day} de ${getMonthNamePt(sd.month)}). Guardem mais uma memória deste dia!`
        : `Faltam ${occ.daysUntil} ${occ.daysUntil === 1 ? 'dia' : 'dias'} para «${sd.title}» (${sd.day} de ${getMonthNamePt(sd.month)}).`;

    await setDoc(ref, {
      notificationId,
      recipientId: currentUser.userId,
      recipientRole: currentUser.role,
      senderId: currentUser.userId,
      senderRole: 'assistant',
      senderName: 'ASSISTENTE VAMOS AMOR',
      kind: 'special_date',
      reactionType: null,
      postId: null,
      specialDateId: sd.dateId,
      title: title.slice(0, 160),
      message: message.slice(0, 600),
      read: false,
      animationPlayed: true,
      visibility: 'couple',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }
}
