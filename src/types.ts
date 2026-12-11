import { Timestamp } from 'firebase/firestore';

export type ParticipantRole = 'oficio' | 'alice';

export type AuthorizedFullName = 'Ofício Faustino Rachide' | 'Alice Samuel Banda';

export type PostType = 'photo' | 'video' | 'text' | 'photo_text' | 'video_text';

export type MediaType = 'image' | 'video' | 'none';

export type ActiveReactionType = 'love' | 'like' | 'dislike';

export type ReactionType = ActiveReactionType | 'adore' | 'beautiful' | 'laugh';

export function normalizeReactionType(type: ReactionType): ActiveReactionType {
  if (type === 'love' || type === 'like' || type === 'dislike') {
    return type;
  }
  if (type === 'adore' || type === 'beautiful') {
    return 'love';
  }
  return 'like';
}

export type AuthStateStatus = 'INITIALIZING' | 'AUTHENTICATED' | 'UNAUTHENTICATED';

export interface SeenFeatures {
  memoriasRecordar?: boolean;
  aniversarios?: boolean;
}

export interface UserProfile {
  userId: string;
  fullName: AuthorizedFullName;
  role: ParticipantRole;
  photoURL: string;
  bio: string;
  lastThemeId?: string;
  seenFeatures?: SeenFeatures;
  assistantQuestionVerified?: boolean;
  assistantQuestionVerifiedAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PendingOnboardingRecord {
  userId: string;
  targetRole: ParticipantRole;
  fullName: AuthorizedFullName;
  emailHash: string;
  failedAttempts: number;
}

export interface MemoryPost {
  postId: string;
  authorId: string;
  authorRole: ParticipantRole;
  authorName: AuthorizedFullName;
  type: PostType;
  text: string;
  mediaURL: string;
  storagePath: string;
  mediaType: MediaType;
  createdAt: Timestamp | null;
  expiresAt: Timestamp | null;
  archived: boolean;
  visibility: 'couple';
  dayKey: string;
  year: number;
  month: number;
  day: number;
  partnerViewedBy?: string | null;
  partnerViewedAt?: Timestamp | null;
}

export interface PostReaction {
  reactionId: string;
  postId: string;
  userId: string;
  userRole: ParticipantRole;
  userName: AuthorizedFullName;
  reactionType: ReactionType;
  visibility: 'couple';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PostViewRecord {
  viewId: string;
  postId: string;
  viewerId: string;
  viewerRole: ParticipantRole;
  viewerName: AuthorizedFullName;
  visibility: 'couple';
  viewedAt: Timestamp | null;
}

export interface ArchiveDayMeta {
  date: string;
  year: number;
  month: number;
  day: number;
  title: string;
  visibility: 'couple';
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export type NotificationKind = 'reaction' | 'special_date' | 'birthday_reminder';

export interface NotificationRecord {
  notificationId: string;
  recipientId?: string | null;
  recipientRole: ParticipantRole;
  senderId: string;
  senderRole: ParticipantRole | 'assistant';
  senderName: string;
  kind: NotificationKind;
  reactionType?: ActiveReactionType | null;
  postId?: string | null;
  specialDateId?: string | null;
  title: string;
  message: string;
  read: boolean;
  animationPlayed: boolean;
  visibility: 'couple';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type SpecialDateCategory =
  | 'aniversarios'
  | 'datas_especiais'
  | 'momentos_importantes'
  | 'nossa_historia';

export interface SpecialDateRecord {
  dateId: string;
  title: string;
  description: string;
  category: SpecialDateCategory;
  month: number;
  day: number;
  year?: number | null;
  recurringYearly: boolean;
  createdBy: string;
  createdByName: AuthorizedFullName;
  visibility: 'couple';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AppTab =
  | 'inicio'
  | 'publicar'
  | 'memorias'
  | 'recordar'
  | 'aniversarios'
  | 'notificacoes'
  | 'estatisticas'
  | 'perfil';
