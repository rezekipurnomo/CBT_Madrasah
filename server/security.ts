import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type {
  Exam,
  ExamResult,
  ExamSession,
  Question,
  StudentAnswer,
  User,
  UserRole
} from '../src/types.ts';

// Ephemeral in-memory fallback if SESSION_SECRET env var is not configured
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface AuthTokenPayload {
  userId: string;
  username: string;
  role: UserRole;
  studentId?: string;
  teacherId?: string;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthTokenPayload;
}

export function hashPassword(plainPassword: string): string {
  const password = String(plainPassword || '123456');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  const password = String(plainPassword || '');
  if (!storedHash) return false;

  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    const expected = Buffer.from(hexHash, 'hex');
    const actual = crypto.scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  }

  // Fallback constant-time digest comparison for legacy plain entries
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(storedHash).digest();
  return crypto.timingSafeEqual(a, b);
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function signAuthToken(user: User): string {
  const payload: AuthTokenPayload = {
    userId: user.id,
    username: user.username,
    role: user.role,
    studentId: user.studentId,
    teacherId: user.teacherId,
    exp: Date.now() + TOKEN_TTL_MS
  };
  const headerB64 = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'CBT' }));
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  return `${headerB64}.${payloadB64}.${toBase64Url(signature)}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const expectedB64 = toBase64Url(expectedSig);

    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expectedB64, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const payload = JSON.parse(fromBase64Url(payloadB64)) as AuthTokenPayload;
    if (!payload || !payload.userId || !payload.role || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ success: false, message: 'Sesi autentikasi diperlukan. Silakan login kembali.' });
    return;
  }
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ success: false, message: 'Token sesi tidak valid atau telah kedaluwarsa.' });
    return;
  }
  req.authUser = payload;
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ success: false, message: 'Autentikasi diperlukan.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ success: false, message: 'Anda tidak memiliki hak akses untuk tindakan ini.' });
      return;
    }
    next();
  };
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Strips all answer keys, rubrics, and ground-truth pairings before sending questions to student browsers.
 */
export function sanitizeQuestionForStudent(
  q: Question,
  optionsOrder?: string[],
  matchingOptions?: string[]
): Question {
  let cleanOptions = q.options
    ? q.options.map((opt) => ({
        id: opt.id,
        text: opt.text,
        image: opt.image
      }))
    : undefined;

  if (cleanOptions && optionsOrder && optionsOrder.length > 0) {
    const orderMap = new Map(optionsOrder.map((id, idx) => [id, idx]));
    cleanOptions = [...cleanOptions].sort((a, b) => {
      const ia = orderMap.has(a.id) ? orderMap.get(a.id)! : 999;
      const ib = orderMap.has(b.id) ? orderMap.get(b.id)! : 999;
      return ia - ib;
    });
  }

  const cleanTrueFalse = q.trueFalseStatements
    ? q.trueFalseStatements.map((stmt) => ({
        id: stmt.id,
        statement: stmt.statement,
        correctValue: false // placeholder overwritten on UI; never real answer key
      }))
    : undefined;

  const currentMatchTargets = q.matchingPairs
    ? q.matchingPairs.map((p) => String(p.match || '').trim()).filter(Boolean)
    : [];
  const hasValidMatchingOrder =
    Array.isArray(matchingOptions) &&
    currentMatchTargets.length > 0 &&
    matchingOptions.length === currentMatchTargets.length &&
    (() => {
      const counts = new Map<string, number>();
      for (const m of currentMatchTargets) {
        counts.set(m, (counts.get(m) || 0) + 1);
      }
      for (const item of matchingOptions) {
        const clean = String(item || '').trim();
        const prev = counts.get(clean) || 0;
        if (prev <= 0) return false;
        counts.set(clean, prev - 1);
      }
      return true;
    })();

  const shuffledMatches =
    currentMatchTargets.length > 0
      ? hasValidMatchingOrder
        ? matchingOptions!.map((m) => String(m || '').trim())
        : shuffleArray(currentMatchTargets)
      : undefined;

  const cleanMatchingPairs = q.matchingPairs
    ? q.matchingPairs.map((p) => ({
        id: p.id,
        premise: p.premise,
        match: '' // Ground-truth match stripped from student payload
      }))
    : undefined;

  return {
    id: q.id,
    bankId: q.bankId,
    nomorUrut: q.nomorUrut,
    tipe: q.tipe,
    pertanyaan: q.pertanyaan,
    mediaType: q.mediaType,
    mediaUrl: q.mediaUrl,
    rumusMath: q.rumusMath,
    options: cleanOptions,
    trueFalseStatements: cleanTrueFalse,
    matchingPairs: cleanMatchingPairs,
    shuffledMatches,
    bobot: q.bobot,
    tingkatKesulitan: q.tingkatKesulitan,
    kompetensi: q.kompetensi,
    materi: q.materi
  };
}

export function sanitizeExamForStudent(exam: Exam, bankQuestionCount?: number): Exam {
  const resolvedCount =
    exam.jumlahSoal && exam.jumlahSoal > 0
      ? bankQuestionCount && bankQuestionCount > 0
        ? Math.min(exam.jumlahSoal, bankQuestionCount)
        : exam.jumlahSoal
      : bankQuestionCount ?? 0;

  return {
    ...exam,
    jumlahSoal: resolvedCount,
    token: exam.useToken ? 'PROTECTED' : ''
  };
}

export function computeAuthoritativeRemainingSeconds(session: ExamSession, nowMs = Date.now()): number {
  if (session.status !== 'sedang_mengerjakan') {
    return Math.max(0, Number(session.remainingSeconds) || 0);
  }
  const lastTick = Number(session.serverLastTickAt);
  const currentRem = Math.max(0, Number(session.remainingSeconds) || 0);
  if (!Number.isFinite(lastTick) || lastTick <= 0) {
    return currentRem;
  }
  const elapsedSec = Math.max(0, Math.floor((nowMs - lastTick) / 1000));
  return Math.max(0, currentRem - elapsedSec);
}

/**
 * Safely merges incoming client/offline answers into authoritative server answers
 * without overwriting already-answered questions with empty placeholders.
 */
export function mergeAnswersSafely(
  existingAnswers: { [qId: string]: StudentAnswer } | undefined,
  incomingAnswers: { [qId: string]: StudentAnswer } | undefined
): { [qId: string]: StudentAnswer } {
  const result: { [qId: string]: StudentAnswer } = { ...(existingAnswers || {}) };
  if (!incomingAnswers || typeof incomingAnswers !== 'object') {
    return result;
  }

  for (const [qId, incoming] of Object.entries(incomingAnswers)) {
    if (!incoming || typeof incoming !== 'object') continue;
    const existing = result[qId];
    if (!existing) {
      result[qId] = incoming;
      continue;
    }

    if (incoming.isAnswered && !existing.isAnswered) {
      result[qId] = {
        ...incoming,
        ...(existing.scoreEarned !== undefined ? { scoreEarned: existing.scoreEarned } : {}),
        ...(existing.feedback !== undefined ? { feedback: existing.feedback } : {})
      };
    } else if (!incoming.isAnswered && existing.isAnswered) {
      result[qId] = {
        ...existing,
        isFlagged: incoming.isFlagged ?? existing.isFlagged
      };
    } else {
      const existingTime = existing.savedAt ? Date.parse(existing.savedAt.replace(' ', 'T')) : 0;
      const incomingTime = incoming.savedAt ? Date.parse(incoming.savedAt.replace(' ', 'T')) : 0;
      const useIncoming =
        Number.isFinite(incomingTime) && (!Number.isFinite(existingTime) || incomingTime >= existingTime);
      const chosen = useIncoming ? incoming : existing;
      result[qId] = {
        ...chosen,
        ...(existing.scoreEarned !== undefined && chosen.scoreEarned === undefined
          ? { scoreEarned: existing.scoreEarned }
          : {}),
        ...(existing.feedback !== undefined && chosen.feedback === undefined
          ? { feedback: existing.feedback }
          : {})
      };
    }
  }

  return result;
}

export function roundScore(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

/**
 * Authoritative server-side exam grading using ground-truth keys in SQLite.
 */
export function gradeSessionOnServer(
  session: ExamSession,
  exam: Exam,
  allQuestions: Question[],
  autoSubmit = false,
  options?: {
    preserveFinishedAt?: boolean;
    existingEssayScore?: number;
    existingEssayGraded?: boolean;
  }
): { updatedSession: ExamSession; resultRecord: ExamResult } {
  let benarCount = 0;
  let salahCount = 0;
  let kosongCount = 0;
  let scoreObjektif = 0;
  let scoreEssayFromAnswers = 0;
  let hasAnyEssayAnswerScore = false;
  let hasEssay = false;

  const qMap = new Map(allQuestions.map((q) => [q.id, q]));
  const updatedAnswers: { [qId: string]: StudentAnswer } = { ...(session.answers || {}) };

  const bankQuestionIds = allQuestions.filter((q) => q.bankId === exam.bankId).map((q) => q.id);
  const answerQuestionIds = Object.keys(updatedAnswers).filter((qId) => qMap.has(qId));
  const orderList =
    session.questionOrder && session.questionOrder.length > 0
      ? session.questionOrder
      : answerQuestionIds.length > 0
      ? answerQuestionIds
      : bankQuestionIds;

  orderList.forEach((qId) => {
    const q = qMap.get(qId);
    if (!q) return;

    const ans = updatedAnswers[qId]
      ? { ...updatedAnswers[qId] }
      : undefined;

    if (q.tipe === 'essay') {
      hasEssay = true;
      if (ans && typeof ans.scoreEarned === 'number' && Number.isFinite(ans.scoreEarned)) {
        scoreEssayFromAnswers += ans.scoreEarned;
        hasAnyEssayAnswerScore = true;
      }
      return;
    }

    const normalizeTFBool = (val: unknown): boolean | undefined => {
      if (typeof val === 'boolean') return val;
      if (typeof val === 'number') {
        if (val === 1) return true;
        if (val === 0) return false;
      }
      if (typeof val === 'string') {
        const clean = val.trim().toLowerCase();
        if (['true', 'benar', 'b', '1', 'ya'].includes(clean)) return true;
        if (['false', 'salah', 's', '0', 'tidak'].includes(clean)) return false;
      }
      return undefined;
    };

    const hasAnyTFResponse =
      q.tipe === 'benar_salah' &&
      Boolean(ans?.jawaban) &&
      typeof ans?.jawaban === 'object' &&
      !Array.isArray(ans?.jawaban) &&
      Object.values(ans!.jawaban as Record<string, unknown>).some(
        (v) => normalizeTFBool(v) !== undefined
      );

    const hasAnyMatchingResponse =
      q.tipe === 'menjodohkan' &&
      ((Boolean(ans?.jawaban) &&
        typeof ans?.jawaban === 'object' &&
        !Array.isArray(ans?.jawaban) &&
        Object.values(ans!.jawaban as Record<string, unknown>).some(
          (v) => typeof v === 'string' && v.trim().length > 0
        )) ||
        (typeof ans?.jawaban === 'string' && ans.jawaban.trim().length > 0));

    if (
      !ans ||
      (!ans.isAnswered && !hasAnyTFResponse && !hasAnyMatchingResponse) ||
      (q.tipe === 'menjodohkan' && !hasAnyMatchingResponse)
    ) {
      kosongCount++;
      return;
    }

    const qBobot = Math.max(0, roundScore(Number(q.bobot) || 0));

    if (q.tipe === 'pilihan_ganda') {
      const correctOpt = q.options?.find((o) => o.isCorrect)?.id;
      if (ans.jawaban === correctOpt) {
        benarCount++;
        scoreObjektif += qBobot;
        ans.scoreEarned = qBobot;
      } else {
        salahCount++;
        ans.scoreEarned = 0;
      }
    } else if (q.tipe === 'pilihan_ganda_kompleks') {
      const correctOpts = q.options?.filter((o) => o.isCorrect).map((o) => o.id) || [];
      const studentOpts = Array.isArray(ans.jawaban) ? ans.jawaban : [];
      const isMatch =
        correctOpts.length === studentOpts.length &&
        correctOpts.every((id) => studentOpts.includes(id));
      if (isMatch) {
        benarCount++;
        scoreObjektif += qBobot;
        ans.scoreEarned = qBobot;
      } else {
        salahCount++;
        ans.scoreEarned = 0;
      }
    } else if (q.tipe === 'benar_salah') {
      const stmts = q.trueFalseStatements || [];
      const ansObj =
        ans.jawaban && typeof ans.jawaban === 'object' && !Array.isArray(ans.jawaban)
          ? (ans.jawaban as Record<string, unknown>)
          : {};
      let allCorrect = stmts.length > 0;
      stmts.forEach((stmt) => {
        const expected = normalizeTFBool(stmt.correctValue);
        const given = normalizeTFBool(ansObj[stmt.id]);
        if (expected === undefined || given === undefined || given !== expected) {
          allCorrect = false;
        }
      });
      if (allCorrect) {
        benarCount++;
        scoreObjektif += qBobot;
        ans.scoreEarned = qBobot;
      } else {
        salahCount++;
        ans.scoreEarned = 0;
      }
    } else if (q.tipe === 'menjodohkan') {
      const pairs = (q.matchingPairs || []).filter(
        (p) => String(p.premise || '').trim().length > 0 && String(p.match || '').trim().length > 0
      );
      if (pairs.length > 0) {
        const ansObj =
          ans.jawaban && typeof ans.jawaban === 'object' && !Array.isArray(ans.jawaban)
            ? (ans.jawaban as Record<string, unknown>)
            : {};
        let allMatched = true;
        pairs.forEach((pair) => {
          const expected = String(pair.match || '').trim();
          const rawGiven = ansObj[pair.id];
          const given = typeof rawGiven === 'string' ? rawGiven.trim() : '';
          if (!expected || given !== expected) {
            allMatched = false;
          }
        });
        if (allMatched) {
          benarCount++;
          scoreObjektif += qBobot;
          ans.scoreEarned = qBobot;
        } else {
          salahCount++;
          ans.scoreEarned = 0;
        }
      } else if (q.options && q.options.length > 0) {
        const correctOpt = q.options.find((o) => o.isCorrect);
        const givenStr =
          typeof ans.jawaban === 'string'
            ? ans.jawaban.trim()
            : ans.jawaban && typeof ans.jawaban === 'object' && !Array.isArray(ans.jawaban)
            ? String(Object.values(ans.jawaban as Record<string, unknown>).find((v) => typeof v === 'string' && v.trim()) || '').trim()
            : '';
        const isCorrectById = Boolean(correctOpt && givenStr === correctOpt.id);
        const isCorrectByText = Boolean(
          correctOpt && givenStr.toLowerCase() === String(correctOpt.text || '').trim().toLowerCase()
        );
        if (isCorrectById || isCorrectByText) {
          benarCount++;
          scoreObjektif += qBobot;
          ans.scoreEarned = qBobot;
        } else {
          salahCount++;
          ans.scoreEarned = 0;
        }
      } else {
        salahCount++;
        ans.scoreEarned = 0;
      }
    } else if (q.tipe === 'isian_singkat') {
      const studentVal = String(ans.jawaban || '').trim().toLowerCase();
      const allowed = q.kunciJawabanSingkat?.map((k) => k.trim().toLowerCase()) || [];
      if (allowed.includes(studentVal)) {
        benarCount++;
        scoreObjektif += qBobot;
        ans.scoreEarned = qBobot;
      } else {
        salahCount++;
        ans.scoreEarned = 0;
      }
    }

    updatedAnswers[qId] = ans;
  });

  scoreObjektif = roundScore(scoreObjektif);
  const essayScore = roundScore(
    hasAnyEssayAnswerScore
      ? scoreEssayFromAnswers
      : Number(options?.existingEssayScore) || 0
  );
  const essayGradedResolved =
    !hasEssay || Boolean(options?.existingEssayGraded) || Boolean(session.essayGraded) || hasAnyEssayAnswerScore;
  const finalScore = roundScore(scoreObjektif + essayScore);
  const isPassed = finalScore >= exam.nilaiMinimum;
  const finishedTime =
    options?.preserveFinishedAt && session.finishedAt
      ? session.finishedAt
      : new Date().toISOString().replace('T', ' ').substring(0, 19);
  const remainingBeforeFinish = Math.max(
    0,
    computeAuthoritativeRemainingSeconds(session) || Number(session.remainingSeconds) || 0
  );
  const activeOrderCount = orderList.filter((qId) => qMap.has(qId)).length;
  const resolvedTotalQuestions =
    activeOrderCount > 0
      ? activeOrderCount
      : session.totalQuestions > 0
      ? session.totalQuestions
      : orderList.length;

  const updatedSession: ExamSession = {
    ...session,
    questionOrder: session.questionOrder && session.questionOrder.length > 0 ? session.questionOrder : orderList,
    totalQuestions: resolvedTotalQuestions,
    answers: updatedAnswers,
    status: autoSubmit ? 'waktu_habis' : 'selesai',
    finishedAt: finishedTime,
    remainingSeconds: 0,
    remainingSecondsBeforeFinish:
      remainingBeforeFinish > 0 ? remainingBeforeFinish : session.remainingSecondsBeforeFinish,
    serverLastTickAt: Date.now(),
    deviceLocked: false,
    scoreTotal: finalScore,
    isPassed,
    essayGraded: essayGradedResolved
  };

  const resultRecord: ExamResult = {
    id: `res-${session.id}`,
    examId: exam.id,
    examName: exam.namaUjian,
    subjectName: exam.subjectName,
    studentId: session.studentId,
    studentName: session.studentName,
    nisn: session.nisn,
    namaKelas: session.namaKelas,
    roomName: session.roomName,
    startedAt: session.startedAt || finishedTime,
    finishedAt: finishedTime,
    durasiPengerjaanMenit: exam.durasiMenit,
    totalSoal: resolvedTotalQuestions,
    benarCount,
    salahCount,
    kosongCount,
    nilaiObjektif: scoreObjektif,
    nilaiEssay: essayScore,
    nilaiAkhir: finalScore,
    kkm: exam.nilaiMinimum,
    statusLulus: isPassed ? 'LULUS' : 'TIDAK LULUS',
    essayGraded: essayGradedResolved
  };

  return { updatedSession, resultRecord };
}
