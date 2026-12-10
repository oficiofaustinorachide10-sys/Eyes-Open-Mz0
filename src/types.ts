import { Timestamp } from 'firebase/firestore';

export type ParticipantRole = 'oficio' | 'alice';

export type AuthorizedFullName = 'Ofício Faustino Rachide' | 'Alice Samuel Banda';

export type PostType = 'photo' | 'video' | 'text' | 'photo_text' | 'video_text';

export type MediaType = 'image' | 'video' | 'none';

export type ReactionType = 'love' | 'adore' | 'beautiful' | 'laugh';

export interface UserProfile {
  userId: string;
  fullName: AuthorizedFullName;
  role: ParticipantRole;
  photoURL: string;
  bio: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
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
  dayKey: string; // YYYY-MM-DD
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
  date: string; // YYYY-MM-DD
  year: number;
  month: number;
  day: number;
  title: string;
  visibility: 'couple';
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export type AppTab = 'inicio' | 'publicar' | 'memorias' | 'estatisticas' | 'perfil';
