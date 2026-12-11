import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './errorHandler';
import { buildDayParts, getMonthNamePt } from './dateUtils';
import {
  ActiveReactionType,
  ArchiveDayMeta,
  MediaType,
  MemoryPost,
  NotificationRecord,
  ParticipantRole,
  PostReaction,
  PostType,
  PostViewRecord,
  SeenFeatures,
  SpecialDateCategory,
  SpecialDateRecord,
  UserProfile,
  normalizeReactionType,
} from '../types';

export const MAX_TEXT_LENGTH = 5000;
export const MAX_BIO_LENGTH = 300;
export const MAX_DAY_TITLE_LENGTH = 120;
export const MAX_SPECIAL_DATE_TITLE = 140;
export const MAX_SPECIAL_DATE_DESC = 1000;
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export function subscribeCoupleUsers(
  onUpdate: (users: UserProfile[]) => void
): () => void {
  const q = query(
    collection(db, 'users'),
    where('role', 'in', ['oficio', 'alice']),
    limit(2)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const users = snapshot.docs.map((d) => d.data() as UserProfile);
      onUpdate(users);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  );
}

export function subscribePosts(
  onUpdate: (posts: MemoryPost[]) => void
): () => void {
  const q = query(
    collection(db, 'posts'),
    where('visibility', '==', 'couple'),
    limit(300)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const seen = new Set<string>();
      const list: MemoryPost[] = [];
      snapshot.docs.forEach((docSnap) => {
        if (!seen.has(docSnap.id)) {
          seen.add(docSnap.id);
          list.push(docSnap.data() as MemoryPost);
        }
      });
      list.sort((a, b) => {
        const aMs = a.createdAt?.toMillis() ?? Date.now();
        const bMs = b.createdAt?.toMillis() ?? Date.now();
        return bMs - aMs;
      });
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'posts');
    }
  );
}

export function subscribeReactions(
  onUpdate: (reactions: PostReaction[]) => void
): () => void {
  const q = query(
    collection(db, 'reactions'),
    where('visibility', '==', 'couple'),
    limit(600)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as PostReaction);
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'reactions');
    }
  );
}

export function subscribeViews(
  onUpdate: (views: PostViewRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'views'),
    where('visibility', '==', 'couple'),
    limit(600)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as PostViewRecord);
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'views');
    }
  );
}

export function subscribeArchiveDays(
  onUpdate: (days: Record<string, ArchiveDayMeta>) => void
): () => void {
  const q = query(
    collection(db, 'archiveDays'),
    where('visibility', '==', 'couple'),
    limit(400)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, ArchiveDayMeta> = {};
      snapshot.docs.forEach((d) => {
        const data = d.data() as ArchiveDayMeta;
        map[data.date] = data;
      });
      onUpdate(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'archiveDays');
    }
  );
}

export function subscribeNotifications(
  onUpdate: (notifications: NotificationRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'notifications'),
    where('visibility', '==', 'couple'),
    limit(250)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as NotificationRecord);
      list.sort((a, b) => {
        const aMs = a.updatedAt?.toMillis() ?? a.createdAt?.toMillis() ?? Date.now();
        const bMs = b.updatedAt?.toMillis() ?? b.createdAt?.toMillis() ?? Date.now();
        return bMs - aMs;
      });
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    }
  );
}

export function subscribeSpecialDates(
  onUpdate: (dates: SpecialDateRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'specialDates'),
    where('visibility', '==', 'couple'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as SpecialDateRecord);
      list.sort((a, b) => {
        if (a.month !== b.month) return a.month - b.month;
        return a.day - b.day;
      });
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'specialDates');
    }
  );
}

const IMAGE_EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
};

const VIDEO_EXT_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  m4v: 'video/x-m4v',
  '3gp': 'video/3gpp',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  ogv: 'video/ogg',
};

