import {
  collection,
  deleteDoc,
  doc,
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
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { db, storage } from './firebase';
import { handleFirestoreError, OperationType } from './errorHandler';
import { buildDayParts } from './dateUtils';
import {
  ArchiveDayMeta,
  MediaType,
  MemoryPost,
  PostReaction,
  PostType,
  PostViewRecord,
  ReactionType,
  UserProfile,
} from '../types';

export const MAX_TEXT_LENGTH = 5000;
export const MAX_BIO_LENGTH = 300;
export const MAX_DAY_TITLE_LENGTH = 120;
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

function uploadFileWithProgress(
  storagePath: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const fileRef = ref(storage, storagePath);
    const task = uploadBytesResumable(fileRef, file, {
      contentType: file.type || 'application/octet-stream',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(pct);
        }
      },
      (error) => {
        reject(error);
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function createMemoryPost(params: {
  author: UserProfile;
  text: string;
  file: File | null;
  onProgress?: (pct: number) => void;
}): Promise<MemoryPost> {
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

    const isImage = params.file.type.startsWith('image/');
    const isVideo = params.file.type.startsWith('video/');

    if (!isImage && !isVideo) {
      throw new Error('Formato não suportado. Seleccione apenas fotografias ou vídeos.');
    }

    const cleanName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    storagePath = `memories/${params.author.userId}/${postId}/${cleanName}`;

    try {
      mediaURL = await uploadFileWithProgress(storagePath, params.file, params.onProgress);
    } catch (storageErr: any) {
      console.error('Firebase Storage upload error:', storageErr);
      if (storageErr?.code === 'storage/unauthorized') {
        throw new Error(
          'Permissão negada no Firebase Storage. Verifique as regras de armazenamento no Firebase Console.'
        );
      }
      throw new Error('Não foi possível enviar o ficheiro para o Firebase Storage. Tente novamente.');
    }

    mediaType = isImage ? 'image' : 'video';
    if (isImage) {
      type = trimmedText ? 'photo_text' : 'photo';
    } else {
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

export async function togglePostReaction(params: {
  postId: string;
  user: UserProfile;
  reactionType: ReactionType;
  existingReaction?: PostReaction | null;
}): Promise<void> {
  const reactionId = `${params.postId}__${params.user.userId}`;
  const reactionRef = doc(db, 'reactions', reactionId);

  try {
    if (params.existingReaction) {
      if (params.existingReaction.reactionType === params.reactionType) {
        await deleteDoc(reactionRef);
      } else {
        await updateDoc(reactionRef, {
          reactionType: params.reactionType,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(reactionRef, {
        reactionId,
        postId: params.postId,
        userId: params.user.userId,
        userRole: params.user.role,
        userName: params.user.fullName,
        reactionType: params.reactionType,
        visibility: 'couple',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reactions/${reactionId}`);
  }
}

export async function deleteMemoryPost(post: MemoryPost): Promise<void> {
  try {
    await deleteDoc(doc(db, 'posts', post.postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${post.postId}`);
  }

  if (post.storagePath) {
    try {
      await deleteObject(ref(storage, post.storagePath));
    } catch (storageErr: any) {
      if (storageErr?.code !== 'storage/object-not-found') {
        console.warn('Could not delete media object from Storage:', storageErr);
      }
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
    if (!params.avatarFile.type.startsWith('image/')) {
      throw new Error('Seleccione um ficheiro de imagem válido para o perfil.');
    }
    const cleanName = params.avatarFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `avatars/${params.profile.userId}/${Date.now()}_${cleanName}`;
    try {
      nextPhotoURL = await uploadFileWithProgress(path, params.avatarFile);
    } catch (storageErr: any) {
      console.error('Firebase Storage avatar upload error:', storageErr);
      if (storageErr?.code === 'storage/unauthorized') {
        throw new Error(
          'Permissão negada no Firebase Storage. Verifique as regras de armazenamento no Firebase Console.'
        );
      }
      throw new Error('Não foi possível enviar a fotografia para o Firebase Storage. Tente novamente.');
    }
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
