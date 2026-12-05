import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  Exam,
  ExamResult,
  ExamSession,
  ExamViolation,
  ExamViolationType,
  LanInterfaceInfo,
  LanInterfaceKind,
  Question,
  Student,
  StudentAnswer,
  ServerRuntimeInfo
} from './src/types.ts';
import {
  appendActivityLog,
  appendEmergencyImportAuditLog,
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
  getEmergencyImportAuditLogs,
  getExamResults,
  getExamSessionById,
  getExamSessionsMap,
  getExams,
  getKisiKisiList,
  getMadrasah,
  getMediaLibrary,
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
  setMediaLibrary,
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
  mergeAnswersSafely,
  requireAuth,
  requireRole,
  roundScore,
  sanitizeExamForStudent,
  sanitizeQuestionForStudent,
  shuffleArray,
  signAuthToken,
  verifyAuthToken,
  type AuthenticatedRequest,
  type AuthTokenPayload
} from './server/security.ts';
import { validateEmergencyBackupInput } from './src/utils/emergencySchemaValidator.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
const START_TIME_MS = Date.now();

function isPrivateLanIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return false;
  }
  return (
    parts[0] === 10 ||
    (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
  );
}

function isVirtualOrTunnelIp(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4) return false;
  // CGNAT / Tailscale / ZeroTier range 100.64.0.0/10
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  return false;
}

function classifyInterfaceKind(ifaceName: string, ip: string): LanInterfaceKind {
  const lower = (ifaceName || '').toLowerCase();
  const virtualKeywords = [
    'vethernet',
    'virtual',
    'vmware',
    'vbox',
    'virtualbox',
    'docker',
    'wsl',
    'hyper-v',
    'br-',
    'veth',
    'tun',
    'tap',
    'tailscale',
    'zerotier',
    'hamachi',
    'radmin',
    'utun',
    'bluetooth',
    'npcap',
    'loopback',
    'wireguard',
    'cisco',
    'fortinet',
    'teredo',
    'isatap',
    'vpn'
  ];
  if (virtualKeywords.some((kw) => lower.includes(kw)) || isVirtualOrTunnelIp(ip)) {
    return 'virtual';
  }

  const wifiKeywords = ['wi-fi', 'wifi', 'wlan', 'wlp', 'wireless', 'airport'];
  if (wifiKeywords.some((kw) => lower.includes(kw))) {
    return 'wifi';
  }

  const ethernetKeywords = [
    'ethernet',
    'eth',
    'enp',
    'eno',
    'ens',
    'em',
    'lan',
    'kabel',
    'local area',
    'realtek',
    'gigabit'
  ];
  if (ethernetKeywords.some((kw) => lower.includes(kw)) || /^en\d+$/i.test(lower.trim())) {
    return 'ethernet';
  }

  return 'other';
}

function scoreLanInterface(info: LanInterfaceInfo): number {
  let score = 0;
  // Non-link-local comes before link-local (169.254.x.x APIPA)
  if (info.isLinkLocal) score += 1000;
  // Private RFC1918 LAN comes before non-RFC1918
  if (!info.isPrivateLan) score += 500;
  // Physical Ethernet LAN cable first, then other physical, then Wi-Fi, then virtual
  if (info.kind === 'ethernet') score += 0;
  else if (info.kind === 'other') score += 20;
  else if (info.kind === 'wifi') score += 40;
  else score += 200;

  // Prefer 192.168.x.x or 10.x.x.x over 172.16-31.x.x (frequently used by Docker/WSL bridges)
  if (info.address.startsWith('172.')) score += 5;
  return score;
}

function getLocalLanInterfaces(): LanInterfaceInfo[] {
  const nets = os.networkInterfaces();
  const byIp = new Map<string, LanInterfaceInfo>();

  for (const [ifaceName, ifaceList] of Object.entries(nets)) {
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family !== 'IPv4' || iface.internal || !iface.address) continue;
      const isLinkLocal = iface.address.startsWith('169.254.');
      const isPrivateLan = isPrivateLanIpv4(iface.address);
      const kind = classifyInterfaceKind(ifaceName, iface.address);
      const candidate: LanInterfaceInfo = {
        name: ifaceName,
        address: iface.address,
        netmask: iface.netmask || '255.255.255.0',
        kind,
        isPrivateLan,
        isLinkLocal,
        url: `http://${iface.address}:${PORT}`
      };

      const existing = byIp.get(iface.address);
      if (!existing || scoreLanInterface(candidate) < scoreLanInterface(existing)) {
        byIp.set(iface.address, candidate);
      }
    }
  }

  return Array.from(byIp.values()).sort((a, b) => scoreLanInterface(a) - scoreLanInterface(b));
}

