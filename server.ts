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
const AUTHORIZED_OFICIO_EMAIL = 'oficiofaustinorachide10@gmail.com';
const ALICE_FULL_NAME = 'Alice Samuel Banda';
const ALICE_INVITE_CODE = 'alice123';

function normalizeAnswer(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsWord(answer: string, targetWord: string): boolean {
  const normalized = normalizeAnswer(answer);
  if (!normalized) return false;
  const tokens = normalized.split(' ');
  return tokens.includes(targetWord);
}

async function verifyCallerToken(req: express.Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Token de autenticação em falta.');
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    throw new Error('Token de autenticação inválido.');
  }
  return await adminAuth.verifyIdToken(idToken);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'VAMOS AMOR!' });
  });

  app.post('/api/auth/verify-alice-answers', async (req, res) => {
    try {
      const decoded = await verifyCallerToken(req);

      if (!decoded.email_verified) {
        return res.status(403).json({
          verified: false,
          message: 'A conta Google precisa de ter o e-mail verificado.'
        });
      }

      const { fullName, answer1, answer2, answer3 } = req.body || {};
      if (typeof fullName !== 'string' || normalizeAnswer(fullName) !== normalizeAnswer(ALICE_FULL_NAME)) {
        return res.status(403).json({
          verified: false,
          message: 'Apenas o nome autorizado Alice Samuel Banda pode realizar esta verificação.'
        });
      }

      const q1Ok = typeof answer1 === 'string' && containsWord(answer1, 'massa');
      const q2Ok = typeof answer2 === 'string' && containsWord(answer2, 'massa');
      const q3Ok = typeof answer3 === 'string' && containsWord(answer3, 'tayamikah');

      if (!q1Ok || !q2Ok || !q3Ok) {
        return res.status(400).json({
          verified: false,
          errors: {
            answer1: !q1Ok,
            answer2: !q2Ok,
            answer3: !q3Ok
          },
          message: 'Alguma das respostas não está correcta. Pense com carinho e tente novamente.'
        });
      }

      return res.json({
        verified: true,
        inviteCode: ALICE_INVITE_CODE,
        message: 'Parabéns, Alice! ❤️'
      });
    } catch (error: any) {
      console.error('Erro na verificação das respostas de Alice:', error);
      return res.status(401).json({
        verified: false,
        message: 'Sessão inválida ou expirada. Por favor, inicie sessão com Google novamente.'
      });
    }
  });

  app.post('/api/auth/verify-alice-code', async (req, res) => {
    try {
      const decoded = await verifyCallerToken(req);

      if (!decoded.email_verified) {
        return res.status(403).json({
          valid: false,
          message: 'A conta Google precisa de ter o e-mail verificado.'
        });
      }

      const { fullName, code } = req.body || {};
      if (typeof fullName !== 'string' || normalizeAnswer(fullName) !== normalizeAnswer(ALICE_FULL_NAME)) {
        return res.status(403).json({
          valid: false,
          message: 'Identidade não autorizada para concluir a associação de Alice.'
        });
      }

      if (typeof code !== 'string' || code.trim().toLowerCase() !== ALICE_INVITE_CODE) {
        return res.status(400).json({
          valid: false,
          message: 'Código de convite inválido.'
        });
      }

      return res.json({ valid: true });
    } catch (error: any) {
      console.error('Erro na validação do código de convite:', error);
      return res.status(401).json({
        valid: false,
        message: 'Sessão inválida ou expirada.'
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