export function inferMediaFileMeta(
  file: File
): { kind: 'image' | 'video'; contentType: string } | null {
  const rawType = (file.type || '').toLowerCase().trim();
  if (rawType.startsWith('image/')) {
    return { kind: 'image', contentType: rawType };
  }
  if (rawType.startsWith('video/')) {
    return { kind: 'video', contentType: rawType };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (IMAGE_EXT_MIME[ext]) {
    return { kind: 'image', contentType: IMAGE_EXT_MIME[ext] };
  }
  if (VIDEO_EXT_MIME[ext]) {
    return { kind: 'video', contentType: VIDEO_EXT_MIME[ext] };
  }
  return null;
}

async function uploadFileToSupabaseWithProgress(params: {
  folder: 'memories' | 'avatars';
  postId?: string;
  file: File;
  contentType: string;
  onProgress?: (pct: number) => void;
}): Promise<{ publicUrl: string; storagePath: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('A sua sessão expirou. Volte a iniciar sessão para publicar.');
  }

  const idToken = await user.getIdToken();
  const signResponse = await fetch('/api/storage/sign-upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      folder: params.folder,
      postId: params.postId,
      fileName: params.file.name,
      contentType: params.contentType,
      fileSize: params.file.size,
    }),
  });

  const signJson = await signResponse.json().catch(() => ({}));
  if (!signResponse.ok || !signJson?.signedUploadUrl || !signJson?.publicUrl || !signJson?.storagePath) {
    throw new Error(
      signJson?.error || 'Não foi possível iniciar o envio para o Supabase Storage.'
    );
  }

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let lastLoaded = -1;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;

    const clearStallTimer = () => {
      if (stallTimer !== null) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
    };

    const resetStallTimer = () => {
      clearStallTimer();
      stallTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          xhr.abort();
        } catch {
          // Ignore abort error
        }
        reject(new Error('O envio demorou demasiado tempo sem resposta. Verifique a ligação e tente novamente.'));
      }, 25000);
    };

    resetStallTimer();

    xhr.upload.onprogress = (event) => {
      if (event.loaded !== lastLoaded) {
        lastLoaded = event.loaded;
        resetStallTimer();
      }
      if (event.lengthComputable && event.total > 0 && params.onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (settled) return;
      settled = true;
      clearStallTimer();
      if (xhr.status >= 200 && xhr.status < 300) {
        if (params.onProgress) params.onProgress(100);
        resolve();
      } else {
        reject(
          new Error(
            `O Supabase Storage rejeitou o envio (${xhr.status}). Verifique a configuração do projecto Supabase.`
          )
        );
      }
    };

    xhr.onerror = () => {
      if (settled) return;
      settled = true;
      clearStallTimer();
      reject(new Error('Falha de rede ao enviar o ficheiro para o Supabase Storage.'));
    };

    xhr.onabort = () => {
      if (settled) return;
      settled = true;
      clearStallTimer();
      reject(new Error('O envio do ficheiro foi cancelado.'));
    };

    xhr.open('PUT', signJson.signedUploadUrl, true);
    xhr.setRequestHeader('Content-Type', params.contentType);
    xhr.send(params.file);
  });

  return {
    publicUrl: signJson.publicUrl as string,
    storagePath: signJson.storagePath as string,
  };
}

export async function createMemoryPost(params: {
  author: UserProfile;
  text: string;
  file: File | null;
  onProgress?: (pct: number) => void;
}): Promise<MemoryPost> {
  if (!auth.currentUser || auth.currentUser.uid !== params.author.userId) {
    throw new Error('A sua sessão expirou. Volte a iniciar sessão para publicar.');
  }

  const trimmedText = params.text.trim().slice(0, MAX_TEXT_LENGTH);

  if (!params.file && !trimmedText) {
    throw new Error('Escolha uma fotografia, um vídeo ou escreva uma memória antes de publicar.');
  }

  const postId = `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let mediaURL = '';
  let storagePath = '';
  let mediaType: MediaType = 'none';
  let type: PostType = 'text';

  if (params.file) {
    if (params.file.size > MAX_MEDIA_BYTES) {
      throw new Error('O ficheiro ultrapassa o limite máximo de 50 MB.');
    }

    const mediaMeta = inferMediaFileMeta(params.file);
    if (!mediaMeta) {
      throw new Error('Formato não suportado. Seleccione apenas fotografias ou vídeos.');
    }

    const uploaded = await uploadFileToSupabaseWithProgress({
      folder: 'memories',
      postId,
      file: params.file,
      contentType: mediaMeta.contentType,
      onProgress: params.onProgress,
    });

    mediaURL = uploaded.publicUrl;
    storagePath = uploaded.storagePath;

    if (mediaMeta.kind === 'image') {
      mediaType = 'image';
      type = trimmedText ? 'photo_text' : 'photo';
    } else {
      mediaType = 'video';
      type = trimmedText ? 'video_text' : 'video';
    }
  }

  const now = new Date();
  const { dayKey, year, month, day } = buildDayParts(now);
  const expiresAt = Timestamp.fromMillis(now.getTime() + 24 * 60 * 60 * 1000);

  const docPayload = {
    postId,
    authorId: params.author.userId,
    authorRole: params.author.role,
    authorName: params.author.fullName,
    type,
    text: trimmedText,
    mediaURL,
    storagePath,
    mediaType,
    createdAt: serverTimestamp(),
    expiresAt,
    archived: false,
    visibility: 'couple' as const,
    dayKey,
    year,
    month,
    day,
    partnerViewedBy: null,
    partnerViewedAt: null,
  };

  try {
    await setDoc(doc(db, 'posts', postId), docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${postId}`);
  }

  return {
    ...docPayload,
    createdAt: Timestamp.fromDate(now),
  };
}