function getLocalLanIps(): string[] {
  return getLocalLanInterfaces().map((item) => item.address);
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

function buildTimedSessionsMap(): { [id: string]: ExamSession } {
  const timedSessions: { [id: string]: ExamSession } = {};
  for (const [sid, sess] of Object.entries(getExamSessionsMap())) {
    timedSessions[sid] = withAuthoritativeTimer(sess);
  }
  return timedSessions;
}

function detectAffectedQuestionBanks(
  prevQuestions: Question[],
  nextQuestions: Question[]
): Set<string> {
  const affectedBankIds = new Set<string>();
  const prevMap = new Map(prevQuestions.map((q) => [q.id, q]));
  const nextMap = new Map(nextQuestions.map((q) => [q.id, q]));

  for (const q of nextQuestions) {
    const old = prevMap.get(q.id);
    if (!old) {
      affectedBankIds.add(q.bankId);
      continue;
    }
    const bobotChanged = roundScore(Number(old.bobot) || 0) !== roundScore(Number(q.bobot) || 0);
    const keyOrStructChanged =
      old.bankId !== q.bankId ||
      old.tipe !== q.tipe ||
      JSON.stringify(old.options || null) !== JSON.stringify(q.options || null) ||
      JSON.stringify(old.trueFalseStatements || null) !== JSON.stringify(q.trueFalseStatements || null) ||
      JSON.stringify(old.matchingPairs || null) !== JSON.stringify(q.matchingPairs || null) ||
      JSON.stringify(old.kunciJawabanSingkat || null) !== JSON.stringify(q.kunciJawabanSingkat || null);

    if (bobotChanged || keyOrStructChanged) {
      affectedBankIds.add(q.bankId);
      if (old.bankId !== q.bankId) {
        affectedBankIds.add(old.bankId);
      }
    }
  }

  for (const old of prevQuestions) {
    if (!nextMap.has(old.id)) {
      affectedBankIds.add(old.bankId);
    }
  }

  return affectedBankIds;
}

/**
 * Reconciles any finished exam sessions (`selesai` / `waktu_habis`) that lack
 * a corresponding `exam_results` row, have missing student/class metadata,
 * or have drifted scores/pass status after question weights or keys changed.
 */
function reconcileMissingExamResults(affectedBankIds?: Set<string>): {
  reconciledCount: number;
  reconciledResults: ExamResult[];
  updatedSessions: ExamSession[];
} {
  const allSessions = getExamSessionsMap();
  const existingResults = getExamResults();
  const examsList = getExams();
  const allQuestions = getQuestions();
  const studentsList = getStudents();

  const examMap = new Map(examsList.map((e) => [e.id, e]));
  const studentMap = new Map(studentsList.map((s) => [s.id, s]));
  const resultMap = new Map(existingResults.map((r) => [r.id, r]));

  const reconciledResults: ExamResult[] = [];
  const updatedSessions: ExamSession[] = [];
  let reconciledCount = 0;

  for (const sess of Object.values(allSessions)) {
    if (sess.status !== 'selesai' && sess.status !== 'waktu_habis') continue;
    const exam = examMap.get(sess.examId);
    if (!exam) continue;
    if (affectedBankIds && affectedBankIds.size > 0 && !affectedBankIds.has(exam.bankId)) {
      continue;
    }

    const resultId = `res-${sess.id}`;
    const existingRes = resultMap.get(resultId);
    const student = studentMap.get(sess.studentId);

    const enrichedSession: ExamSession = {
      ...sess,
      studentName: sess.studentName?.trim() || student?.nama || 'Peserta',
      nisn: sess.nisn?.trim() || student?.nisn || '-',
      namaKelas: sess.namaKelas?.trim() || student?.namaKelas || '-',
      roomName: sess.roomName?.trim() || student?.ruangId || 'LAB-01'
    };

    const { updatedSession, resultRecord } = gradeSessionOnServer(
      enrichedSession,
      exam,
      allQuestions,
      sess.status === 'waktu_habis',
      {
        preserveFinishedAt: true,
        existingEssayScore: existingRes?.nilaiEssay,
        existingEssayGraded: existingRes?.essayGraded ?? sess.essayGraded
      }
    );

    const hasAnswerScoreDiff = Object.keys(updatedSession.answers || {}).some((qId) => {
      const prevEarned = sess.answers?.[qId]?.scoreEarned;
      const nextEarned = updatedSession.answers?.[qId]?.scoreEarned;
      return prevEarned !== nextEarned;
    });

    const hasScoreOrMetaDiff =
      !existingRes ||
      existingRes.totalSoal !== resultRecord.totalSoal ||
      existingRes.benarCount !== resultRecord.benarCount ||
      existingRes.salahCount !== resultRecord.salahCount ||
      existingRes.kosongCount !== resultRecord.kosongCount ||
      roundScore(existingRes.nilaiObjektif) !== roundScore(resultRecord.nilaiObjektif) ||
      roundScore(existingRes.nilaiEssay) !== roundScore(resultRecord.nilaiEssay) ||
      roundScore(existingRes.nilaiAkhir) !== roundScore(resultRecord.nilaiAkhir) ||
      existingRes.kkm !== resultRecord.kkm ||
      existingRes.statusLulus !== resultRecord.statusLulus ||
      existingRes.essayGraded !== resultRecord.essayGraded ||
      (!existingRes.namaKelas?.trim() && Boolean(student?.namaKelas?.trim())) ||
      roundScore(Number(sess.scoreTotal) || 0) !== roundScore(Number(updatedSession.scoreTotal) || 0) ||
      Boolean(sess.isPassed) !== Boolean(updatedSession.isPassed) ||
      hasAnswerScoreDiff;

    if (!hasScoreOrMetaDiff && existingRes) {
      continue;
    }

    saveExamSession(updatedSession);
    saveExamResult(resultRecord);
    reconciledResults.push(resultRecord);
    updatedSessions.push(updatedSession);
    reconciledCount++;
  }

  return { reconciledCount, reconciledResults, updatedSessions };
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

function broadcastToSuperAdmins(eventType: string, payload: unknown): void {
  const frame = JSON.stringify({ type: eventType, payload });
  for (const client of wsClients) {
    if (client.ws.readyState === WebSocket.OPEN && client.user.role === 'super_admin') {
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
  const lanInterfaces = getLocalLanInterfaces();
  const lanIps = lanInterfaces.map((item) => item.address);
  const lanUrls = lanInterfaces.map((item) => item.url);
  return {
    port: PORT,
    lanIps,
    lanUrls: lanUrls.length > 0 ? lanUrls : [`http://localhost:${PORT}`],
    lanInterfaces,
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
  app.use(express.json({ limit: '50mb' }));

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

    const ip = getClientIp(req);
    const result = authenticateUser(identifier, password, role, ip);
    if (!result.success || !result.user) {
      res.status(401).json({ success: false, message: result.message });
      return;
    }

    const token = signAuthToken(result.user);
    const loginLog = appendActivityLog(
      result.user.id,
      result.user.name,
      result.user.role,
      'USER_LOGIN',
      `Pengguna ${result.user.name} (${result.user.role}) berhasil login dari ${ip}`,
      ip
    );
    broadcastToProctors('user:login', {
      user: result.user,
      log: loginLog
    });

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
    if (authUser.role !== 'siswa') {
      reconcileMissingExamResults();
    }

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

      const referencedMediaIds = new Set<string>();
      for (const q of sanitizedQuestions) {
        const matches = (q.pertanyaan || '').matchAll(/\[GAMBAR:([^\]|]+)(?:\|[^\]]*)?\]/g);
        for (const m of matches) {
          if (m[1]) referencedMediaIds.add(m[1].trim());
        }
      }
      const studentMediaLibrary =
        referencedMediaIds.size > 0
          ? getMediaLibrary().filter((item) => referencedMediaIds.has(item.id))
          : [];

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
        mediaLibrary: studentMediaLibrary,
        kisiKisiList: [],
        exams: allExams.map((ex) =>
          sanitizeExamForStudent(
            ex,
            allQuestions.filter((q) => q.bankId === ex.bankId).length
          )
        ),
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
      mediaLibrary: getMediaLibrary(),
      kisiKisiList: getKisiKisiList(),
      exams: allExams,
      examSessions: timedSessions,
      examResults: allResults,
      activityLogs: getActivityLogs(),
      emergencyImportAuditLogs:
        authUser.role === 'super_admin' ? getEmergencyImportAuditLogs(300) : [],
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
          for (const client of wsClients) {
            if (client.ws.readyState === WebSocket.OPEN && client.user.role === 'siswa') {
              const matched = (payload as Student[]).find(
                (st) =>
                  st.id === client.user.studentId ||
                  st.userId === client.user.userId ||
                  st.username.toLowerCase() === client.user.username.toLowerCase()
              );
              if (matched) {
                client.ws.send(
                  JSON.stringify({
                    type: 'student:self_status',
                    payload: { studentId: matched.id, status: matched.status }
                  })
                );
              }
            }
          }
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
        case 'questions': {
          const authUser = req.authUser!;
          const prevQuestions = getQuestions();
          const nextQuestions = payload as Question[];
          const affectedBankIds = detectAffectedQuestionBanks(prevQuestions, nextQuestions);
          setQuestions(nextQuestions);

          if (affectedBankIds.size > 0) {
            const { reconciledCount, reconciledResults, updatedSessions } =
              reconcileMissingExamResults(affectedBankIds);
            if (reconciledCount > 0) {
              updatedSessions.forEach((sess) => {
                broadcastToProctors('session:update', sess);
              });
              reconciledResults.forEach((resultRecord) => {
                broadcastToProctors('result:update', resultRecord);
                const sid = resultRecord.id.startsWith('res-') ? resultRecord.id.slice(4) : '';
                if (sid) {
                  sendToSessionClients(sid, 'result:update', resultRecord, resultRecord.studentId);
                }
              });
              appendActivityLog(
                authUser.userId,
                authUser.username,
                authUser.role,
                'RECALCULATE_RESULTS',
                `Menghitung ulang ${reconciledCount} nilai peserta otomatis setelah perubahan bobot/soal pada bank soal`,
                getClientIp(req)
              );
              res.json({
                success: true,
                recalculatedCount: reconciledCount,
                examResults: getExamResults(),
                examSessions: buildTimedSessionsMap()
              });
              return;
            }
          }

          res.json({ success: true, recalculatedCount: 0 });
          return;
        }
        case 'mediaLibrary':
          setMediaLibrary(payload);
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

    const linkedBank = getQuestionBanks().find((b) => b.id === exam.bankId);
    const linkedSubject = getSubjects().find(
      (s) =>
        (linkedBank && s.id === linkedBank.subjectId) ||
        s.namaMataPelajaran.trim().toLowerCase() === (exam.subjectName || '').trim().toLowerCase()
    );
    if (linkedSubject && linkedSubject.status === 'nonaktif') {
      res.status(403).json({
        success: false,
        code: 'SUBJECT_INACTIVE',
        message: `Mata pelajaran "${linkedSubject.namaMataPelajaran}" sedang dinonaktifkan oleh Operator Madrasah.`
      });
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
    if (student.status !== 'aktif') {
      const clientIp = getClientIp(req);
      appendActivityLog(
        authUser.userId,
        student.nama,
        'siswa',
        'EXAM_START_BLOCKED_INACTIVE',
        `Akses ujian ${exam.namaUjian} ditolak karena status siswa ${student.nama} nonaktif (IP ${clientIp})`,
        clientIp
      );
      res.status(403).json({
        success: false,
        code: 'STUDENT_INACTIVE',
        message:
          'Status peserta Anda sedang NONAKTIF. Hanya siswa berstatus AKTIF yang memenuhi syarat untuk mengikuti ujian. Silakan hubungi Operator Madrasah atau Proktor.'
      });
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
        broadcastToProctors('result:update', graded.resultRecord);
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

      const nextMatchingOrder: { [qId: string]: string[] } = {
        ...(resumedSession.matchingOptionsOrder || {})
      };
      let matchingOrderUpdated = false;
      for (const q of bankQuestions) {
        if (q.tipe === 'menjodohkan' && q.matchingPairs && q.matchingPairs.length > 0) {
          const targets = q.matchingPairs.map((p) => String(p.match || '').trim()).filter(Boolean);
          const existingOrder = nextMatchingOrder[q.id];
          const isSameMultiset =
            Array.isArray(existingOrder) &&
            existingOrder.length === targets.length &&
            (() => {
              const counts = new Map<string, number>();
              for (const t of targets) counts.set(t, (counts.get(t) || 0) + 1);
              for (const item of existingOrder) {
                const clean = String(item || '').trim();
                const prev = counts.get(clean) || 0;
                if (prev <= 0) return false;
                counts.set(clean, prev - 1);
              }
              return true;
            })();
          if (targets.length > 0 && !isSameMultiset) {
            nextMatchingOrder[q.id] = shuffleArray(targets);
            matchingOrderUpdated = true;
          }
        }
      }
      if (matchingOrderUpdated) {
        resumedSession.matchingOptionsOrder = nextMatchingOrder;
      }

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
        exam: sanitizeExamForStudent(exam, bankQuestions.length)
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
    if (exam.jumlahSoal && exam.jumlahSoal > 0 && exam.jumlahSoal < questionIds.length) {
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
        const matches = qObj.matchingPairs
          .map((p) => String(p.match || '').trim())
          .filter(Boolean);
        if (matches.length > 0) {
          matchingOptionsOrder[qId] = shuffleArray(matches);
        }
      }
    }

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const initialAnswers: { [qId: string]: StudentAnswer } = {};
    for (const qId of questionIds) {
      const qObj = qMap.get(qId);
      const usesMatchingPairs =
        qObj?.tipe === 'menjodohkan' &&
        Boolean(qObj.matchingPairs && qObj.matchingPairs.length > 0);
      initialAnswers[qId] = {
        questionId: qId,
        tipe: qObj?.tipe || 'pilihan_ganda',
        jawaban:
          qObj?.tipe === 'pilihan_ganda_kompleks'
            ? []
            : qObj?.tipe === 'benar_salah' || usesMatchingPairs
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
      exam: sanitizeExamForStudent(exam, bankQuestions.length)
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
    } else if (targetQ?.tipe === 'menjodohkan') {
      const validPairs = (targetQ.matchingPairs || []).filter(
        (p) => String(p.premise || '').trim().length > 0 && String(p.match || '').trim().length > 0
      );
      if (validPairs.length > 0) {
        hasAnswer =
          Boolean(value) &&
          typeof value === 'object' &&
          !Array.isArray(value) &&
          validPairs.every((pair) => {
            const v = (value as Record<string, unknown>)[pair.id];
            return typeof v === 'string' && v.trim().length > 0;
          });
      } else if (targetQ.options && targetQ.options.length > 0) {
        hasAnswer = typeof value === 'string' && value.trim().length > 0;
      } else {
        hasAnswer = false;
      }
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
        broadcastToProctors('result:update', graded.resultRecord);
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
        ? mergeAnswersSafely(session.answers, offlineAnswers)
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
        const remainingBeforeFinish = Math.max(
          0,
          computeAuthoritativeRemainingSeconds(updatedSession) ||
            Number(updatedSession.remainingSeconds) ||
            0
        );
        updatedSession = {
          ...updatedSession,
          status: 'selesai',
          finishedAt: violation.timestamp,
          remainingSeconds: 0,
          remainingSecondsBeforeFinish:
            remainingBeforeFinish > 0
              ? remainingBeforeFinish
              : updatedSession.remainingSecondsBeforeFinish,
          deviceLocked: false,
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
    if (resultRecord) {
      broadcastToProctors('result:update', resultRecord);
    }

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
      const mergedAnswers = mergeAnswersSafely(session.answers, answers);
      const totalAnswered = Object.values(mergedAnswers).filter(
        (a: any) => a && a.isAnswered
      ).length;
      const updatedSession: ExamSession = {
        ...session,
        answers: mergedAnswers,
        totalAnswered,
        lastHeartbeat: new Date().toISOString().replace('T', ' ').substring(0, 19)
      };

      if (updatedSession.status === 'selesai' || updatedSession.status === 'waktu_habis') {
        const exam = getExams().find((e) => e.id === updatedSession.examId);
        if (exam) {
          const existingRes = getExamResults().find((r) => r.id === `res-${updatedSession.id}`);
          const graded = gradeSessionOnServer(
            updatedSession,
            exam,
            getQuestions(),
            updatedSession.status === 'waktu_habis',
            {
              preserveFinishedAt: true,
              existingEssayScore: existingRes?.nilaiEssay,
              existingEssayGraded: existingRes?.essayGraded ?? updatedSession.essayGraded
            }
          );
          saveExamSession(graded.updatedSession);
          saveExamResult(graded.resultRecord);
          broadcastToProctors('session:update', graded.updatedSession);
          broadcastToProctors('result:update', graded.resultRecord);
          res.json({ success: true, session: graded.updatedSession, result: graded.resultRecord });
          return;
        }
      }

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

    const mergedAnswers =
      offlineAnswers && typeof offlineAnswers === 'object'
        ? mergeAnswersSafely(session.answers, offlineAnswers)
        : session.answers;
    const sessionToGrade: ExamSession = {
      ...session,
      answers: mergedAnswers,
      totalAnswered: Object.values(mergedAnswers).filter((a: any) => a && a.isAnswered).length
    };

    const existingRes = getExamResults().find((r) => r.id === `res-${session.id}`);
    const { updatedSession, resultRecord } = gradeSessionOnServer(
      sessionToGrade,
      exam,
      getQuestions(),
      Boolean(autoSubmit),
      {
        preserveFinishedAt: Boolean(session.finishedAt && (session.status === 'selesai' || session.status === 'waktu_habis')),
        existingEssayScore: existingRes?.nilaiEssay,
        existingEssayGraded: existingRes?.essayGraded ?? session.essayGraded
      }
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
    broadcastToProctors('result:update', resultRecord);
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

  // SUPER ADMIN / OPERATOR CBT: Reset student session (either preserve progress or full wipe)
  app.post(
    '/api/sessions/:sessionId/reset',
    requireAuth,
    requireRole(['super_admin', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const { sessionId } = req.params;
      const preserveProgress = Boolean(req.body?.preserveProgress);
      const existingSession = getExamSessionById(sessionId);

      if (preserveProgress) {
        if (!existingSession) {
          res.status(404).json({
            success: false,
            message: 'Sesi ujian tidak ditemukan sehingga progres tidak dapat dipulihkan.'
          });
          return;
        }

        const exam = getExams().find((e) => e.id === existingSession.examId);
        const nowMs = Date.now();
        const examDurationSec = Math.max(60, (Number(exam?.durasiMenit) || 60) * 60);

        let restoredRemaining = 0;
        if (existingSession.status === 'sedang_mengerjakan') {
          restoredRemaining = computeAuthoritativeRemainingSeconds(existingSession, nowMs);
        } else if (
          Number.isFinite(existingSession.remainingSecondsBeforeFinish) &&
          (existingSession.remainingSecondsBeforeFinish || 0) > 0
        ) {
          restoredRemaining = Math.floor(existingSession.remainingSecondsBeforeFinish!);
        } else if (existingSession.remainingSeconds > 0) {
          restoredRemaining = Math.floor(existingSession.remainingSeconds);
        } else {
          const startedMs = existingSession.startedAt
            ? Date.parse(existingSession.startedAt.replace(' ', 'T') + 'Z')
            : NaN;
          const finishedMs = existingSession.finishedAt
            ? Date.parse(existingSession.finishedAt.replace(' ', 'T') + 'Z')
            : nowMs;
          if (Number.isFinite(startedMs) && Number.isFinite(finishedMs) && finishedMs >= startedMs) {
            const elapsed = Math.floor((finishedMs - startedMs) / 1000);
            restoredRemaining = Math.max(300, examDurationSec - elapsed);
          } else {
            restoredRemaining = examDurationSec;
          }
        }

        const restoredSession: ExamSession = {
          ...existingSession,
          status: 'sedang_mengerjakan',
          finishedAt: undefined,
          remainingSeconds: Math.max(60, restoredRemaining),
          remainingSecondsBeforeFinish: undefined,
          serverLastTickAt: nowMs,
          lastHeartbeat: new Date(nowMs).toISOString().replace('T', ' ').substring(0, 19),
          deviceLocked: false,
          deviceLockId: undefined,
          terminatedByViolation: false,
          terminationReason: undefined,
          scoreTotal: undefined,
          isPassed: undefined,
          essayGraded: undefined
        };

        saveExamSession(restoredSession);
        deleteExamResultBySessionId(sessionId);

        appendActivityLog(
          authUser.userId,
          authUser.username,
          authUser.role,
          'RESET_SESSION_KEEP_PROGRESS',
          `Super Admin / Operator CBT (${authUser.username}) mereset ulang sesi ${existingSession.studentName} tanpa menghapus progres (${restoredSession.totalAnswered}/${restoredSession.totalQuestions} jawaban & sisa waktu ${Math.ceil(restoredSession.remainingSeconds / 60)} menit dipertahankan)`,
          getClientIp(req)
        );

        sendToSessionClients(
          sessionId,
          'session:reset_keep_progress',
          { sessionId, session: restoredSession },
          existingSession.studentId
        );
        broadcastToProctors('session:reset_keep_progress', {
          sessionId,
          session: restoredSession
        });

        res.json({
          success: true,
          preserveProgress: true,
          session: restoredSession,
          message: `Sesi ujian ${existingSession.studentName} berhasil di-reset tanpa menghapus progres jawaban (${restoredSession.totalAnswered}/${restoredSession.totalQuestions} terjawab).`
        });
        return;
      }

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

      res.json({ success: true, preserveProgress: false });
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

  // SUPER ADMIN ONLY: Read dedicated emergency .cbt import audit log
  app.get(
    '/api/audit/emergency-imports',
    requireAuth,
    requireRole(['super_admin']),
    (_req: AuthenticatedRequest, res) => {
      res.json({
        success: true,
        logs: getEmergencyImportAuditLogs(300)
      });
    }
  );

  // SUPER ADMIN ONLY: Record client-side failed .cbt parse/validation attempts in audit log
  app.post(
    '/api/audit/emergency-imports/failed',
    requireAuth,
    requireRole(['super_admin']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const body = req.body || {};
      const rawFileName = typeof body.fileName === 'string' ? path.basename(body.fileName.trim()) : '';
      const cleanFileName = (rawFileName || 'berkas-tidak-dikenal.cbt').slice(0, 180);
      const rawFileSize = Number(body.fileSizeBytes);
      const fileSizeBytes = Number.isFinite(rawFileSize) && rawFileSize >= 0 ? Math.floor(rawFileSize) : undefined;
      const mode = body.mode === 'finalize_and_grade' ? 'finalize_and_grade' : 'restore_session';
      const checksumStatus =
        body.checksumStatus === 'valid' || body.checksumStatus === 'mismatch'
          ? body.checksumStatus
          : 'missing';
      const schemaValid = Boolean(body.schemaValid);
      const cleanMessage =
        typeof body.message === 'string' && body.message.trim()
          ? body.message.trim().slice(0, 350)
          : 'Validasi skema atau integritas JSON gagal.';

      const examList = getExams();
      const rawExamId = typeof body.examId === 'string' ? body.examId.trim().slice(0, 128) : '';
      const matchedExam = rawExamId ? examList.find((e) => e.id === rawExamId) : undefined;

      const actorDisplayName =
        getAllUsersSanitized().find((u) => u.id === authUser.userId)?.name || authUser.username;
      const auditLog = appendEmergencyImportAuditLog({
        actorUserId: authUser.userId,
        actorUsername: authUser.username,
        actorName: actorDisplayName,
        fileName: cleanFileName,
        fileSizeBytes,
        sessionId: typeof body.sessionId === 'string' ? body.sessionId.trim().slice(0, 128) : '',
        studentName:
          typeof body.studentName === 'string' && body.studentName.trim()
            ? body.studentName.trim().slice(0, 120)
            : '-',
        nisn: typeof body.nisn === 'string' ? body.nisn.trim().slice(0, 40) : '-',
        examId: rawExamId,
        examName: matchedExam ? matchedExam.namaUjian : rawExamId || '-',
        answeredCount: Number.isFinite(Number(body.answeredCount)) ? Math.max(0, Math.floor(Number(body.answeredCount))) : 0,
        totalQuestions: Number.isFinite(Number(body.totalQuestions)) ? Math.max(0, Math.floor(Number(body.totalQuestions))) : 0,
        mode,
        status: 'gagal',
        checksumStatus,
        schemaValid,
        message: cleanMessage,
        ipAddress: getClientIp(req)
      });

      broadcastToSuperAdmins('audit:emergency_import', auditLog);
      res.json({ success: true, auditLog });
    }
  );

  // SUPER ADMIN ONLY: Import emergency .cbt backup JSON downloaded from student account into SQLite
  app.post(
    '/api/sessions/:sessionId/import-emergency',
    requireAuth,
    requireRole(['super_admin']),
    (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      const routeSessionId = String(req.params.sessionId || '').trim();
      const {
        payload,
        rawJson,
        fileName,
        fileSizeBytes,
        finalizeAndGrade = false
      } = req.body || {};

      const rawCleanName =
        typeof fileName === 'string' && fileName.trim()
          ? path.basename(fileName.trim()).slice(0, 180)
          : `${routeSessionId || 'cadangan'}.cbt`;
      const cleanSize =
        Number.isFinite(Number(fileSizeBytes)) && Number(fileSizeBytes) >= 0
          ? Math.floor(Number(fileSizeBytes))
          : undefined;
      const shouldFinalize = Boolean(finalizeAndGrade);
      const importMode: 'restore_session' | 'finalize_and_grade' = shouldFinalize
        ? 'finalize_and_grade'
        : 'restore_session';

      const validation = validateEmergencyBackupInput(
        typeof rawJson === 'string' ? rawJson : payload
      );
      const examList = getExams();
      const matchedExamForSummary = validation.summary.examId
        ? examList.find((e) => e.id === validation.summary.examId)
        : undefined;

      const actorDisplayName =
        getAllUsersSanitized().find((u) => u.id === authUser.userId)?.name || authUser.username;

      const recordFailedAudit = (
        msg: string,
        overrideChecksumStatus?: 'valid' | 'mismatch' | 'missing',
        overrideSchemaValid?: boolean
      ) => {
        const auditLog = appendEmergencyImportAuditLog({
          actorUserId: authUser.userId,
          actorUsername: authUser.username,
          actorName: actorDisplayName,
          fileName: rawCleanName,
          fileSizeBytes: cleanSize,
          sessionId: validation.summary.sessionId || routeSessionId,
          studentName: validation.summary.studentName || '-',
          nisn: validation.summary.nisn || '-',
          examId: validation.summary.examId || '',
          examName: matchedExamForSummary?.namaUjian || validation.summary.examId || '-',
          answeredCount: validation.summary.answeredCount,
          totalQuestions: validation.summary.totalQuestions,
          mode: importMode,
          status: 'gagal',
          checksumStatus: overrideChecksumStatus ?? validation.checksumStatus,
          schemaValid: overrideSchemaValid ?? validation.schemaValid,
          message: msg.slice(0, 350),
          ipAddress: getClientIp(req)
        });
        broadcastToSuperAdmins('audit:emergency_import', auditLog);
        appendActivityLog(
          authUser.userId,
          authUser.username,
          authUser.role,
          'IMPORT_EMERGENCY_BACKUP_FAILED',
          `Super Admin (${authUser.username}) gagal mengimpor berkas CBT darurat (${rawCleanName}): ${msg}`,
          getClientIp(req)
        );
        return auditLog;
      };

      if (!validation.valid || !validation.payload) {
        const errMessage = validation.errors[0] || 'Validasi skema atau integritas JSON berkas CBT darurat gagal.';
        const auditLog = recordFailedAudit(errMessage);
        res.status(400).json({
          success: false,
          message: errMessage,
          errors: validation.errors,
          checksumStatus: validation.checksumStatus,
          schemaValid: validation.schemaValid,
          auditLog
        });
        return;
      }

      const validPayload = validation.payload;
      const targetSessionId = validPayload.sessionId;
      if (routeSessionId !== targetSessionId) {
        const errMessage = 'ID sesi pada URL dan isi berkas CBT darurat tidak cocok.';
        const auditLog = recordFailedAudit(errMessage);
        res.status(400).json({
          success: false,
          message: errMessage,
          errors: [errMessage],
          checksumStatus: validation.checksumStatus,
          schemaValid: validation.schemaValid,
          auditLog
        });
        return;
      }

      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const existing = getExamSessionById(targetSessionId);
      const studentList = getStudents();
      const matchedStudent =
        studentList.find((s) => s.id === (existing?.studentId || validPayload.studentId)) ||
        (validPayload.nisn
          ? studentList.find((s) => s.nisn === validPayload.nisn)
          : undefined);
      const resolvedExamId = existing?.examId || validPayload.examId;
      const matchedExam = examList.find((e) => e.id === resolvedExamId);

      if (shouldFinalize && !matchedExam) {
        const errMessage =
          'Jadwal ujian pada berkas ini tidak ditemukan di server sehingga nilai belum dapat dihitung otomatis. Gunakan opsi Pulihkan ke Sesi.';
        const auditLog = recordFailedAudit(errMessage, 'valid', true);
        res.status(400).json({
          success: false,
          message: errMessage,
          errors: [errMessage],
          checksumStatus: 'valid',
          schemaValid: true,
          auditLog
        });
        return;
      }

      const mergedAnswers: Record<string, StudentAnswer> = existing
        ? { ...existing.answers, ...validPayload.answers }
        : validPayload.answers;
      const totalAnswered = Object.values(mergedAnswers).filter((a) => Boolean(a && a.isAnswered)).length;
      const baseOrder = Array.isArray(existing?.questionOrder) ? existing.questionOrder : [];
      const orderSet = new Set(baseOrder);
      for (const k of Object.keys(mergedAnswers)) {
        if (!orderSet.has(k)) orderSet.add(k);
      }
      const mergedQuestionOrder = Array.from(orderSet);

      const resolvedTotalQuestions = existing
        ? Math.max(existing.totalQuestions || 0, mergedQuestionOrder.length)
        : Math.max(
            validPayload.totalQuestions,
            mergedQuestionOrder.length,
            matchedExam?.jumlahSoal || 0
          );

      const baseSession: ExamSession = existing
        ? {
            ...existing,
            answers: mergedAnswers,
            questionOrder: mergedQuestionOrder,
            totalAnswered,
            totalQuestions: resolvedTotalQuestions,
            lastHeartbeat: nowStr
          }
        : {
            id: targetSessionId,
            examId: resolvedExamId,
            studentId: matchedStudent?.id || validPayload.studentId,
            studentName: matchedStudent?.nama || validPayload.studentName || 'Siswa',
            nisn: matchedStudent?.nisn || validPayload.nisn || '',
            namaKelas: matchedStudent?.namaKelas || validPayload.namaKelas || '',
            roomName:
              (matchedStudent?.ruangId
                ? getRooms().find((r) => r.id === matchedStudent.ruangId)?.namaRuang
                : undefined) || 'LAB-RECOVERY',
            tokenUsed: validPayload.tokenUsed || '',
            status: 'sedang_mengerjakan',
            startedAt: validPayload.exportedAt
              ? validPayload.exportedAt.replace('T', ' ').substring(0, 19)
              : nowStr,
            lastHeartbeat: nowStr,
            ipAddress: getClientIp(req),
            deviceInfo: 'Imported Emergency Backup (.cbt)',
            remainingSeconds: matchedExam ? matchedExam.durasiMenit * 60 : 0,
            answers: mergedAnswers,
            questionOrder: mergedQuestionOrder,
            totalAnswered,
            totalQuestions: resolvedTotalQuestions
          };

      let finalSession: ExamSession = baseSession;
      let resultRecord: ReturnType<typeof gradeSessionOnServer>['resultRecord'] | undefined;

      if (shouldFinalize && matchedExam) {
        const graded = gradeSessionOnServer(baseSession, matchedExam, getQuestions(), false);
        finalSession = graded.updatedSession;
        resultRecord = graded.resultRecord;
        saveExamSession(finalSession);
        saveExamResult(resultRecord);
        broadcastToProctors('result:update', resultRecord);
      } else {
        saveExamSession(finalSession);
      }

      const successMessage = resultRecord
        ? `Impor & penilaian berhasil (${totalAnswered}/${finalSession.totalQuestions} terjawab, nilai objektif: ${resultRecord.nilaiObjektif})`
        : `Pemulihan jawaban ke sesi berhasil (${totalAnswered}/${finalSession.totalQuestions} terjawab)`;

      const auditLog = appendEmergencyImportAuditLog({
        actorUserId: authUser.userId,
        actorUsername: authUser.username,
        actorName: actorDisplayName,
        fileName: rawCleanName,
        fileSizeBytes: cleanSize,
        sessionId: finalSession.id,
        studentName: finalSession.studentName,
        nisn: finalSession.nisn || '-',
        examId: resolvedExamId,
        examName: matchedExam?.namaUjian || resolvedExamId || '-',
        answeredCount: totalAnswered,
        totalQuestions: finalSession.totalQuestions,
        mode: importMode,
        status: 'berhasil',
        checksumStatus: 'valid',
        schemaValid: true,
        message: successMessage,
        ipAddress: getClientIp(req)
      });

      appendActivityLog(
        authUser.userId,
        authUser.username,
        authUser.role,
        'IMPORT_EMERGENCY_BACKUP',
        `Super Admin (${authUser.username}) mengimpor berkas CBT darurat (${rawCleanName}) untuk ${finalSession.studentName} (${totalAnswered}/${finalSession.totalQuestions} terjawab${resultRecord ? `, langsung selesai & dinilai: ${resultRecord.nilaiObjektif}` : ''})`,
        getClientIp(req)
      );
      broadcastToProctors('session:update', finalSession);
      broadcastToSuperAdmins('audit:emergency_import', auditLog);

      res.json({
        success: true,
        session: finalSession,
        result: resultRecord,
        checksumStatus: 'valid',
        schemaValid: true,
        createdNew: !existing,
        auditLog
      });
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
          computedTotalEssay = roundScore(sumEssay);
          sess.scoreTotal = roundScore(existing.nilaiObjektif + computedTotalEssay);
          sess.essayGraded = true;
          saveExamSession(sess);
          broadcastToProctors('session:update', sess);
        }
      }

      const finalScore = roundScore(existing.nilaiObjektif + computedTotalEssay);
      const updatedResult = {
        ...existing,
        nilaiEssay: computedTotalEssay,
        nilaiAkhir: finalScore,
        statusLulus: (finalScore >= existing.kkm ? 'LULUS' : 'TIDAK LULUS') as 'LULUS' | 'TIDAK LULUS',
        essayGraded: true
      };

      saveExamResult(updatedResult);
      broadcastToProctors('result:update', updatedResult);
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

  // Reconcile any finished exam sessions into exam_results and return latest dataset
  app.post(
    '/api/results/reconcile',
    requireAuth,
    requireRole(['super_admin', 'admin', 'guru']),
    (_req: AuthenticatedRequest, res) => {
      const { reconciledCount, reconciledResults, updatedSessions } = reconcileMissingExamResults();
      updatedSessions.forEach((sess) => {
        broadcastToProctors('session:update', sess);
      });
      reconciledResults.forEach((r) => {
        broadcastToProctors('result:update', r);
      });
      res.json({
        success: true,
        reconciledCount,
        examResults: getExamResults(),
        examSessions: buildTimedSessionsMap()
      });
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
    if (info.lanInterfaces && info.lanInterfaces.length > 0) {
      info.lanInterfaces.forEach((iface) => {
        const tag =
          iface.isLinkLocal
            ? 'LINK-LOCAL / CEK DHCP'
            : iface.kind === 'ethernet'
            ? 'KABEL LAN'
            : iface.kind === 'wifi'
            ? 'WI-FI'
            : iface.kind === 'virtual'
            ? 'VIRTUAL/VPN'
            : 'LAN';
        console.log(`  Akses Siswa LAN : ${iface.url}  [${tag} - ${iface.name}]`);
      });
    } else {
      info.lanUrls.forEach((u) => console.log(`  Akses Siswa LAN : ${u}`));
    }
    console.log('==============================================================');
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('Failed to start CBT Madrasah server:', err);
  process.exit(1);
});
