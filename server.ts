import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  Exam,
  ExamSession,
  ExamViolation,
  ExamViolationType,
  Question,
  StudentAnswer,
  ServerRuntimeInfo
} from './src/types.ts';
import {
  appendActivityLog,
  authenticateUser,
  DB_FILE_PATH,
  deleteExamResultById,
  deleteExamResultBySessionId,
  deleteExamSessionById,
  exportFullDump,
  getAcademicYears,
  getActivityLogs,
  getAllUsersSanitized,
  getBackups,
  getClasses,
  getDbFileSizeBytes,
  getExamResults,
  getExamSessionById,
  getExamSessionsMap,
  getExams,
  getKisiKisiList,
  getMadrasah,
  getQuestionBanks,
  getQuestions,
  getRooms,
  getSemesters,
  getSessionConfigs,
  getStudents,
  getSubjects,
  getTeachers,
  resetDatabaseToFactory,
  restoreFromDump,
  saveBackup,
  saveExamResult,
  saveExamSession,
  setAcademicYears,
  setClasses,
  setExams,
  setKisiKisiList,
  setMadrasah,
  setQuestionBanks,
  setQuestions,
  setRooms,
  setSemesters,
  setSessionConfigs,
  setStudents,
  setSubjects,
  setTeachers
} from './server/db.ts';
import {
  computeAuthoritativeRemainingSeconds,
  gradeSessionOnServer,
  requireAuth,
  requireRole,
  sanitizeExamForStudent,
  sanitizeQuestionForStudent,
  shuffleArray,
  signAuthToken,
  verifyAuthToken,
  type AuthenticatedRequest,
  type AuthTokenPayload
} from './server/security.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
const START_TIME_MS = Date.now();

