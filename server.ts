import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';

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
const DAUGHTER_NAME_NORMALIZED = 'tayamikah';
const FAVORITE_FOOD_NORMALIZED = 'massa';

const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_FAILED_ATTEMPTS = 6;
const failedQuestionAttempts = new Map<string, { count: number; resetAt: number }>();

function normalizeAnswer(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function checkIpRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  for (const [k, entry] of failedQuestionAttempts.entries()) {
    if (entry.resetAt <= now) {
      failedQuestionAttempts.delete(k);
    }
  }
  const existing = failedQuestionAttempts.get(key);
  if (existing && existing.resetAt > now && existing.count >= AUTH_MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const existing = failedQuestionAttempts.get(key);
  if (!existing || existing.resetAt <= now) {
    failedQuestionAttempts.set(key, { count: 1, resetAt: now + AUTH_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

function clearFailedAttempts(key: string): void {
  failedQuestionAttempts.delete(key);
}

function deriveInternalRoleCredentials(role: 'oficio' | 'alice'): {
  internalAccount: string;
  internalSecret: string;
} {
  const seed =
    process.env.AUTH_SESSION_SECRET ||
    `vamos-amor-exclusive:${FIREBASE_PROJECT_ID}:${FIREBASE_DATABASE_ID || 'default'}`;
  const internalAccount = `${role}@vamos-amor.internal`;
  const internalSecret = crypto
    .createHmac('sha256', seed)
    .update(`couple-slot:${role}:v1`)
    .digest('hex')
    .slice(0, 48);
  return { internalAccount, internalSecret };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'VAMOS AMOR!', storage: 'google-drive' });
  });

  app.post('/api/auth/verify-name-questions', (req, res) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Pedido inválido.' });
        return;
      }

      const rawFullName = body.fullName;
      const rawDaughterName = body.daughterName;
      const rawPartnerName = body.partnerName;
      const rawFavoriteFood = body.favoriteFood;

      if (
        typeof rawFullName !== 'string' ||
        typeof rawDaughterName !== 'string' ||
        typeof rawPartnerName !== 'string' ||
        typeof rawFavoriteFood !== 'string' ||
        rawFullName.length > 200 ||
        rawDaughterName.length > 200 ||
        rawPartnerName.length > 200 ||
        rawFavoriteFood.length > 100
      ) {
        res.status(400).json({ error: 'Preencha todas as respostas correctamente.' });
        return;
      }

      const normalizedName = normalizeAnswer(rawFullName);
      let role: 'oficio' | 'alice' | null = null;
      let fullName: string | null = null;
      if (normalizedName === OFICIO_NORMALIZED) {
        role = 'oficio';
        fullName = 'Ofício Faustino Rachide';
      } else if (normalizedName === ALICE_NORMALIZED) {
        role = 'alice';
        fullName = 'Alice Samuel Banda';
      }

      if (!role || !fullName) {
        res.status(403).json({ error: 'NOME INVÁLIDO' });
        return;
      }

      const rateKey = `${req.ip || 'unknown'}:${role}`;
      const limitCheck = checkIpRateLimit(rateKey);
      if (!limitCheck.allowed) {
        res.status(429).json({
          error: `Demasiadas tentativas falhadas. Aguarde ${Math.ceil(limitCheck.retryAfterSec / 60)} minuto(s) antes de tentar novamente.`,
        });
        return;
      }

      if (normalizeAnswer(rawDaughterName) !== DAUGHTER_NAME_NORMALIZED) {
        recordFailedAttempt(rateKey);
        res.status(403).json({
          error: 'O nome da vossa futura filha não está correcto.',
        });
        return;
      }

      const expectedPartner = role === 'alice' ? OFICIO_NORMALIZED : ALICE_NORMALIZED;
      if (normalizeAnswer(rawPartnerName) !== expectedPartner) {
        recordFailedAttempt(rateKey);
        res.status(403).json({
          error:
            role === 'alice'
              ? 'O nome completo do seu parceiro não está correcto.'
              : 'O nome completo da sua parceira não está correcto.',
        });
        return;
      }

      if (normalizeAnswer(rawFavoriteFood) !== FAVORITE_FOOD_NORMALIZED) {
        recordFailedAttempt(rateKey);
        res.status(403).json({
          error: 'O prato favorito indicado não está correcto.',
        });
        return;
      }

      clearFailedAttempts(rateKey);
      const creds = deriveInternalRoleCredentials(role);
      res.json({
        role,
        fullName,
        internalAccount: creds.internalAccount,
        internalSecret: creds.internalSecret,
      });
    } catch (err: unknown) {
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: unknown }).name || 'Error')
          : 'Error';
      console.error('[verify-name-questions] unexpected error:', errName);
      res.status(500).json({
        error: 'Não foi possível validar as respostas. Tente novamente.',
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
