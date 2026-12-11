import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

dotenv.config();

interface FirebaseAppletConfigFile {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfigFile {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfigFile;
  } catch {
    return {};
  }
}

const appletFirebaseConfig = loadFirebaseAppletConfig();
const PORT = Number(process.env.PORT || 3000);
const FIREBASE_PROJECT_ID =
  process.env.VITE_FIREBASE_PROJECT_ID || appletFirebaseConfig.projectId || 'gen-lang-client-0308276179';
const FIREBASE_DATABASE_ID =
  process.env.VITE_FIREBASE_DATABASE_ID || appletFirebaseConfig.firestoreDatabaseId;

const OFICIO_NORMALIZED = 'oficio faustino rachide';
const ALICE_NORMALIZED = 'alice samuel banda';
const FAVORITE_FOOD_NORMALIZED = 'massa';

const RECOVERY_WINDOW_MS = 15 * 60 * 1000;
const RECOVERY_MAX_ATTEMPTS = 8;
const recoveryAttempts = new Map<string, { count: number; resetAt: number }>();

function getAdminServices() {
  const adminApp = getApps().length
    ? getApp()
    : initializeApp({ projectId: FIREBASE_PROJECT_ID });
  const adminAuth = getAuth(adminApp);
  const adminDb =
    FIREBASE_DATABASE_ID && FIREBASE_DATABASE_ID !== '(default)'
      ? getFirestore(adminApp, FIREBASE_DATABASE_ID)
      : getFirestore(adminApp);
  return { adminAuth, adminDb };
}