export async function archiveExpiredPostsInFirestore(posts: MemoryPost[]): Promise<void> {
  const nowMs = Date.now();
  const expiredUnarchived = posts.filter(
    (p) => !p.archived && p.expiresAt && p.expiresAt.toMillis() <= nowMs
  );

  if (expiredUnarchived.length === 0) return;

  const batch = writeBatch(db);
  for (const post of expiredUnarchived.slice(0, 25)) {
    batch.update(doc(db, 'posts', post.postId), {
      archived: true,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    console.warn('Automatic archival sync deferred:', error);
  }
}

export async function markPostAsViewedByPartner(
  post: MemoryPost,
  viewer: UserProfile
): Promise<void> {
  if (post.authorId === viewer.userId) return;
  if (post.partnerViewedAt && post.partnerViewedBy === viewer.userId) return;

  const viewId = `${post.postId}__${viewer.userId}`;
  const batch = writeBatch(db);

  batch.set(doc(db, 'views', viewId), {
    viewId,
    postId: post.postId,
    viewerId: viewer.userId,
    viewerRole: viewer.role,
    viewerName: viewer.fullName,
    visibility: 'couple',
    viewedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'posts', post.postId), {
    partnerViewedBy: viewer.userId,
    partnerViewedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `views/${viewId}`);
  }
}

function buildReactionNotificationCopy(
  recipientFirstName: string,
  reactionType: ActiveReactionType
): { title: string; message: string } {
  if (reactionType === 'love') {
    return {
      title: `Olá, ${recipientFirstName}! ❤️`,
      message: 'O seu parceiro AMOU a sua publicação!',
    };
  }
  if (reactionType === 'like') {
    return {
      title: `Olá, ${recipientFirstName}! 👍`,
      message: 'O seu parceiro GOSTOU da sua publicação!',
    };
  }
  return {
    title: `Olá, ${recipientFirstName}! 💔`,
    message: 'O seu parceiro NÃO GOSTOU da sua publicação.',
  };
}

export async function togglePostReaction(params: {
  post: MemoryPost;
  user: UserProfile;
  reactionType: ActiveReactionType;
  existingReaction?: PostReaction | null;
}): Promise<void> {
  const { post, user, reactionType, existingReaction } = params;
  const reactionId = `${post.postId}__${user.userId}`;
  const reactionRef = doc(db, 'reactions', reactionId);
  const notifId = `notif_rx_${post.postId}__${user.userId}`;
  const notifRef = doc(db, 'notifications', notifId);

  const isUnselectingSame =
    existingReaction && normalizeReactionType(existingReaction.reactionType) === reactionType;

  try {
    if (isUnselectingSame) {
      await deleteDoc(reactionRef);
      if (post.authorId !== user.userId) {
        await deleteDoc(notifRef).catch(() => {});
      }
      return;
    }

    if (existingReaction) {
      await updateDoc(reactionRef, {
        reactionType,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(reactionRef, {
        reactionId,
        postId: post.postId,
        userId: user.userId,
        userRole: user.role,
        userName: user.fullName,
        reactionType,
        visibility: 'couple',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (post.authorId !== user.userId) {
      const recipientFirstName = post.authorName.split(' ')[0];
      const { title, message } = buildReactionNotificationCopy(recipientFirstName, reactionType);
      const existingNotifSnap = await getDoc(notifRef).catch(() => null);

      if (existingNotifSnap && existingNotifSnap.exists()) {
        await updateDoc(notifRef, {
          recipientId: post.authorId,
          reactionType,
          title,
          message,
          read: false,
          animationPlayed: false,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(notifRef, {
          notificationId: notifId,
          recipientId: post.authorId,
          recipientRole: post.authorRole,
          senderId: user.userId,
          senderRole: user.role,
          senderName: user.fullName,
          kind: 'reaction',
          reactionType,
          postId: post.postId,
          specialDateId: null,
          title,
          message,
          read: false,
          animationPlayed: false,
          visibility: 'couple',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reactions/${reactionId}`);
  }
}

export async function markNotificationAnimationPlayed(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      animationPlayed: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not mark animationPlayed:', error);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not mark notification read:', error);
  }
}

export async function markAllNotificationsRead(
  notifications: NotificationRecord[],
  currentUser: UserProfile
): Promise<void> {
  const unread = notifications.filter(
    (n) =>
      !n.read &&
      (n.recipientId === currentUser.userId || n.recipientRole === currentUser.role)
  );
  if (unread.length === 0) return;

  const batch = writeBatch(db);
  unread.slice(0, 40).forEach((n) => {
    batch.update(doc(db, 'notifications', n.notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    console.warn('Could not mark all notifications read:', error);
  }
}

export async function createSpecialDate(params: {
  author: UserProfile;
  partnerUser?: UserProfile | null;
  title: string;
  description: string;
  category: SpecialDateCategory;
  month: number;
  day: number;
  year: number | null;
  recurringYearly: boolean;
}): Promise<void> {
  const cleanTitle = params.title.trim().slice(0, MAX_SPECIAL_DATE_TITLE);
  const cleanDescription = params.description.trim().slice(0, MAX_SPECIAL_DATE_DESC);
  if (!cleanTitle) {
    throw new Error('Indique o título da data especial.');
  }

  const dateId = `sd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const partnerRole: ParticipantRole = params.author.role === 'oficio' ? 'alice' : 'oficio';
  const authorFirst = params.author.fullName.split(' ')[0];
  const notifId = `notif_sd_new_${dateId}`;

  const batch = writeBatch(db);
  batch.set(doc(db, 'specialDates', dateId), {
    dateId,
    title: cleanTitle,
    description: cleanDescription,
    category: params.category,
    month: params.month,
    day: params.day,
    year: params.year,
    recurringYearly: params.recurringYearly,
    createdBy: params.author.userId,
    createdByName: params.author.fullName,
    visibility: 'couple',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notifId), {
    notificationId: notifId,
    recipientId: params.partnerUser?.userId || null,
    recipientRole: partnerRole,
    senderId: params.author.userId,
    senderRole: 'assistant',
    senderName: 'ASSISTENTE VAMOS AMOR',
    kind: 'special_date',
    reactionType: null,
    postId: null,
    specialDateId: dateId,
    title: `${authorFirst} guardou uma nova data para recordar ❤️`,
    message: `«${cleanTitle}» — ${params.day} de ${getMonthNamePt(params.month)}${params.year ? ` de ${params.year}` : ''}.`,
    read: false,
    animationPlayed: true,
    visibility: 'couple',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `specialDates/${dateId}`);
  }
}

export async function updateSpecialDate(params: {
  existing: SpecialDateRecord;
  editor: UserProfile;
  partnerUser?: UserProfile | null;
  title: string;
  description: string;
  category: SpecialDateCategory;
  month: number;
  day: number;
  year: number | null;
  recurringYearly: boolean;
}): Promise<void> {
  const cleanTitle = params.title.trim().slice(0, MAX_SPECIAL_DATE_TITLE);
  const cleanDescription = params.description.trim().slice(0, MAX_SPECIAL_DATE_DESC);
  if (!cleanTitle) {
    throw new Error('Indique o título da data especial.');
  }

  const partnerRole: ParticipantRole = params.editor.role === 'oficio' ? 'alice' : 'oficio';
  const editorFirst = params.editor.fullName.split(' ')[0];
  const notifId = `notif_sd_upd_${params.existing.dateId}_${Date.now()}`;

  const batch = writeBatch(db);
  batch.update(doc(db, 'specialDates', params.existing.dateId), {
    title: cleanTitle,
    description: cleanDescription,
    category: params.category,
    month: params.month,
    day: params.day,
    year: params.year,
    recurringYearly: params.recurringYearly,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notifId), {
    notificationId: notifId,
    recipientId: params.partnerUser?.userId || null,
    recipientRole: partnerRole,
    senderId: params.editor.userId,
    senderRole: 'assistant',
    senderName: 'ASSISTENTE VAMOS AMOR',
    kind: 'special_date',
    reactionType: null,
    postId: null,
    specialDateId: params.existing.dateId,
    title: `${editorFirst} actualizou uma data especial ❤️`,
    message: `«${cleanTitle}» foi actualizada em Memórias para Recordar (${params.day} de ${getMonthNamePt(params.month)}).`,
    read: false,
    animationPlayed: true,
    visibility: 'couple',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `specialDates/${params.existing.dateId}`);
  }
}

export async function deleteSpecialDate(dateId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'specialDates', dateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `specialDates/${dateId}`);
  }
}

export async function saveUserLastTheme(userId: string, themeId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', userId), {
      lastThemeId: themeId.slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Theme sync deferred:', error);
  }
}

export async function markFeatureSeen(
  userId: string,
  currentSeen: SeenFeatures | undefined,
  feature: 'memoriasRecordar' | 'aniversarios'
): Promise<void> {
  if (currentSeen?.[feature]) return;
  const nextSeen: SeenFeatures = {
    memoriasRecordar: Boolean(currentSeen?.memoriasRecordar),
    aniversarios: Boolean(currentSeen?.aniversarios),
    [feature]: true,
  };
  try {
    await updateDoc(doc(db, 'users', userId), {
      seenFeatures: nextSeen,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not persist feature badge read state:', error);
  }
}

export async function deleteMemoryPost(post: MemoryPost): Promise<void> {
  try {
    await deleteDoc(doc(db, 'posts', post.postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${post.postId}`);
  }

  if (post.storagePath && auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      await fetch('/api/storage/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ storagePath: post.storagePath }),
      });
    } catch (storageErr) {
      console.warn('Could not delete media object from Supabase Storage:', storageErr);
    }
  }
}

export async function saveArchiveDayTitle(params: {
  date: string;
  year: number;
  month: number;
  day: number;
  title: string;
  userId: string;
  exists: boolean;
}): Promise<void> {
  const cleanTitle = params.title.trim().slice(0, MAX_DAY_TITLE_LENGTH);
  if (!cleanTitle) {
    throw new Error('O título do dia não pode ficar vazio.');
  }

  const dayRef = doc(db, 'archiveDays', params.date);
  try {
    if (params.exists) {
      await updateDoc(dayRef, {
        title: cleanTitle,
        updatedBy: params.userId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(dayRef, {
        date: params.date,
        year: params.year,
        month: params.month,
        day: params.day,
        title: cleanTitle,
        visibility: 'couple',
        updatedBy: params.userId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `archiveDays/${params.date}`);
  }
}

export async function updateOwnUserProfile(params: {
  profile: UserProfile;
  bio: string;
  avatarFile?: File | null;
}): Promise<void> {
  const cleanBio = params.bio.trim().slice(0, MAX_BIO_LENGTH);
  let nextPhotoURL = params.profile.photoURL || '';

  if (params.avatarFile) {
    if (params.avatarFile.size > MAX_AVATAR_BYTES) {
      throw new Error('A fotografia de perfil não pode exceder 5 MB.');
    }
    const avatarMeta = inferMediaFileMeta(params.avatarFile);
    if (!avatarMeta || avatarMeta.kind !== 'image') {
      throw new Error('Seleccione um ficheiro de imagem válido para o perfil.');
    }
    const uploaded = await uploadFileToSupabaseWithProgress({
      folder: 'avatars',
      file: params.avatarFile,
      contentType: avatarMeta.contentType,
    });
    nextPhotoURL = uploaded.publicUrl;
  }

  try {
    await updateDoc(doc(db, 'users', params.profile.userId), {
      bio: cleanBio,
      photoURL: nextPhotoURL.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.profile.userId}`);
  }
}