function getLocalLanIps(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const ifaceList of Object.values(nets)) {
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return Array.from(new Set(ips));
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  const raw = req.socket?.remoteAddress || '127.0.0.1';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

function withAuthoritativeTimer(session: ExamSession): ExamSession {
  if (session.status !== 'sedang_mengerjakan') return session;
  return {
    ...session,
    remainingSeconds: computeAuthoritativeRemainingSeconds(session)
  };
}

interface WsClientMeta {
  ws: WebSocket;
  user: AuthTokenPayload;
  sessionId?: string;
}

const wsClients = new Set<WsClientMeta>();

function broadcastToProctors(eventType: string, payload: unknown): void {
  const frame = JSON.stringify({ type: eventType, payload });
  for (const client of wsClients) {
    if (
      client.ws.readyState === WebSocket.OPEN &&
      (client.user.role === 'super_admin' ||
        client.user.role === 'admin' ||
        client.user.role === 'guru')
    ) {
      client.ws.send(frame);
    }
  }
}

function sendToSessionClients(
  sessionId: string,
  eventType: string,
  payload: unknown,
  studentId?: string
): void {
  const frame = JSON.stringify({ type: eventType, payload });
  for (const client of wsClients) {
    if (
      client.ws.readyState === WebSocket.OPEN &&
      (client.sessionId === sessionId ||
        (studentId && client.user.studentId === studentId))
    ) {
      client.ws.send(frame);
    }
  }
}

function getRuntimeInfo(): ServerRuntimeInfo {
  const lanIps = getLocalLanIps();
  const lanUrls = lanIps.map((ip) => `http://${ip}:${PORT}`);
  return {
    port: PORT,
    lanIps,
    lanUrls: lanUrls.length > 0 ? lanUrls : [`http://localhost:${PORT}`],
    dbPath: DB_FILE_PATH,
    dbSizeBytes: getDbFileSizeBytes(),
    dbEngine: 'SQLite 3 (Server LAN Portable)',
    wsClients: wsClients.size,
    uptimeSeconds: Math.floor((Date.now() - START_TIME_MS) / 1000),
    nodeVersion: process.version,
    platform: `${os.platform()} (${os.arch()})`
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      dbEngine: 'SQLite 3 (Server LAN Portable)',
      uptimeSeconds: Math.floor((Date.now() - START_TIME_MS) / 1000)
    });
  });

  // Public branding + LAN info for LoginPage
  app.get('/api/public/info', (_req, res) => {
    res.json({
      success: true,
      madrasah: getMadrasah(),
      sessionConfigs: getSessionConfigs(),
      serverInfo: getRuntimeInfo()
    });
  });

  app.get('/api/server/info', requireAuth, (_req, res) => {
    res.json({
      success: true,
      serverInfo: getRuntimeInfo()
    });
  });

  // Auth routes
  app.post('/api/auth/login', (req, res) => {
    const { identifier, password, role } = req.body || {};
    if (typeof identifier !== 'string' || !identifier.trim() || typeof password !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Username/NISN/NIP dan password wajib diisi.'
      });
      return;
    }

    const result = authenticateUser(identifier, password, role);
    if (!result.success || !result.user) {
      res.status(401).json({ success: false, message: result.message });
      return;
    }

    const token = signAuthToken(result.user);
    const ip = getClientIp(req);
    appendActivityLog(
      result.user.id,
      result.user.name,
      result.user.role,
      'USER_LOGIN',
      `Pengguna ${result.user.name} (${result.user.role}) berhasil login dari ${ip}`,
      ip
    );

    res.json({
      success: true,
      message: result.message,
      token,
      user: result.user
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const users = getAllUsersSanitized();
    const current = users.find((u) => u.id === authUser.userId);
    if (!current) {
      res.status(401).json({ success: false, message: 'Akun tidak ditemukan.' });
      return;
    }
    res.json({ success: true, user: current });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    appendActivityLog(
      authUser.userId,
      authUser.username,
      authUser.role,
      'USER_LOGOUT',
      `Pengguna ${authUser.username} keluar dari sistem`,
      getClientIp(req)
    );
    res.json({ success: true });
  });

  // Bootstrap application state (role-filtered & key-stripped for students!)
  app.get('/api/bootstrap', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const madrasah = getMadrasah();
    const sessionConfigs = getSessionConfigs();
    const classes = getClasses();
    const subjects = getSubjects();
    const rooms = getRooms();
    const academicYears = getAcademicYears();
    const semesters = getSemesters();
    const allExams = getExams();
    const allSessions = getExamSessionsMap();
    const allResults = getExamResults();
    const allQuestions = getQuestions();

    if (authUser.role === 'siswa') {
      const students = getStudents();
      const myStudent = students.find(
        (s) =>
          s.id === authUser.studentId ||
          s.userId === authUser.userId ||
          s.username.toLowerCase() === authUser.username.toLowerCase()
      );
      const myStudentId = myStudent?.id || authUser.studentId || '';

      const mySessions: { [id: string]: ExamSession } = {};
      for (const [sid, sess] of Object.entries(allSessions)) {
        if (sess.studentId === myStudentId) {
          mySessions[sid] = withAuthoritativeTimer(sess);
        }
      }

      const myResults = allResults.filter((r) => r.studentId === myStudentId);
      const activeBankIds = new Set(
        allExams.filter((e) => e.status === 'aktif').map((e) => e.bankId)
      );

      // Strip ALL answer keys for student browsers!
      const sanitizedQuestions = allQuestions
        .filter((q) => activeBankIds.has(q.bankId))
        .map((q) => {
          const matchingSess = Object.values(mySessions).find((s) =>
            s.questionOrder?.includes(q.id)
          );
          return sanitizeQuestionForStudent(
            q,
            matchingSess?.optionsOrder?.[q.id],
            matchingSess?.matchingOptionsOrder?.[q.id]
          );
        });

      res.json({
        success: true,
        madrasah,
        academicYears,
        semesters,
        classes,
        subjects,
        rooms,
        sessionConfigs,
        teachers: [],
        students: myStudent ? [{ ...myStudent, password: '' }] : [],
        users: [],
        questionBanks: [],
        questions: sanitizedQuestions,
        kisiKisiList: [],
        exams: allExams.map(sanitizeExamForStudent),
        examSessions: mySessions,
        examResults: myResults,
        activityLogs: [],
        backups: [],
        serverInfo: getRuntimeInfo()
      });
      return;
    }

    // Admin / Super Admin / Guru get full operational dataset (users still have password hashes stripped)
    const timedSessions: { [id: string]: ExamSession } = {};
    for (const [sid, sess] of Object.entries(allSessions)) {
      timedSessions[sid] = withAuthoritativeTimer(sess);
    }

    res.json({
      success: true,
      madrasah,
      academicYears,
      semesters,
      classes,
      subjects,
      rooms,
      sessionConfigs,
      teachers: getTeachers(),
      students: getStudents(),
      users: getAllUsersSanitized(),
      questionBanks: getQuestionBanks(),
      questions: allQuestions,
      kisiKisiList: getKisiKisiList(),
      exams: allExams,
      examSessions: timedSessions,
      examResults: allResults,
      activityLogs: getActivityLogs(),
      backups: getBackups(),
      serverInfo: getRuntimeInfo()
    });
  });

  // Collection persistence endpoints for Admin/Guru
  app.put(
    '/api/state/:collection',
    requireAuth,
    requireRole(['super_admin', 'admin', 'guru']),
    (req: AuthenticatedRequest, res) => {
      const { collection } = req.params;
      const payload = req.body?.data;
      const role = req.authUser!.role;

      const adminOnlyCollections = new Set([
        'madrasah',
        'academicYears',
        'semesters',
        'classes',
        'subjects',
        'teachers',
        'students',
        'rooms',
        'sessionConfigs'
      ]);

      if (adminOnlyCollections.has(collection) && role === 'guru') {
        res.status(403).json({
          success: false,
          message: 'Hanya Admin / Operator Madrasah yang dapat mengubah Data Master.'
        });
        return;
      }

      if (collection === 'madrasah') {
        if (!payload || typeof payload !== 'object') {
          res.status(400).json({ success: false, message: 'Data madrasah tidak valid.' });
          return;
        }
        setMadrasah(payload);
        res.json({ success: true });
        return;
      }

      if (!Array.isArray(payload)) {
        res.status(400).json({ success: false, message: 'Payload koleksi harus berupa array.' });
        return;
      }

      switch (collection) {
        case 'academicYears':
          setAcademicYears(payload);
          break;
        case 'semesters':
          setSemesters(payload);
          break;
        case 'classes':
          setClasses(payload);
          break;
        case 'subjects':
          setSubjects(payload);
          break;
        case 'teachers':
          setTeachers(payload);
          break;
        case 'students':
          setStudents(payload);
          break;
        case 'rooms':
          setRooms(payload);
          break;
        case 'sessionConfigs':
          setSessionConfigs(payload);
          break;
        case 'questionBanks':
          setQuestionBanks(payload);
          break;
        case 'questions':
          setQuestions(payload);
          break;
        case 'kisiKisiList':
          setKisiKisiList(payload);
          break;
        case 'exams':
          setExams(payload);
          break;
        default:
          res.status(404).json({ success: false, message: `Koleksi '${collection}' tidak dikenal.` });
          return;
      }

      res.json({ success: true });
    }
  );

  // Start / Resume Exam with Server-Side Device Lock & Answer-Key Stripping
  app.post('/api/exams/:examId/start', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { examId } = req.params;
    const { tokenInput = '', studentId: bodyStudentId, deviceLockId = '', deviceInfo = '' } = req.body || {};

    const exam = getExams().find((e) => e.id === examId);
    if (!exam) {
      res.status(404).json({ success: false, message: 'Jadwal ujian tidak ditemukan.' });
      return;
    }
    if (exam.status !== 'aktif') {
      res.status(400).json({ success: false, message: 'Ujian ini belum diaktifkan oleh admin/guru.' });
      return;
    }

    const students = getStudents();
    const targetStudentId =
      authUser.role === 'siswa' ? authUser.studentId || bodyStudentId : bodyStudentId || authUser.studentId;
    const student = students.find((s) => s.id === targetStudentId);
    if (!student) {
      res.status(404).json({ success: false, message: 'Data siswa tidak valid.' });
      return;
    }

    const sessionId = `sess-${student.id}-${exam.id}`;
    const existing = getExamSessionById(sessionId);
    const bankQuestions = getQuestions().filter((q) => q.bankId === exam.bankId);
    const clientIp = getClientIp(req);
    const cleanDeviceLockId =
      typeof deviceLockId === 'string' && deviceLockId.trim()
        ? deviceLockId.trim().slice(0, 128)
        : `dev-${crypto.randomUUID()}`;

    if (existing) {
      if (existing.status === 'selesai' || existing.status === 'waktu_habis') {
        res.status(400).json({
          success: false,
          code: existing.terminatedByViolation ? 'TERMINATED_BY_VIOLATION' : 'ALREADY_COMPLETED',
          message: existing.terminatedByViolation
            ? 'Sesi ujian Anda telah dihentikan otomatis karena keluar dari browser / layar penuh / belah layar. Hubungi Super Admin atau Operator CBT untuk mereset sesi jika diizinkan mengulang.'
            : 'Anda sudah menyelesaikan ujian ini dan tidak dapat mengulang.'
        });
        return;
      }

      // Check Server-Side Device Lock (only enforce if another device holds lock & proctor hasn't unlocked)
      if (
        existing.deviceLocked &&
        existing.deviceLockId &&
        existing.deviceLockId !== cleanDeviceLockId
      ) {
        appendActivityLog(
          authUser.userId,
          student.nama,
          'siswa',
          'DEVICE_LOCK_BLOCKED',
          `Login ganda ditolak untuk ${student.nama} pada ${exam.namaUjian} (IP ${clientIp})`,
          clientIp
        );
        res.status(409).json({
          success: false,
          code: 'DEVICE_LOCKED',
          message: `Sesi ujian Anda sedang terkunci pada perangkat lain (${existing.deviceInfo || 'Perangkat Sebelumnya'}). Jika HP/PC sebelumnya mati dan Anda ingin pindah perangkat, minta Proktor menekan tombol "Pindah Perangkat / Buka Kunci" di Monitoring Live.`
        });
        return;
      }

      // Verify token only if resuming without an existing session token or if useToken is set and not previously verified
      if (
        exam.useToken &&
        existing.tokenUsed &&
        tokenInput &&
        tokenInput.trim().toUpperCase() !== exam.token.trim().toUpperCase() &&
        tokenInput.trim().toUpperCase() !== existing.tokenUsed.trim().toUpperCase()
      ) {
        res.status(400).json({
          success: false,
          message: 'Token ujian yang dimasukkan salah! Silakan minta token yang valid kepada proktor.'
        });
        return;
      }

      const nowMs = Date.now();
      const remaining = computeAuthoritativeRemainingSeconds(existing, nowMs);
      if (remaining <= 0) {
        const graded = gradeSessionOnServer(existing, exam, bankQuestions, true);
        saveExamSession(graded.updatedSession);
        saveExamResult(graded.resultRecord);
        broadcastToProctors('session:update', graded.updatedSession);
        res.status(400).json({
          success: false,
          message: 'Waktu pengerjaan ujian Anda telah habis.'
        });
        return;
      }

      const resumedSession: ExamSession = {
        ...existing,
        remainingSeconds: remaining,
        serverLastTickAt: nowMs,
        deviceLockId: cleanDeviceLockId,
        deviceLocked: true,
        ipAddress: clientIp,
        deviceInfo: String(deviceInfo || req.headers['user-agent'] || existing.deviceInfo || 'Browser LAN').slice(0, 60),
        lastHeartbeat: new Date().toISOString().replace('T', ' ').substring(0, 19)
      };

      saveExamSession(resumedSession);
      appendActivityLog(
        authUser.userId,
        student.nama,
        'siswa',
        'EXAM_SESSION_RECOVER',
        `Siswa ${student.nama} melanjutkan sesi ujian ${exam.namaUjian} dari server SQLite (${resumedSession.totalAnswered}/${resumedSession.totalQuestions} terjawab)`,
        clientIp
      );
      broadcastToProctors('session:update', resumedSession);

      const sanitizedQuestions = bankQuestions.map((q) =>
        sanitizeQuestionForStudent(
          q,
          resumedSession.optionsOrder?.[q.id],
          resumedSession.matchingOptionsOrder?.[q.id]
        )
      );

      res.json({
        success: true,
        message: 'Sesi ujian Anda berhasil dipulihkan dari komputer server.',
        session: resumedSession,
        questions: sanitizedQuestions,
        exam: sanitizeExamForStudent(exam)
      });
      return;
    }

    // New session: validate token first
    if (exam.useToken) {
      if (
        typeof tokenInput !== 'string' ||
        tokenInput.trim().toUpperCase() !== exam.token.trim().toUpperCase()
      ) {
        res.status(400).json({
          success: false,
          message: 'Token ujian yang dimasukkan salah! Silakan minta token yang valid kepada proktor.'
        });
        return;
      }
    }

    let questionIds = bankQuestions.map((q) => q.id);
    if (exam.acakSoal) {
      questionIds = shuffleArray(questionIds);
    }
    if (exam.jumlahSoal && exam.jumlahSoal < questionIds.length) {
      questionIds = questionIds.slice(0, exam.jumlahSoal);
    }

    const optionsOrder: { [qId: string]: string[] } = {};
    const matchingOptionsOrder: { [qId: string]: string[] } = {};
    const qMap = new Map(bankQuestions.map((q) => [q.id, q]));

    for (const qId of questionIds) {
      const qObj = qMap.get(qId);
      if (!qObj) continue;
      if (qObj.options && qObj.options.length > 0) {
        const optIds = qObj.options.map((o) => o.id);
        optionsOrder[qId] = exam.acakJawaban ? shuffleArray(optIds) : optIds;
      }
      if (qObj.matchingPairs && qObj.matchingPairs.length > 0) {
        const matches = qObj.matchingPairs.map((p) => p.match);
        matchingOptionsOrder[qId] = shuffleArray(matches);
      }
    }

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const initialAnswers: { [qId: string]: StudentAnswer } = {};
    for (const qId of questionIds) {
      const qObj = qMap.get(qId);
      initialAnswers[qId] = {
        questionId: qId,
        tipe: qObj?.tipe || 'pilihan_ganda',
        jawaban:
          qObj?.tipe === 'pilihan_ganda_kompleks'
            ? []
            : qObj?.tipe === 'benar_salah' || qObj?.tipe === 'menjodohkan'
            ? {}
            : '',
        isFlagged: false,
        isAnswered: false,
        savedAt: nowStr
      };
    }

    const newSession: ExamSession = {
      id: sessionId,
      examId: exam.id,
      studentId: student.id,
      studentName: student.nama,
      nisn: student.nisn,
      namaKelas: student.namaKelas,
      roomName: student.ruangId || 'LAB-01',
      tokenUsed: String(tokenInput || '').trim().toUpperCase(),
      status: 'sedang_mengerjakan',
      startedAt: nowStr,
      lastHeartbeat: nowStr,
      ipAddress: clientIp,
      deviceInfo: String(deviceInfo || req.headers['user-agent'] || 'Browser LAN').slice(0, 60),
      deviceLockId: cleanDeviceLockId,
      deviceLocked: true,
      serverLastTickAt: Date.now(),
      remainingSeconds: Math.max(60, (Number(exam.durasiMenit) || 60) * 60),
      answers: initialAnswers,
      questionOrder: questionIds,
      optionsOrder,
      matchingOptionsOrder,
      totalAnswered: 0,
      totalQuestions: questionIds.length,
      violationCount: 0,
      violations: []
    };

    saveExamSession(newSession);
    appendActivityLog(
      authUser.userId,
      student.nama,
      'siswa',
      'START_EXAM_SESSION',
      `Siswa ${student.nama} memulai ujian ${exam.namaUjian} (terkunci di perangkat ${cleanDeviceLockId.slice(0, 10)})`,
      clientIp
    );
    broadcastToProctors('session:update', newSession);

    const sanitizedQuestions = bankQuestions.map((q) =>
      sanitizeQuestionForStudent(
        q,
        optionsOrder[q.id],
        matchingOptionsOrder[q.id]
      )
    );

    res.json({
      success: true,
      message: 'Selamat mengerjakan ujian!',
      session: newSession,
      questions: sanitizedQuestions,
      exam: sanitizeExamForStudent(exam)
    });
  });

  // Save single student answer into SQLite
  app.post('/api/sessions/:sessionId/answer', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { sessionId } = req.params;
    const { questionId, value, isFlagged, deviceLockId } = req.body || {};

    const session = getExamSessionById(sessionId);
    if (!session) {
      res.status(404).json({ success: false, message: 'Sesi ujian tidak ditemukan.' });
      return;
    }
    if (authUser.role === 'siswa' && session.studentId !== authUser.studentId) {
      res.status(403).json({ success: false, message: 'Akses ditolak.' });
      return;
    }
    if (session.status !== 'sedang_mengerjakan') {
      res.status(409).json({ success: false, message: 'Sesi ujian sudah selesai.' });
      return;
    }
    if (
      authUser.role === 'siswa' &&
      session.deviceLocked &&
      session.deviceLockId &&
      deviceLockId &&
      session.deviceLockId !== deviceLockId
    ) {
      res.status(409).json({
        success: false,
        code: 'DEVICE_LOCKED',
        message: 'Sesi Anda telah dialihkan ke perangkat lain oleh Proktor.'
      });
      return;
    }

    const nowMs = Date.now();
    const remaining = computeAuthoritativeRemainingSeconds(session, nowMs);
    const targetQ = getQuestions().find((q) => q.id === questionId);
    const currentAns: StudentAnswer = session.answers[questionId] || {
      questionId,
      tipe: targetQ?.tipe || 'pilihan_ganda',
      jawaban: value,
      isFlagged: false,
      isAnswered: false,
      savedAt: ''
    };

    let hasAnswer =
      value !== null &&
      value !== undefined &&
      value !== '' &&
      !(Array.isArray(value) && value.length === 0) &&
      !(typeof value === 'object' && Object.keys(value).length === 0);

    if (
      targetQ?.tipe === 'benar_salah' &&
      targetQ.trueFalseStatements &&
      targetQ.trueFalseStatements.length > 0
    ) {
      hasAnswer =
        Boolean(value) &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        targetQ.trueFalseStatements.every((stmt) => typeof (value as Record<string, unknown>)[stmt.id] === 'boolean');
    }

    const updatedAnswer: StudentAnswer = {
      ...currentAns,
      tipe: targetQ?.tipe || currentAns.tipe,
      jawaban: value,
      isAnswered: hasAnswer,
      isFlagged: isFlagged !== undefined ? Boolean(isFlagged) : currentAns.isFlagged,
      savedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };

    const updatedAnswers: Record<string, StudentAnswer> = {
      ...session.answers,
      [questionId]: updatedAnswer
    };
    const totalAnswered = Object.values(updatedAnswers).filter((a) => a.isAnswered).length;

    const updatedSession: ExamSession = {
      ...session,
      answers: updatedAnswers,
      totalAnswered,
      remainingSeconds: remaining,
      serverLastTickAt: nowMs,
      lastHeartbeat: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };

    saveExamSession(updatedSession);
    broadcastToProctors('session:update', updatedSession);

    res.json({
      success: true,
      remainingSeconds: remaining,
      totalAnswered,
      savedAt: updatedAnswer.savedAt
    });
  });

  // Toggle flag answer
  app.post('/api/sessions/:sessionId/flag', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { sessionId } = req.params;
    const { questionId } = req.body || {};

    const session = getExamSessionById(sessionId);
    if (!session || !session.answers[questionId]) {
      res.status(404).json({ success: false, message: 'Sesi atau soal tidak ditemukan.' });
      return;
    }
    if (authUser.role === 'siswa' && session.studentId !== authUser.studentId) {
      res.status(403).json({ success: false, message: 'Akses ditolak.' });
      return;
    }

    const updatedSession: ExamSession = {
      ...session,
      answers: {
        ...session.answers,
        [questionId]: {
          ...session.answers[questionId],
          isFlagged: !session.answers[questionId].isFlagged
        }
      }
    };
    saveExamSession(updatedSession);
    res.json({ success: true, isFlagged: updatedSession.answers[questionId].isFlagged });
  });

  // Heartbeat + server authoritative clock sync
  app.post('/api/sessions/:sessionId/heartbeat', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { sessionId } = req.params;
    const { deviceLockId } = req.body || {};

    const session = getExamSessionById(sessionId);
    if (!session) {
      res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
      return;
    }
    if (authUser.role === 'siswa' && session.studentId !== authUser.studentId) {
      res.status(403).json({ success: false, message: 'Akses ditolak.' });
      return;
    }
    if (
      authUser.role === 'siswa' &&
      session.deviceLocked &&
      session.deviceLockId &&
      deviceLockId &&
      session.deviceLockId !== deviceLockId
    ) {
      res.status(409).json({
        success: false,
        code: 'DEVICE_LOCKED',
        message: 'Sesi Anda telah dialihkan ke perangkat lain oleh Proktor.'
      });
      return;
    }

    if (session.status === 'selesai' || session.status === 'waktu_habis') {
      res.json({ success: true, session, autoFinished: true });
      return;
    }

    const nowMs = Date.now();
    const remaining = computeAuthoritativeRemainingSeconds(session, nowMs);

    if (remaining <= 0) {
      const exam = getExams().find((e) => e.id === session.examId);
      if (exam) {
        const graded = gradeSessionOnServer(session, exam, getQuestions(), true);
        saveExamSession(graded.updatedSession);
        saveExamResult(graded.resultRecord);
        broadcastToProctors('session:update', graded.updatedSession);
        res.json({
          success: true,
          session: graded.updatedSession,
          result: graded.resultRecord,
          autoFinished: true
        });
        return;
      }
    }

    const updatedSession: ExamSession = {
      ...session,
      remainingSeconds: remaining,
      serverLastTickAt: nowMs,
      lastHeartbeat: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };
    saveExamSession(updatedSession);

    res.json({
      success: true,
      session: updatedSession,
      remainingSeconds: remaining,
      autoFinished: false
    });
  });

  // Anti-cheat violation report (with automatic server-side termination for exit / split-screen)
  app.post('/api/sessions/:sessionId/violation', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { sessionId } = req.params;
    const { type, message, autoFinish = false, offlineAnswers } = req.body || {};

    const session = getExamSessionById(sessionId);
    if (!session) {
      res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
      return;
    }
    if (authUser.role === 'siswa' && session.studentId !== authUser.studentId) {
      res.status(403).json({ success: false, message: 'Akses ditolak.' });
      return;
    }
    if (session.status !== 'sedang_mengerjakan') {
      res.json({
        success: true,
        autoFinished: session.status === 'selesai' || session.status === 'waktu_habis',
        violationCount: session.violationCount || 0,
        violations: session.violations || [],
        session
      });
      return;
    }

    const allowedTypes = new Set<ExamViolationType>([
      'tab_switch',
      'window_blur',
      'fullscreen_exit',
      'split_screen',
      'copy_paste',
      'devtools_shortcut'
    ]);
    const cleanType: ExamViolationType = allowedTypes.has(type) ? type : 'tab_switch';
    const cleanMessage = String(message || 'Pelanggaran fokus ujian terdeteksi').slice(0, 220);
    const violation: ExamViolation = {
      id: `vio-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type: cleanType,
      message: cleanMessage,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };

    const existingViolations = Array.isArray(session.violations) ? session.violations : [];
    const nextViolations = [violation, ...existingViolations].slice(0, 50);
    const nextCount = (session.violationCount || 0) + 1;

    const autoTerminateTypes = new Set<ExamViolationType>([
      'tab_switch',
      'window_blur',
      'fullscreen_exit',
      'split_screen'
    ]);
    const shouldAutoTerminate = Boolean(autoFinish) || autoTerminateTypes.has(cleanType);

    const mergedAnswers =
      offlineAnswers && typeof offlineAnswers === 'object'
        ? { ...session.answers, ...offlineAnswers }
        : session.answers;
    const totalAnswered = Object.values(mergedAnswers).filter((a: any) => a && a.isAnswered).length;

    let updatedSession: ExamSession = {
      ...session,
      answers: mergedAnswers,
      totalAnswered,
      violationCount: nextCount,
      violations: nextViolations,
      lastHeartbeat: violation.timestamp
    };

    let resultRecord: ReturnType<typeof gradeSessionOnServer>['resultRecord'] | undefined;
    if (shouldAutoTerminate) {
      const exam = getExams().find((e) => e.id === session.examId);
      if (exam) {
        const graded = gradeSessionOnServer(updatedSession, exam, getQuestions(), true);
        updatedSession = {
          ...graded.updatedSession,
          status: 'selesai',
          violationCount: nextCount,
          violations: nextViolations,
          terminatedByViolation: true,
          terminationReason: cleanMessage
        };
        resultRecord = graded.resultRecord;
        saveExamResult(resultRecord);
      } else {
        updatedSession = {
          ...updatedSession,
          status: 'selesai',
          finishedAt: violation.timestamp,
          remainingSeconds: 0,
          terminatedByViolation: true,
          terminationReason: cleanMessage
        };
      }
    }

    saveExamSession(updatedSession);
    appendActivityLog(
      authUser.userId,
      session.studentName,
      'siswa',
      shouldAutoTerminate ? 'EXAM_VIOLATION_AUTO_FINISH' : 'EXAM_VIOLATION',
      shouldAutoTerminate
        ? `Ujian dihentikan otomatis (${cleanType}) untuk ${session.studentName}: ${cleanMessage}`
        : `Pelanggaran #${nextCount} (${cleanType}) oleh ${session.studentName}: ${cleanMessage}`,
      getClientIp(req)
    );

    broadcastToProctors('violation:reported', {
      sessionId,
      studentName: session.studentName,
      nisn: session.nisn,
      namaKelas: session.namaKelas,
      violationCount: nextCount,
      violation,
      autoFinished: shouldAutoTerminate
    });
    broadcastToProctors('session:update', updatedSession);

    if (shouldAutoTerminate) {
      sendToSessionClients(
        sessionId,
        'session:force_finish',
        {
          sessionId,
          status: updatedSession.status,
          terminatedByViolation: true,
          terminationReason: cleanMessage
        },
        session.studentId
      );
    }

    res.json({
      success: true,
      autoFinished: shouldAutoTerminate,
      violationCount: nextCount,
      violations: nextViolations,
      session: updatedSession,
      result: resultRecord
    });
  });

  // Sync queued offline answers from IndexedDB
  app.post('/api/sessions/:sessionId/sync-offline', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { sessionId } = req.params;
    const { answers } = req.body || {};

    const session = getExamSessionById(sessionId);
    if (!session) {
      res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
      return;
    }
    if (authUser.role === 'siswa' && session.studentId !== authUser.studentId) {
      res.status(403).json({ success: false, message: 'Akses ditolak.' });
      return;
    }

    if (answers && typeof answers === 'object') {
      const mergedAnswers = { ...session.answers, ...answers };
      const totalAnswered = Object.values(mergedAnswers).filter(
        (a: any) => a && a.isAnswered
      ).length;
      const updatedSession: ExamSession = {
        ...session,
        answers: mergedAnswers,
        totalAnswered,
        lastHeartbeat: new Date().toISOString().replace('T', ' ').substring(0, 19)
      };
      saveExamSession(updatedSession);
      broadcastToProctors('session:update', updatedSession);
      res.json({ success: true, session: updatedSession });
      return;
    }

    res.json({ success: true, session });
  });

  // Authoritative Server-Side Grading & Finish Exam
  app.post('/api/sessions/:sessionId/finish', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { sessionId } = req.params;
    const { autoSubmit = false, offlineAnswers } = req.body || {};

    const session = getExamSessionById(sessionId);
    if (!session) {
      res.status(404).json({ success: false, message: 'Sesi ujian tidak ditemukan.' });
      return;
    }
    if (authUser.role === 'siswa' && session.studentId !== authUser.studentId) {
      res.status(403).json({ success: false, message: 'Akses ditolak.' });
      return;
    }

    const exam = getExams().find((e) => e.id === session.examId);
    if (!exam) {
      res.status(404).json({ success: false, message: 'Jadwal ujian tidak ditemukan.' });
      return;
    }

    const sessionToGrade: ExamSession =
      offlineAnswers && typeof offlineAnswers === 'object'
        ? {
            ...session,
            answers: { ...session.answers, ...offlineAnswers },
            totalAnswered: Object.values({ ...session.answers, ...offlineAnswers }).filter(
              (a: any) => a && a.isAnswered
            ).length
          }
        : session;

    const { updatedSession, resultRecord } = gradeSessionOnServer(
      sessionToGrade,
      exam,
      getQuestions(),
      Boolean(autoSubmit)
    );

    saveExamSession(updatedSession);
    saveExamResult(resultRecord);

    const actorIsProctor = authUser.role !== 'siswa';
    appendActivityLog(
      authUser.userId,
      actorIsProctor ? authUser.username : session.studentName,
      authUser.role,
      actorIsProctor ? 'PROCTOR_FORCE_FINISH' : 'FINISH_EXAM_SESSION',
      `Ujian ${exam.namaUjian} untuk ${session.studentName} selesai & dikoreksi server (Nilai Objektif: ${resultRecord.nilaiObjektif})`,
      getClientIp(req)
    );

    broadcastToProctors('session:update', updatedSession);
    if (actorIsProctor) {
      sendToSessionClients(sessionId, 'session:force_finish', {
        sessionId,
        status: updatedSession.status
      });
    }

    res.json({
      success: true,
      session: updatedSession,
      result: resultRecord
    });
  });

  // PROCTOR: Unlock device lock without losing answers or remaining time ("Pindah Perangkat")
  app.post(
    '/api/sessions/:sessionId/unlock-device',
    requireAuth,
    requireRole(['super_admin', 'admin', 'guru']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const { sessionId } = req.params;
      const session = getExamSessionById(sessionId);
      if (!session) {
        res.status(404).json({ success: false, message: 'Sesi ujian tidak ditemukan.' });
        return;
      }

      const remaining = computeAuthoritativeRemainingSeconds(session);
      const updatedSession: ExamSession = {
        ...session,
        deviceLocked: false,
        deviceLockId: undefined,
        remainingSeconds: remaining,
        serverLastTickAt: Date.now()
      };

      saveExamSession(updatedSession);
      appendActivityLog(
        authUser.userId,
        authUser.username,
        authUser.role,
        'UNLOCK_DEVICE_SWITCH',
        `Proktor membuka kunci perangkat untuk ${session.studentName} (Pindah Perangkat; jawaban ${session.totalAnswered}/${session.totalQuestions} & sisa waktu aman di server)`,
        getClientIp(req)
      );

      sendToSessionClients(sessionId, 'session:device_taken_over', { sessionId });
      broadcastToProctors('session:update', updatedSession);

      res.json({
        success: true,
        message: `Kunci perangkat untuk ${session.studentName} dibuka. Siswa kini dapat login di HP/PC lain dan melanjutkan jawaban terakhirnya.`,
        session: updatedSession
      });
    }
  );

  // SUPER ADMIN / OPERATOR CBT: Reset student session (full clear so student can retake exam)
  app.post(
    '/api/sessions/:sessionId/reset',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const { sessionId } = req.params;
      const existingSession = getExamSessionById(sessionId);
      deleteExamSessionById(sessionId);
      deleteExamResultBySessionId(sessionId);

      appendActivityLog(
        authUser.userId,
        authUser.username,
        authUser.role,
        'RESET_SESSION',
        `Super Admin / Operator CBT (${authUser.username}) mereset penuh sesi ujian ${sessionId}${existingSession ? ` (${existingSession.studentName})` : ''}`,
        getClientIp(req)
      );

      sendToSessionClients(
        sessionId,
        'session:reset',
        { sessionId },
        existingSession?.studentId
      );
      broadcastToProctors('session:reset', { sessionId });

      res.json({ success: true });
    }
  );

  // PROCTOR: Add minutes to authoritative timer
  app.post(
    '/api/sessions/:sessionId/add-time',
    requireAuth,
    requireRole(['super_admin', 'admin', 'guru']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const { sessionId } = req.params;
      const additionalMinutes = Number(req.body?.additionalMinutes);
      if (!Number.isFinite(additionalMinutes) || additionalMinutes <= 0 || additionalMinutes > 180) {
        res.status(400).json({ success: false, message: 'Tambahan waktu harus antara 1 - 180 menit.' });
        return;
      }

      const session = getExamSessionById(sessionId);
      if (!session) {
        res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
        return;
      }

      const nowMs = Date.now();
      const baseRemaining = computeAuthoritativeRemainingSeconds(session, nowMs);
      const nextRemaining = baseRemaining + Math.round(additionalMinutes * 60);

      const updatedSession: ExamSession = {
        ...session,
        remainingSeconds: nextRemaining,
        serverLastTickAt: nowMs
      };
      saveExamSession(updatedSession);

      appendActivityLog(
        authUser.userId,
        authUser.username,
        authUser.role,
        'ADD_EXAM_TIME',
        `Proktor menambah waktu +${additionalMinutes} menit untuk ${session.studentName}`,
        getClientIp(req)
      );

      sendToSessionClients(sessionId, 'session:time_added', {
        sessionId,
        remainingSeconds: nextRemaining,
        additionalMinutes
      });
      broadcastToProctors('session:update', updatedSession);

      res.json({ success: true, session: updatedSession });
    }
  );

  // PROCTOR: Import emergency .cbt backup JSON into SQLite
  app.post(
    '/api/sessions/:sessionId/import-emergency',
    requireAuth,
    requireRole(['super_admin', 'admin', 'guru']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const { payload } = req.body || {};
      if (!payload || !payload.sessionId || !payload.answers) {
        res.status(400).json({ success: false, message: 'Format berkas darurat tidak valid.' });
        return;
      }

      const existing = getExamSessionById(payload.sessionId);
      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const mergedAnswers = existing
        ? { ...existing.answers, ...payload.answers }
        : payload.answers;
      const totalAnswered = Object.values(mergedAnswers).filter(
        (a: any) => a && a.isAnswered
      ).length;

      const updatedSession: ExamSession = existing
        ? {
            ...existing,
            answers: mergedAnswers,
            totalAnswered,
            lastHeartbeat: nowStr
          }
        : {
            id: payload.sessionId,
            examId: payload.examId || '',
            studentId: payload.studentId || '',
            studentName: payload.studentName || 'Siswa',
            nisn: payload.nisn || '',
            namaKelas: payload.namaKelas || '',
            roomName: 'LAB-RECOVERY',
            tokenUsed: payload.tokenUsed || '',
            status: 'sedang_mengerjakan',
            startedAt: payload.exportedAt || nowStr,
            lastHeartbeat: nowStr,
            ipAddress: getClientIp(req),
            deviceInfo: 'Imported Emergency Backup',
            remainingSeconds: 0,
            answers: mergedAnswers,
            questionOrder: Object.keys(mergedAnswers),
            totalAnswered,
            totalQuestions: payload.totalQuestions || Object.keys(mergedAnswers).length
          };

      saveExamSession(updatedSession);
      appendActivityLog(
        authUser.userId,
        authUser.username,
        authUser.role,
        'IMPORT_EMERGENCY_BACKUP',
        `Proktor mengimpor cadangan darurat untuk ${updatedSession.studentName}`,
        getClientIp(req)
      );
      broadcastToProctors('session:update', updatedSession);

      res.json({ success: true, session: updatedSession });
    }
  );

  // Grading essay score on server
  app.post(
    '/api/results/:resultId/grade-essay',
    requireAuth,
    requireRole(['super_admin', 'admin', 'guru']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const { resultId } = req.params;
      const { questionId, score, feedback } = req.body || {};
      const numScore = Number(score);
      if (!Number.isFinite(numScore) || numScore < 0) {
        res.status(400).json({ success: false, message: 'Skor essay tidak valid.' });
        return;
      }

      const existing = getExamResults().find((r) => r.id === resultId);
      if (!existing) {
        res.status(404).json({ success: false, message: 'Data hasil ujian tidak ditemukan.' });
        return;
      }

      // Also update scoreEarned in corresponding exam_session if present
      const sessId = resultId.startsWith('res-') ? resultId.slice(4) : '';
      let computedTotalEssay = numScore;
      if (sessId && questionId) {
        const sess = getExamSessionById(sessId);
        if (sess && sess.answers[questionId]) {
          sess.answers[questionId] = {
            ...sess.answers[questionId],
            scoreEarned: numScore,
            feedback: feedback || ''
          };
          const allQuestions = getQuestions().filter((q) => q.tipe === 'essay');
          const essayIds = new Set(allQuestions.map((q) => q.id));
          let sumEssay = 0;
          for (const [qId, ans] of Object.entries(sess.answers)) {
            if (essayIds.has(qId)) {
              sumEssay += Number(ans.scoreEarned) || 0;
            }
          }
          computedTotalEssay = sumEssay;
          sess.scoreTotal = existing.nilaiObjektif + computedTotalEssay;
          sess.essayGraded = true;
          saveExamSession(sess);
        }
      }

      const finalScore = existing.nilaiObjektif + computedTotalEssay;
      const updatedResult = {
        ...existing,
        nilaiEssay: computedTotalEssay,
        nilaiAkhir: finalScore,
        statusLulus: (finalScore >= existing.kkm ? 'LULUS' : 'TIDAK LULUS') as 'LULUS' | 'TIDAK LULUS',
        essayGraded: true
      };

      saveExamResult(updatedResult);
      appendActivityLog(
        authUser.userId,
        authUser.username,
        authUser.role,
        'GRADE_ESSAY',
        `Guru memberi skor essay ${numScore} pada ${existing.studentName} (Nilai Akhir: ${finalScore})`,
        getClientIp(req)
      );

      res.json({ success: true, result: updatedResult });
    }
  );

  app.delete(
    '/api/results/:resultId',
    requireAuth,
    requireRole(['super_admin', 'admin', 'guru']),
    (req, res) => {
      deleteExamResultById(req.params.resultId);
      res.json({ success: true });
    }
  );

  // Backups, Restore & Factory Reset
  app.post(
    '/api/backups',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const type = (req.body?.type || 'full') as 'full' | 'database_only' | 'questions_only';
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `cbt_sqlite_backup_${type}_${timestamp}.json`;
      const dump = exportFullDump();
      const payloadString = JSON.stringify(dump, null, 2);
      const sizeKb = Math.max(1, Math.round(payloadString.length / 1024));

      const item = {
        id: `bkp-${Date.now()}`,
        fileName,
        createdAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
        sizeKb,
        type,
        dataPayload: payloadString
      };
      saveBackup(item);
      appendActivityLog(
        authUser.userId,
        authUser.username,
        authUser.role,
        'CREATE_BACKUP',
        `Membuat cadangan database SQLite: ${fileName} (${sizeKb} KB)`,
        getClientIp(req)
      );
      res.json({ success: true, backup: item });
    }
  );

  app.post(
    '/api/restore',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const { dump } = req.body || {};
      if (!dump || typeof dump !== 'object') {
        res.status(400).json({ success: false, message: 'Format file backup tidak valid.' });
        return;
      }
      restoreFromDump(dump);
      appendActivityLog(
        authUser.userId,
        authUser.username,
        authUser.role,
        'RESTORE_DATABASE',
        'Memulihkan database SQLite dari file cadangan JSON',
        getClientIp(req)
      );
      res.json({ success: true });
    }
  );

  app.post(
    '/api/reset-db',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      resetDatabaseToFactory();
      appendActivityLog(
        authUser.userId,
        authUser.username,
        authUser.role,
        'FACTORY_RESET',
        'Reset database SQLite ke pengaturan awal madrasah',
        getClientIp(req)
      );
      res.json({ success: true });
    }
  );

  app.post('/api/logs', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const { action, details } = req.body || {};
    if (typeof action !== 'string') {
      res.status(400).json({ success: false });
      return;
    }
    const log = appendActivityLog(
      authUser.userId,
      authUser.username,
      authUser.role,
      action.slice(0, 80),
      String(details || '').slice(0, 300),
      getClientIp(req)
    );
    res.json({ success: true, log });
  });

  const server = http.createServer(app);

  // Frontend serving: Vite dev middleware in dev, dist/ static in production
  if (!IS_PROD && fs.existsSync(path.resolve(process.cwd(), 'vite.config.ts'))) {
    // Evict any previously registered VitePWA dev-sw.js that might cache stale index.html without @react-refresh preamble
    app.get('/dev-sw.js', (_req, res) => {
      res
        .type('application/javascript')
        .set('Cache-Control', 'no-store')
        .send(
          `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", async () => {
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: "window" });
    clients.forEach((c) => c.navigate(c.url));
  } catch (_) {}
});`
        );
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: { server }
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://localhost:${PORT}`);
    if (reqUrl.pathname !== '/ws') {
      return; // Allow Vite HMR upgrade handler when enabled
    }

    const token = reqUrl.searchParams.get('token') || '';
    const authUser = verifyAuthToken(token);
    if (!authUser) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    const sessionId = reqUrl.searchParams.get('sessionId') || undefined;
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, authUser, sessionId);
    });
  });

  wss.on('connection', (ws: WebSocket, authUser: AuthTokenPayload, sessionId?: string) => {
    const meta: WsClientMeta = { ws, user: authUser, sessionId };
    wsClients.add(meta);

    ws.send(JSON.stringify({ type: 'ws:connected', payload: { role: authUser.role, sessionId } }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'subscribe_session' && typeof msg.sessionId === 'string') {
          meta.sessionId = msg.sessionId;
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      wsClients.delete(meta);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    const info = getRuntimeInfo();
    console.log('');
    console.log('==============================================================');
    console.log('  CBT MADRASAH SERVER (PORTABLE LAN + SQLITE + WEBSOCKET)');
    console.log('==============================================================');
    console.log(`  Database SQLite : ${info.dbPath}`);
    console.log(`  Port Server     : ${PORT}`);
    console.log(`  Akses Lokal     : http://localhost:${PORT}`);
    info.lanUrls.forEach((u) => console.log(`  Akses Siswa LAN : ${u}`));
    console.log('==============================================================');
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('Failed to start CBT Madrasah server:', err);
  process.exit(1);
});