function normalizeAnswer(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidEmail(email: string): boolean {
  return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function generatePartnerPassword(role: 'oficio' | 'alice'): string {
  const prefix = role === 'alice' ? 'Alice' : 'Oficio';
  const digits = crypto.randomInt(0, 1000).toString().padStart(3, '0');
  return `${prefix}${digits}`;
}

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  for (const [k, entry] of recoveryAttempts.entries()) {
    if (entry.resetAt <= now) {
      recoveryAttempts.delete(k);
    }
  }
  const existing = recoveryAttempts.get(key);
  if (!existing || existing.resetAt <= now) {
    recoveryAttempts.set(key, { count: 1, resetAt: now + RECOVERY_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= RECOVERY_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function isAdminIamError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown; errorInfo?: { code?: unknown } };
  const code = String(record.code ?? record.errorInfo?.code ?? '').toLowerCase();
  const message = String(record.message ?? '').toLowerCase();
  return (
    code === '5' ||
    code === '7' ||
    code === '14' ||
    code === '16' ||
    code === 'permission-denied' ||
    code === 'not-found' ||
    code === 'unavailable' ||
    code === 'unauthenticated' ||
    code.startsWith('app/') ||
    code === 'auth/insufficient-permission' ||
    code === 'auth/internal-error' ||
    message.includes('permission_denied') ||
    message.includes('permission') ||
    message.includes('api has not been used') ||
    message.includes('insufficient') ||
    message.includes('unauthenticated') ||
    message.includes('unavailable') ||
    message.includes('not_found') ||
    message.includes('access token') ||
    message.includes('credential') ||
    message.includes('metadata') ||
    message.includes('identitytoolkit')
  );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'VAMOS AMOR!', storage: 'google-drive' });
  });

  app.post('/api/auth/recover-password', async (req, res) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Pedido inválido.' });
        return;
      }

      const rawRole = body.role;
      const rawEmail = body.email;
      const rawPartnerName = body.partnerName;
      const rawFavoriteFood = body.favoriteFood;

      if (
        (rawRole !== 'oficio' && rawRole !== 'alice') ||
        typeof rawEmail !== 'string' ||
        typeof rawPartnerName !== 'string' ||
        typeof rawFavoriteFood !== 'string' ||
        rawPartnerName.length > 200 ||
        rawFavoriteFood.length > 100
      ) {
        res.status(400).json({ error: 'Preencha todos os campos correctamente.' });
        return;
      }

      const role: 'oficio' | 'alice' = rawRole;
      const normalizedEmail = rawEmail.trim().toLowerCase();
      if (!isValidEmail(normalizedEmail)) {
        res.status(400).json({ error: 'Introduza um endereço de e-mail Gmail válido.' });
        return;
      }

      const emailHash = sha256Hex(normalizedEmail);
      const rateKey = `${req.ip || 'unknown'}:${emailHash}`;
      const limitCheck = checkRateLimit(rateKey);
      if (!limitCheck.allowed) {
        res.status(429).json({
          error: `Demasiadas tentativas seguidas. Aguarde ${Math.ceil(limitCheck.retryAfterSec / 60)} minuto(s) e tente novamente.`,
        });
        return;
      }

      const expectedPartner = role === 'alice' ? OFICIO_NORMALIZED : ALICE_NORMALIZED;
      if (normalizeAnswer(rawPartnerName) !== expectedPartner) {
        res.status(403).json({
          error: 'O nome completo do parceiro não está correcto. Tente novamente.',
        });
        return;
      }

      if (normalizeAnswer(rawFavoriteFood) !== FAVORITE_FOOD_NORMALIZED) {
        res.status(403).json({
          error: 'A resposta sobre o prato favorito não está correcta. Tente novamente.',
        });
        return;
      }

      try {
        const { adminAuth, adminDb } = getAdminServices();

        // Ensure email is not permanently blocked
        const blockedSnap = await adminDb.doc(`blockedEmails/${emailHash}`).get();
        if (blockedSnap.exists) {
          res.status(403).json({
            error: 'Este e-mail foi bloqueado permanentemente e não pode recuperar senha.',
          });
          return;
        }

        // Verify ownership against slots/{role}
        const slotSnap = await adminDb.doc(`slots/${role}`).get();
        if (!slotSnap.exists) {
          res.status(404).json({
            error: 'Esta conta ainda não foi criada. Utilize a opção "Criar conta".',
          });
          return;
        }

        const slotData = slotSnap.data() as { uid?: string; emailHash?: string } | undefined;
        if (!slotData?.uid) {
          res.status(404).json({ error: 'Registo da conta não encontrado.' });
          return;
        }

        if (slotData.emailHash && slotData.emailHash !== emailHash) {
          res.status(403).json({
            error: 'O e-mail indicado não corresponde à conta seleccionada.',
          });
          return;
        }

        const userRecord = await adminAuth.getUser(slotData.uid);
        if ((userRecord.email || '').trim().toLowerCase() !== normalizedEmail) {
          res.status(403).json({
            error: 'O e-mail indicado não corresponde à conta seleccionada.',
          });
          return;
        }

        const newPassword = generatePartnerPassword(role);
        await adminAuth.updateUser(userRecord.uid, { password: newPassword });

        res.json({
          role,
          email: normalizedEmail,
          password: newPassword,
        });
      } catch (adminErr: unknown) {
        const adminCode =
          adminErr && typeof adminErr === 'object' && 'code' in adminErr
            ? String((adminErr as { code?: unknown }).code || '')
            : '';
        if (adminCode === 'auth/user-not-found') {
          res.status(404).json({
            error: 'Não foi encontrada uma conta de autenticação para este utilizador.',
          });
          return;
        }
        if (isAdminIamError(adminErr)) {
          res.status(403).json({
            code: 'ADMIN_IAM_REQUIRED',
            error:
              'O servidor ainda precisa de autorização IAM no projeto Firebase (Firebase Auth Admin e Cloud Datastore User) para redefinir a senha automaticamente.',
          });
          return;
        }
        res.status(403).json({
          code: 'ADMIN_IAM_REQUIRED',
          error:
            'O servidor não conseguiu aceder ao módulo administrativo do Firebase neste ambiente. Utilize o botão abaixo para redefinir a senha pelo seu Gmail.',
        });
      }
    } catch (err: unknown) {
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: unknown }).name || 'Error')
          : 'Error';
      console.error('[recover-password] unexpected error:', errName);
      res.status(500).json({
        error: 'Não foi possível concluir a recuperação da senha. Tente novamente.',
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
