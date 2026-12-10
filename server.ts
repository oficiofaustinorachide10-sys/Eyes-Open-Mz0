import express from 'express';
import path from 'path';
import { readFileSync } from 'fs';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { getApps, getApp, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';

dotenv.config();

const firebaseConfig = JSON.parse(readFileSync('./firebase-applet-config.json', 'utf8'));
const adminApp = getApps().length
  ? getApp()
  : initializeAdminApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAdminAuth(adminApp);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_SUPABASE_BUCKET = 'vamos-amor-media';
const MAX_MEMORY_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_AVATAR_UPLOAD_BYTES = 5 * 1024 * 1024;

const ensuredBuckets = new Set<string>();

function getSupabaseStorageConfig(): {
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket: string;
} {
  const rawUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const rawBucket = (process.env.SUPABASE_STORAGE_BUCKET || DEFAULT_SUPABASE_BUCKET).trim();

  if (!rawUrl || !serviceRoleKey) {
    const err = new Error(
      'O armazenamento Supabase ainda não foi configurado no servidor. Adicione SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nas variáveis de ambiente.'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    const err = new Error('A variável SUPABASE_URL configurada não é um endereço válido.') as Error & { status?: number };
    err.status = 500;
    throw err;
  }

  if (parsedUrl.protocol !== 'https:' && !(parsedUrl.protocol === 'http:' && parsedUrl.hostname === 'localhost')) {
    const err = new Error('SUPABASE_URL deve utilizar HTTPS.') as Error & { status?: number };
    err.status = 500;
    throw err;
  }

  const safeBucket = rawBucket.replace(/[^a-zA-Z0-9._-]/g, '') || DEFAULT_SUPABASE_BUCKET;
  return {
    supabaseUrl: parsedUrl.origin,
    serviceRoleKey,
    bucket: safeBucket,
  };
}

async function isCoupleSlotOwner(uid: string, idToken: string): Promise<boolean> {
  const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  const projectId = encodeURIComponent(firebaseConfig.projectId);

  for (const slotId of ['oficio', 'alice'] as const) {
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/slots/${slotId}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (res.ok) {
      const docJson = (await res.json()) as {
        fields?: { uid?: { stringValue?: string } };
      };
      if (docJson.fields?.uid?.stringValue === uid) {
        return true;
      }
    }
  }
  return false;
}

async function verifyCoupleCaller(req: express.Request): Promise<{ uid: string }> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const err = new Error('Autenticação obrigatória.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    const err = new Error('Token de autenticação inválido.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch {
    const err = new Error('Sessão expirada ou inválida. Volte a iniciar sessão.') as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  if (!decoded.email_verified) {
    const err = new Error('A conta Google precisa de ter o e-mail verificado.') as Error & { status?: number };
    err.status = 403;
    throw err;
  }

  const authorized = await isCoupleSlotOwner(decoded.uid, idToken);
  if (!authorized) {
    const err = new Error('Acesso exclusivo aos dois participantes autorizados.') as Error & { status?: number };
    err.status = 403;
    throw err;
  }

  return { uid: decoded.uid };
}

async function ensureSupabaseBucket(supabaseUrl: string, serviceRoleKey: string, bucket: string): Promise<void> {
  if (ensuredBuckets.has(bucket)) return;

  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  const getRes = await fetch(`${supabaseUrl}/storage/v1/bucket/${encodeURIComponent(bucket)}`, {
    method: 'GET',
    headers,
  });

  if (getRes.ok) {
    const existing = (await getRes.json()) as { public?: boolean };
    if (!existing.public) {
      await fetch(`${supabaseUrl}/storage/v1/bucket/${encodeURIComponent(bucket)}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          id: bucket,
          name: bucket,
          public: true,
          file_size_limit: MAX_MEMORY_UPLOAD_BYTES,
          allowed_mime_types: ['image/*', 'video/*'],
        }),
      });
    }
    ensuredBuckets.add(bucket);
    return;
  }

  if (getRes.status === 404 || getRes.status === 400) {
    const createRes = await fetch(`${supabaseUrl}/storage/v1/bucket`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: bucket,
        name: bucket,
        public: true,
        file_size_limit: MAX_MEMORY_UPLOAD_BYTES,
        allowed_mime_types: ['image/*', 'video/*'],
      }),
    });

    if (!createRes.ok && createRes.status !== 409) {
      const errText = await createRes.text();
      throw new Error(`Falha ao preparar o bucket no Supabase (${createRes.status}): ${errText}`);
    }
    ensuredBuckets.add(bucket);
    return;
  }

  const errText = await getRes.text();
  throw new Error(`Erro ao consultar o Supabase Storage (${getRes.status}): ${errText}`);
}

function encodeStoragePath(storagePath: string): string {
  return storagePath.split('/').map((seg) => encodeURIComponent(seg)).join('/');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'VAMOS AMOR!' });
  });

  app.post('/api/storage/sign-upload', async (req, res) => {
    try {
      const { uid } = await verifyCoupleCaller(req);
      const { supabaseUrl, serviceRoleKey, bucket } = getSupabaseStorageConfig();

      const { folder, postId, fileName, contentType, fileSize } = req.body || {};
      if (folder !== 'memories' && folder !== 'avatars') {
        return res.status(400).json({ error: 'Pasta de destino inválida.' });
      }

      if (typeof contentType !== 'string' || !/^(image|video)\/[a-zA-Z0-9.+_-]+$/.test(contentType)) {
        return res.status(400).json({ error: 'Tipo de ficheiro não suportado.' });
      }
      if (folder === 'avatars' && !contentType.startsWith('image/')) {
        return res.status(400).json({ error: 'A foto de perfil tem de ser uma imagem válida.' });
      }

      const maxAllowed = folder === 'avatars' ? MAX_AVATAR_UPLOAD_BYTES : MAX_MEMORY_UPLOAD_BYTES;
      if (typeof fileSize !== 'number' || !Number.isFinite(fileSize) || fileSize <= 0 || fileSize > maxAllowed) {
        return res.status(400).json({
          error:
            folder === 'avatars'
              ? 'A fotografia de perfil não pode ultrapassar 5 MB.'
              : 'O ficheiro ultrapassa o limite máximo de 50 MB.',
        });
      }

      const rawBaseName = typeof fileName === 'string' ? path.basename(fileName) : 'media';
      const cleanName = rawBaseName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || `media_${Date.now()}`;

      let storagePath = '';
      if (folder === 'memories') {
        if (typeof postId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(postId)) {
          return res.status(400).json({ error: 'Identificador da memória inválido.' });
        }
        storagePath = `memories/${uid}/${postId}/${cleanName}`;
      } else {
        storagePath = `avatars/${uid}/${Date.now()}_${cleanName}`;
      }

      await ensureSupabaseBucket(supabaseUrl, serviceRoleKey, bucket);

      const encodedPath = encodeStoragePath(storagePath);
      const signEndpoint = `${supabaseUrl}/storage/v1/object/upload/sign/${encodeURIComponent(bucket)}/${encodedPath}`;
      const signRes = await fetch(signEndpoint, {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
          'x-upsert': 'true',
        },
        body: JSON.stringify({}),
      });

      if (!signRes.ok) {
        const details = await signRes.text();
        console.error('Supabase sign-upload error:', signRes.status, details);
        return res.status(502).json({
          error: 'Não foi possível autorizar o envio do ficheiro no Supabase Storage.',
        });
      }

      const signJson = (await signRes.json()) as { url?: string };
      const relUrl = String(signJson?.url || '');
      if (!relUrl) {
        return res.status(502).json({
          error: 'O Supabase Storage não devolveu um endereço de envio válido.',
        });
      }

      const signedUploadUrl = relUrl.startsWith('http')
        ? relUrl
        : `${supabaseUrl}/storage/v1${relUrl.startsWith('/') ? '' : '/'}${relUrl}`;
      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodedPath}`;

      return res.json({
        signedUploadUrl,
        publicUrl,
        storagePath,
      });
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : 500;
      return res.status(status).json({
        error: err?.message || 'Erro ao preparar o envio para o Supabase Storage.',
      });
    }
  });

  app.post('/api/storage/delete', async (req, res) => {
    try {
      const { uid } = await verifyCoupleCaller(req);
      const { supabaseUrl, serviceRoleKey, bucket } = getSupabaseStorageConfig();

      const { storagePath } = req.body || {};
      if (
        typeof storagePath !== 'string' ||
        storagePath.includes('..') ||
        storagePath.includes('//') ||
        !/^(memories|avatars)\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._/-]+$/.test(storagePath)
      ) {
        return res.status(400).json({ error: 'Caminho de ficheiro inválido.' });
      }

      const pathParts = storagePath.split('/');
      if (pathParts[1] !== uid) {
        return res.status(403).json({ error: 'Apenas o autor pode apagar este ficheiro.' });
      }

      const encodedPath = encodeStoragePath(storagePath);
      const delRes = await fetch(
        `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`,
        {
          method: 'DELETE',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
        }
      );

      if (!delRes.ok && delRes.status !== 404) {
        const details = await delRes.text();
        console.warn('Supabase delete object warning:', delRes.status, details);
      }

      return res.json({ deleted: true });
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : 500;
      return res.status(status).json({
        error: err?.message || 'Erro ao remover o ficheiro do Supabase Storage.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VAMOS AMOR! server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
});
