import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type {
  User,
  UserRole,
  MadrasahProfile,
  AcademicYear,
  Semester,
  ClassGroup,
  Subject,
  Teacher,
  Student,
  ExamRoom,
  ExamSessionConfig,
  QuestionBank,
  Question,
  Exam,
  ExamSession,
  ExamResult,
  StudentAnswer,
  ActivityLog,
  EmergencyImportAuditLog,
  BackupItem,
  SystemHealthStatus,
  KisiKisi,
  KisiKisiItem,
  ExamViolation,
  ExamViolationType,
  LiveViolationAlert,
  ServerRuntimeInfo,
  MediaLibraryItem
} from '../types';
import {
  defaultMadrasah,
  defaultAcademicYears,
  defaultSemesters,
  defaultClasses,
  defaultSubjects,
  defaultTeachers,
  defaultStudents,
  defaultUsers,
  defaultQuestionBanks,
  defaultQuestions,
  defaultExams,
  defaultExamSessions,
  defaultExamResults,
  defaultActivityLogs,
  defaultBackups,
  defaultRooms,
  defaultSessionConfigs
} from '../config/systemDefaults';
import { offlineSyncManager } from '../utils/offlineSyncManager';
import { validateEmergencyBackupInput } from '../utils/emergencySchemaValidator';
import { generateKisiKisiFromBank } from '../utils/kisiKisiGenerator';
import {
  registerExamBackgroundSync,
  requestSwBgSyncFlush,
  subscribeBackgroundSyncEvents
} from '../utils/pwaService';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

interface CBTContextType {
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
  users: User[];
  login: (identifier: string, pass: string, asRole?: UserRole) => Promise<{ success: boolean; message: string }>;
  loginWithUser: (user: User) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
  switchDemoRole: (role: UserRole) => void;

  // Madrasah & Server Runtime
  madrasah: MadrasahProfile;
  updateMadrasah: (data: Partial<MadrasahProfile>) => void;
  serverInfo: ServerRuntimeInfo | null;
  wsConnected: boolean;
  refreshServerInfo: () => Promise<void>;

  // Master Data
  academicYears: AcademicYear[];
  addAcademicYear: (ay: AcademicYear) => void;
  toggleAcademicYear: (id: string) => void;

  semesters: Semester[];
  toggleSemester: (id: string) => void;

  classes: ClassGroup[];
  addClass: (cls: ClassGroup) => void;
  updateClass: (cls: ClassGroup) => void;
  deleteClass: (id: string) => void;

  subjects: Subject[];
  addSubject: (sub: Subject) => void;
  updateSubject: (sub: Subject) => void;
  toggleSubjectStatus: (id: string) => void;
  bulkSetSubjectStatus: (ids: string[], status: 'aktif' | 'nonaktif') => void;
  deleteSubject: (id: string) => void;

  teachers: Teacher[];
  addTeacher: (t: Teacher) => void;
  updateTeacher: (t: Teacher) => void;
  deleteTeacher: (id: string) => void;
  importTeachersList: (tList: Teacher[]) => void;

  students: Student[];
  addStudent: (s: Student) => void;
  updateStudent: (s: Student) => void;
  toggleStudentStatus: (id: string) => void;
  bulkSetStudentStatus: (ids: string[], status: 'aktif' | 'nonaktif') => void;
  deleteStudent: (id: string) => void;
  deleteStudentsBulk: (ids: string[]) => void;
  importStudentsList: (sList: Student[]) => void;

  rooms: ExamRoom[];
  addRoom: (r: ExamRoom) => void;
  updateRoom: (r: ExamRoom) => void;
  deleteRoom: (id: string) => void;

  // Session Configs (Maksimal 4 Sesi)
  sessionConfigs: ExamSessionConfig[];
  addSessionConfig: (cfg: ExamSessionConfig) => { success: boolean; message: string };
  updateSessionConfig: (cfg: ExamSessionConfig) => void;
  deleteSessionConfig: (id: string) => void;
  toggleSessionStatus: (id: string) => void;
  autoAssignStudentSessions: (mode: 'even' | 'by_class' | 'by_room') => void;
  bulkAssignSessionToStudents: (studentIds: string[], sessionNumber: number) => void;

  // Bank Soal & Questions
  questionBanks: QuestionBank[];
  addQuestionBank: (qb: QuestionBank) => void;
  updateQuestionBank: (qb: QuestionBank) => void;
  deleteQuestionBank: (id: string) => void;

  questions: Question[];
  addQuestion: (q: Question) => void;
  updateQuestion: (q: Question) => void;
  deleteQuestion: (id: string) => void;
  duplicateQuestion: (id: string) => void;
  importQuestionsList: (qList: Question[]) => void;

  // Pustaka Gambar (Media Library)
  mediaLibrary: MediaLibraryItem[];
  addMediaLibraryItems: (items: MediaLibraryItem[]) => void;
  updateMediaLibraryItem: (item: MediaLibraryItem) => void;
  deleteMediaLibraryItem: (id: string) => void;

  // Kisi-Kisi Soal (Auto-generated & Editable)
  kisiKisiList: KisiKisi[];
  generateKisiKisiForBank: (
    bankId: string,
    options?: {
      forceRegenerate?: boolean;
      kurikulum?: KisiKisi['kurikulum'];
      jenisAsesmen?: string;
      alokasiWaktuMenit?: number;
      silent?: boolean;
    }
  ) => KisiKisi | null;
  updateKisiKisi: (kisi: KisiKisi) => void;
  updateKisiKisiItem: (kisiId: string, item: KisiKisiItem) => void;
  deleteKisiKisi: (id: string) => void;

  // Exams
  exams: Exam[];
  addExam: (exam: Exam) => void;
  updateExam: (exam: Exam) => void;
  deleteExam: (id: string) => void;
  toggleExamStatus: (id: string, status: 'draft' | 'aktif' | 'selesai' | 'arsip') => void;
  regenerateExamToken: (id: string) => string;

  // Exam Sessions & Taking
  examSessions: { [id: string]: ExamSession };
  activeExamSessionId: string | null;
  setActiveExamSessionId: (id: string | null) => void;
  deviceLockId: string;
  startExam: (
    examId: string,
    tokenInput: string,
    studentId: string
  ) => Promise<{ success: boolean; message: string; session?: ExamSession; code?: string }>;
  saveStudentAnswer: (sessionId: string, questionId: string, value: any, isFlagged?: boolean) => void;
  toggleFlagAnswer: (sessionId: string, questionId: string) => void;
  heartbeatSession: (
    sessionId: string
  ) => Promise<{ remainingSeconds?: number; autoFinished?: boolean; deviceLockedOut?: boolean; message?: string }>;
  reportExamViolation: (
    sessionId: string,
    type: ExamViolationType,
    message: string,
    autoFinish?: boolean,
    offlineAnswers?: Record<string, StudentAnswer>
  ) => Promise<{ violationCount: number; autoFinished: boolean }>;
  finishExamSession: (sessionId: string, autoSubmit?: boolean) => Promise<void>;
  unlockStudentDevice: (sessionId: string) => Promise<{ success: boolean; message: string }>;
  resetStudentSession: (
    sessionId: string,
    options?: { preserveProgress?: boolean }
  ) => Promise<{ success: boolean; message?: string; session?: ExamSession }>;
  addTimeSession: (sessionId: string, additionalMinutes: number) => void;
  liveViolationAlerts: LiveViolationAlert[];
  unreadViolationCount: number;
  markViolationAlertRead: (alertId: string) => void;
  markAllViolationAlertsRead: () => void;
  dismissViolationAlert: (alertId: string) => void;
  clearAllViolationAlerts: () => void;
  gradeEssayAnswer: (resultId: string, questionId: string, score: number, feedback: string) => void;
  syncOfflineQueue: (sessionId: string) => Promise<{ syncedCount: number }>;
  syncAllOfflineQueues: () => Promise<{ totalSynced: number }>;
  cacheExamOffline: (examId: string) => Promise<boolean>;
  restoreSessionFromIndexedDB: (sessionId: string) => Promise<ExamSession | null>;
  exportEmergencySessionBackup: (sessionId: string) => Promise<{ fileName: string; jsonData: string }>;
  importEmergencySessionBackup: (
    jsonString: string,
    options?: {
      finalizeAndGrade?: boolean;
      fileName?: string;
      fileSizeBytes?: number;
    }
  ) => Promise<{
    success: boolean;
    message: string;
    studentName?: string;
    session?: ExamSession;
    result?: ExamResult;
    checksumStatus?: 'valid' | 'missing' | 'mismatch';
    schemaValid?: boolean;
    createdNew?: boolean;
    auditLog?: EmergencyImportAuditLog;
  }>;

  // Results
  examResults: ExamResult[];
  reconcileAndRefreshResults: () => Promise<{ reconciledCount: number }>;
  deleteResult: (id: string) => void;

  // System & Logs
  activityLogs: ActivityLog[];
  emergencyImportAuditLogs: EmergencyImportAuditLog[];
  refreshEmergencyImportAuditLogs: () => Promise<void>;
  recordFailedEmergencyImportAttempt: (attempt: {
    fileName: string;
    fileSizeBytes?: number;
    sessionId?: string;
    studentName?: string;
    nisn?: string;
    examId?: string;
    answeredCount?: number;
    totalQuestions?: number;
    mode: 'restore_session' | 'finalize_and_grade';
    checksumStatus: 'valid' | 'mismatch' | 'missing';
    schemaValid: boolean;
    message: string;
  }) => Promise<void>;
  logActivity: (action: string, details: string) => void;
  systemHealth: SystemHealthStatus;
  serverTime: Date;

  // Backup & Restore
  backups: BackupItem[];
  createBackup: (type?: 'full' | 'database_only' | 'questions_only') => BackupItem;
  restoreBackup: (backupId: string) => boolean;
  restoreFromJSON: (jsonString: string) => boolean;
  resetToDefaultDatabase: () => void;

  // Toast
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  removeToast: (id: string) => void;
}

const CBTContext = createContext<CBTContextType | undefined>(undefined);

function getOrCreateDeviceLockId(): string {
  if (typeof window === 'undefined') return 'dev-server';
  const key = 'CBT_DEVICE_INSTANCE_ID';
  try {
    let existing = window.localStorage.getItem(key);
    if (!existing) {
      existing =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `dev-${crypto.randomUUID()}`
          : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return `dev-${Date.now()}`;
  }
}

export const CBTProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Bearer token held strictly in JS memory (never localStorage/sessionStorage)
  const authTokenRef = useRef<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const deviceLockIdRef = useRef<string>(getOrCreateDeviceLockId());

  const [madrasah, setMadrasah] = useState<MadrasahProfile>(defaultMadrasah);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>(defaultAcademicYears);
  const [semesters, setSemesters] = useState<Semester[]>(defaultSemesters);
  const [classes, setClasses] = useState<ClassGroup[]>(defaultClasses);
  const [subjects, setSubjects] = useState<Subject[]>(defaultSubjects);
  const [teachers, setTeachers] = useState<Teacher[]>(defaultTeachers);
  const [students, setStudents] = useState<Student[]>(defaultStudents);
  const [users, setUsers] = useState<User[]>(defaultUsers.map(({ password: _p, ...u }) => u));
  const [rooms, setRooms] = useState<ExamRoom[]>(defaultRooms);
  const [sessionConfigs, setSessionConfigs] = useState<ExamSessionConfig[]>(defaultSessionConfigs);
  const [questionBanks, setQuestionBanks] = useState<QuestionBank[]>(defaultQuestionBanks);
  const [questions, setQuestions] = useState<Question[]>(defaultQuestions);
  const [mediaLibrary, setMediaLibrary] = useState<MediaLibraryItem[]>([]);
  const [kisiKisiList, setKisiKisiList] = useState<KisiKisi[]>(() => {
    const activeAY = defaultAcademicYears.find((a) => a.statusAktif)?.tahunPelajaran || '2025/2026';
    const activeSem = defaultSemesters.find((s) => s.statusAktif)?.semester || 'Genap';
    return defaultQuestionBanks.map((bank) =>
      generateKisiKisiFromBank({
        bank,
        questions: defaultQuestions,
        tahunPelajaran: activeAY,
        semester: activeSem,
        relatedExam: defaultExams.find((e) => e.bankId === bank.id)
      })
    );
  });
  const [exams, setExams] = useState<Exam[]>(defaultExams);
  const [examSessions, setExamSessions] = useState<{ [id: string]: ExamSession }>(defaultExamSessions);
  const [examResults, setExamResults] = useState<ExamResult[]>(defaultExamResults);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(defaultActivityLogs);
  const [emergencyImportAuditLogs, setEmergencyImportAuditLogs] = useState<EmergencyImportAuditLog[]>([]);
  const [backups, setBackups] = useState<BackupItem[]>(defaultBackups);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeExamSessionId, setActiveExamSessionId] = useState<string | null>(null);
  const [serverInfo, setServerInfo] = useState<ServerRuntimeInfo | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [liveViolationAlerts, setLiveViolationAlerts] = useState<LiveViolationAlert[]>([]);

  const dismissedAlertIdsRef = useRef<Set<string>>(
    (() => {
      try {
        const raw = window.localStorage.getItem('CBT_DISMISSED_VIOLATION_IDS');
        return new Set<string>(raw ? JSON.parse(raw) : []);
      } catch {
        return new Set<string>();
      }
    })()
  );
  const readAlertIdsRef = useRef<Set<string>>(
    (() => {
      try {
        const raw = window.localStorage.getItem('CBT_READ_VIOLATION_IDS');
        return new Set<string>(raw ? JSON.parse(raw) : []);
      } catch {
        return new Set<string>();
      }
    })()
  );

  // Refs for synchronous access inside callbacks
  const examsRef = useRef(exams);
  const questionsRef = useRef(questions);
  const examSessionsRef = useRef(examSessions);
  const currentUserRef = useRef(currentUser);
  examsRef.current = exams;
  questionsRef.current = questions;
  examSessionsRef.current = examSessions;
  currentUserRef.current = currentUser;

  const persistAlertStorage = useCallback(() => {
    try {
      window.localStorage.setItem(
        'CBT_DISMISSED_VIOLATION_IDS',
        JSON.stringify(Array.from(dismissedAlertIdsRef.current).slice(-200))
      );
      window.localStorage.setItem(
        'CBT_READ_VIOLATION_IDS',
        JSON.stringify(Array.from(readAlertIdsRef.current).slice(-200))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const markViolationAlertRead = useCallback(
    (alertId: string) => {
      readAlertIdsRef.current.add(alertId);
      persistAlertStorage();
      setLiveViolationAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, read: true } : a))
      );
    },
    [persistAlertStorage]
  );

  const markAllViolationAlertsRead = useCallback(() => {
    setLiveViolationAlerts((prev) => {
      prev.forEach((a) => readAlertIdsRef.current.add(a.id));
      persistAlertStorage();
      return prev.map((a) => ({ ...a, read: true }));
    });
  }, [persistAlertStorage]);

  const dismissViolationAlert = useCallback(
    (alertId: string) => {
      dismissedAlertIdsRef.current.add(alertId);
      persistAlertStorage();
      setLiveViolationAlerts((prev) => prev.filter((a) => a.id !== alertId));
    },
    [persistAlertStorage]
  );

  const clearAllViolationAlerts = useCallback(() => {
    setLiveViolationAlerts((prev) => {
      prev.forEach((a) => dismissedAlertIdsRef.current.add(a.id));
      persistAlertStorage();
      return [];
    });
  }, [persistAlertStorage]);

  // Synchronize violation alerts from server examSessions for Super Admin & Operator CBT
  useEffect(() => {
    if (currentUser?.role !== 'super_admin' && currentUser?.role !== 'admin') {
      setLiveViolationAlerts([]);
      return;
    }

    const sessions = Object.values(examSessions) as ExamSession[];
    const derivedFromSessions: LiveViolationAlert[] = [];

    for (const sess of sessions) {
      const violations = Array.isArray(sess.violations) ? sess.violations : [];
      violations.forEach((v, idx) => {
        const alertId = v.id || `${sess.id}-${v.timestamp}-${idx}`;
        if (dismissedAlertIdsRef.current.has(alertId)) return;
        const isTerminationViolation =
          Boolean(sess.terminatedByViolation) && idx === 0;
        derivedFromSessions.push({
          id: alertId,
          sessionId: sess.id,
          studentName: sess.studentName,
          nisn: sess.nisn,
          namaKelas: sess.namaKelas,
          violationCount: sess.violationCount || violations.length,
          type: v.type,
          message: v.message,
          timestamp: v.timestamp,
          autoFinished:
            isTerminationViolation ||
            v.type === 'tab_switch' ||
            v.type === 'window_blur' ||
            v.type === 'fullscreen_exit' ||
            v.type === 'split_screen',
          read: readAlertIdsRef.current.has(alertId)
        });
      });
    }

    setLiveViolationAlerts((prev) => {
      const map = new Map<string, LiveViolationAlert>();
      // Keep any live WebSocket alert whose session still exists and isn't dismissed
      for (const existing of prev) {
        if (
          !dismissedAlertIdsRef.current.has(existing.id) &&
          examSessions[existing.sessionId]
        ) {
          map.set(existing.id, {
            ...existing,
            read: existing.read || readAlertIdsRef.current.has(existing.id)
          });
        }
      }
      for (const item of derivedFromSessions) {
        const existing = map.get(item.id);
        map.set(item.id, existing ? { ...item, read: existing.read } : item);
      }
      return Array.from(map.values())
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        .slice(0, 60);
    });
  }, [examSessions, currentUser?.role]);

  const unreadViolationCount = liveViolationAlerts.filter((a) => !a.read).length;

  // Toasts
  const [toasts, setToasts] = useState<Toast[]>([]);
  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    const id = Date.now().toString() + Math.random().toString();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Server Time ticker
  const [serverTime, setServerTime] = useState<Date>(new Date());
  useEffect(() => {
    const interval = setInterval(() => {
      setServerTime(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Authenticated fetch helper
  const apiFetch = useCallback(async (url: string, options: RequestInit = {}) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined)
    };
    if (authTokenRef.current) {
      headers['Authorization'] = `Bearer ${authTokenRef.current}`;
    }
    return fetch(url, { ...options, headers });
  }, []);

  // Fetch public server info before login (Madrasah branding, active sessions, LAN URLs)
  const refreshServerInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/public/info');
      if (!res.ok) return;
      const data = await res.json();
      if (data.madrasah) setMadrasah(data.madrasah);
      if (Array.isArray(data.sessionConfigs)) setSessionConfigs(data.sessionConfigs);
      if (data.serverInfo) setServerInfo(data.serverInfo);
    } catch {
      // Offline mode fallback
    }
  }, []);

  useEffect(() => {
    void refreshServerInfo();
  }, [refreshServerInfo]);

  // Hydrate full role-appropriate state from SQLite server
  const bootstrapFromServer = useCallback(async (token: string) => {
    const res = await fetch('/api/bootstrap', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      throw new Error('Gagal memuat data dari server CBT.');
    }
    const data = await res.json();
    if (data.madrasah) setMadrasah(data.madrasah);
    if (Array.isArray(data.academicYears)) setAcademicYears(data.academicYears);
    if (Array.isArray(data.semesters)) setSemesters(data.semesters);
    if (Array.isArray(data.classes)) setClasses(data.classes);
    if (Array.isArray(data.subjects)) {
      setSubjects(
        data.subjects.map((sub: Subject) => ({
          ...sub,
          status: sub.status === 'nonaktif' ? 'nonaktif' : 'aktif'
        }))
      );
    }
    if (Array.isArray(data.rooms)) setRooms(data.rooms);
    if (Array.isArray(data.sessionConfigs)) setSessionConfigs(data.sessionConfigs);
    if (Array.isArray(data.teachers)) setTeachers(data.teachers);
    if (Array.isArray(data.students)) setStudents(data.students);
    if (Array.isArray(data.users)) setUsers(data.users);
    if (Array.isArray(data.questionBanks)) setQuestionBanks(data.questionBanks);
    if (Array.isArray(data.questions)) setQuestions(data.questions);
    if (Array.isArray(data.mediaLibrary)) setMediaLibrary(data.mediaLibrary);
    if (Array.isArray(data.kisiKisiList)) setKisiKisiList(data.kisiKisiList);
    if (Array.isArray(data.exams)) setExams(data.exams);
    if (data.examSessions && typeof data.examSessions === 'object') {
      setExamSessions(data.examSessions);
    }
    if (Array.isArray(data.examResults)) setExamResults(data.examResults);
    if (Array.isArray(data.activityLogs)) setActivityLogs(data.activityLogs);
    if (Array.isArray(data.emergencyImportAuditLogs)) {
      setEmergencyImportAuditLogs(data.emergencyImportAuditLogs);
    }
    if (Array.isArray(data.backups)) setBackups(data.backups);
    if (data.serverInfo) setServerInfo(data.serverInfo);
  }, []);

  // Connect WebSocket for real-time proctor monitoring & student command push
  const connectWebSocket = useCallback(
    (token: string, sessionId?: string) => {
      if (typeof window === 'undefined') return;
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({ token });
      if (sessionId) qs.set('sessionId', sessionId);
      const wsUrl = `${proto}//${window.location.host}/ws?${qs.toString()}`;

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => {
          setWsConnected(false);
          if (wsRef.current === ws) wsRef.current = null;
        };
        ws.onerror = () => setWsConnected(false);

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (!msg || typeof msg.type !== 'string') return;

            if (msg.type === 'session:update' && msg.payload) {
              const sess = msg.payload as ExamSession;
              setExamSessions((prev) => ({ ...prev, [sess.id]: sess }));
            } else if (msg.type === 'result:update' && msg.payload) {
              const resRecord = msg.payload as ExamResult;
              setExamResults((prev) => {
                const idx = prev.findIndex((r) => r.id === resRecord.id);
                if (idx >= 0) {
                  const next = [...prev];
                  next[idx] = resRecord;
                  return next;
                }
                return [resRecord, ...prev];
              });
            } else if (msg.type === 'user:login' && msg.payload?.user) {
              const loggedInUser = msg.payload.user as User;
              const loginLog = msg.payload.log as ActivityLog | undefined;
              setUsers((prev) => {
                const idx = prev.findIndex((u) => u.id === loggedInUser.id);
                if (idx >= 0) {
                  const next = [...prev];
                  next[idx] = { ...next[idx], ...loggedInUser };
                  return next;
                }
                return [...prev, loggedInUser];
              });
              if (loginLog) {
                setActivityLogs((prev) => {
                  const filtered = prev.filter((item) => item.id !== loginLog.id);
                  return [loginLog, ...filtered].slice(0, 200);
                });
              }
            } else if (msg.type === 'student:self_status' && msg.payload?.studentId) {
              const { studentId: sid, status } = msg.payload as {
                studentId: string;
                status: 'aktif' | 'nonaktif';
              };
              setStudents((prev) =>
                prev.map((st) => (st.id === sid ? { ...st, status } : st))
              );
              setCurrentUser((prev) =>
                prev && (prev.studentId === sid || prev.role === 'siswa')
                  ? { ...prev, status }
                  : prev
              );
              if (status === 'nonaktif') {
                showToast(
                  'Status peserta Anda diubah menjadi NONAKTIF oleh operator. Anda tidak dapat memulai ujian sampai status diaktifkan kembali.',
                  'warning'
                );
              } else {
                showToast(
                  'Status peserta Anda telah DIAKTIFKAN. Anda sekarang memenuhi syarat mengikuti ujian.',
                  'success'
                );
              }
            } else if (msg.type === 'audit:emergency_import' && msg.payload) {
              const auditEntry = msg.payload as EmergencyImportAuditLog;
              if (currentUserRef.current?.role === 'super_admin') {
                setEmergencyImportAuditLogs((prev) => {
                  const filtered = prev.filter((item) => item.id !== auditEntry.id);
                  return [auditEntry, ...filtered].slice(0, 300);
                });
              }
            } else if (msg.type === 'session:reset_keep_progress' && msg.payload?.sessionId) {
              const sid = msg.payload.sessionId as string;
              const restored = msg.payload.session as ExamSession | undefined;
              if (restored) {
                examSessionsRef.current = { ...examSessionsRef.current, [sid]: restored };
                setExamSessions((prev) => ({ ...prev, [sid]: restored }));
              }
              setExamResults((prev) => prev.filter((r) => r.id !== `res-${sid}`));
              setLiveViolationAlerts((prev) => prev.filter((a) => a.sessionId !== sid));
              if (currentUserRef.current?.role === 'siswa' && restored) {
                void offlineSyncManager.reopenSessionOfflineSnapshot(restored);
                showToast(
                  'Sesi ujian Anda telah di-reset oleh Super Admin / Operator CBT tanpa menghapus progres. Silakan lanjutkan ujian.',
                  'info'
                );
              }
            } else if (msg.type === 'session:reset' && msg.payload?.sessionId) {
              const sid = msg.payload.sessionId as string;
              setExamSessions((prev) => {
                const copy = { ...prev };
                delete copy[sid];
                return copy;
              });
              setExamResults((prev) => prev.filter((r) => r.id !== `res-${sid}`));
              setLiveViolationAlerts((prev) => prev.filter((a) => a.sessionId !== sid));
              if (currentUserRef.current?.role === 'siswa') {
                void offlineSyncManager.deleteSessionOfflineData(sid);
                showToast('Sesi ujian Anda telah di-reset oleh Super Admin / Operator CBT. Anda dapat mengikuti ujian kembali.', 'info');
              }
            } else if (msg.type === 'violation:reported' && msg.payload) {
              const {
                sessionId: sid,
                studentName,
                nisn,
                namaKelas,
                violationCount,
                violation,
                autoFinished
              } = msg.payload;
              if (currentUserRef.current && currentUserRef.current.role !== 'siswa') {
                if (
                  currentUserRef.current.role === 'super_admin' ||
                  currentUserRef.current.role === 'admin'
                ) {
                  const alertId =
                    violation?.id || `${sid}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
                  if (!dismissedAlertIdsRef.current.has(alertId)) {
                    const newAlert: LiveViolationAlert = {
                      id: alertId,
                      sessionId: sid,
                      studentName: studentName || 'Peserta Ujian',
                      nisn: nisn || '-',
                      namaKelas: namaKelas || '-',
                      violationCount: Number(violationCount) || 1,
                      type: violation?.type || 'tab_switch',
                      message: violation?.message || 'Pelanggaran fokus ujian terdeteksi.',
                      timestamp:
                        violation?.timestamp ||
                        new Date().toISOString().replace('T', ' ').substring(0, 19),
                      autoFinished: Boolean(autoFinished),
                      read: false
                    };
                    setLiveViolationAlerts((prev) => {
                      const filtered = prev.filter((a) => a.id !== alertId);
                      return [newAlert, ...filtered].slice(0, 60);
                    });
                  }
                }
                showToast(
                  autoFinished
                    ? `UJIAN DIHENTIKAN OTOMATIS: ${studentName} (${violation?.message || 'Keluar browser / belah layar'})`
                    : `Pelanggaran #${violationCount}: ${studentName} (${violation?.message || 'Keluar fokus ujian'})`,
                  'warning'
                );
              }
            } else if (msg.type === 'session:time_added' && msg.payload?.sessionId) {
              const { sessionId: sid, remainingSeconds, additionalMinutes } = msg.payload;
              setExamSessions((prev) => {
                const cur = prev[sid];
                if (!cur) return prev;
                return { ...prev, [sid]: { ...cur, remainingSeconds } };
              });
              showToast(`Proktor menambahkan waktu +${additionalMinutes} menit untuk Anda.`, 'info');
            } else if (msg.type === 'session:force_finish' && msg.payload?.sessionId) {
              const sid = msg.payload.sessionId as string;
              const terminatedByViolation = Boolean(msg.payload.terminatedByViolation);
              const terminationReason = msg.payload.terminationReason as string | undefined;
              setExamSessions((prev) => {
                const cur = prev[sid];
                if (!cur) return prev;
                return {
                  ...cur,
                  status: 'selesai',
                  remainingSeconds: 0,
                  ...(terminatedByViolation ? { terminatedByViolation: true, terminationReason } : {})
                };
              });
              showToast(
                terminatedByViolation
                  ? 'Ujian dihentikan otomatis karena keluar dari browser / belah layar.'
                  : 'Ujian Anda telah diakhiri oleh Proktor & jawaban dikumpulkan ke server.',
                'warning'
              );
            } else if (msg.type === 'session:device_taken_over') {
              showToast(
                'Proktor membuka kunci Pindah Perangkat untuk sesi ini. Pastikan hanya perangkat terbaru yang aktif.',
                'warning'
              );
            }
          } catch {
            // ignore
          }
        };
      } catch {
        setWsConnected(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  // Persist a state collection to SQLite backend
  const persistCollection = useCallback(
    async (collection: string, data: unknown) => {
      if (!authTokenRef.current) return;
      try {
        const res = await apiFetch(`/api/state/${collection}`, {
          method: 'PUT',
          body: JSON.stringify({ data })
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          const errMsg =
            (errJson && typeof errJson.message === 'string' && errJson.message) ||
            `Gagal menyimpan ${collection} ke server (HTTP ${res.status}).`;
          console.error(`Persist failed for ${collection}:`, errMsg);
          showToast(errMsg, 'error');
          return;
        }
        if (collection === 'questions') {
          const okJson = await res.json().catch(() => null);
          if (okJson && Number(okJson.recalculatedCount) > 0) {
            if (Array.isArray(okJson.examResults)) {
              setExamResults(okJson.examResults);
            }
            if (okJson.examSessions && typeof okJson.examSessions === 'object') {
              setExamSessions(okJson.examSessions);
            }
            showToast(
              `Nilai ${okJson.recalculatedCount} peserta pada Penilaian otomatis dihitung ulang mengikuti perubahan bank soal.`,
              'info'
            );
          }
        }
      } catch (err) {
        console.warn(`Persist failed for ${collection}:`, err);
      }
    },
    [apiFetch, showToast]
  );

  // Cache active exams into IndexedDB (using student-safe sanitized questions when role is siswa)
  useEffect(() => {
    if (!currentUser) return;
    offlineSyncManager.init().then((ready) => {
      if (!ready) return;
      const activeList = exams.filter((e) => e.status === 'aktif');
      activeList.forEach((exam) => {
        const bankQuestions = questions.filter((q) => q.bankId === exam.bankId);
        if (bankQuestions.length > 0) {
          offlineSyncManager.cacheExamAndQuestions(exam, bankQuestions);
        }
      });
    });
  }, [exams, questions, currentUser]);

  // Log Activity Helper
  const logActivity = useCallback(
    (action: string, details: string) => {
      const newLog: ActivityLog = {
        id: 'log-' + Date.now(),
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
        userId: currentUserRef.current?.id || 'sys',
        userName: currentUserRef.current?.name || 'System',
        role: currentUserRef.current?.role || 'admin',
        action,
        details,
        ipAddress: madrasah.serverIp
      };
      setActivityLogs((prev) => [newLog, ...prev.slice(0, 199)]);
      if (authTokenRef.current) {
        void apiFetch('/api/logs', {
          method: 'POST',
          body: JSON.stringify({ action, details })
        });
      }
    },
    [apiFetch, madrasah.serverIp]
  );

  // Auth Operations
  const login = async (identifier: string, pass: string, asRole?: UserRole) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password: pass, role: asRole })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.token || !data.user) {
        return {
          success: false,
          message: data.message || 'Login gagal. Periksa kembali kredensial Anda.'
        };
      }

      authTokenRef.current = data.token;
      await bootstrapFromServer(data.token);
      setCurrentUser(data.user);
      connectWebSocket(data.token);
      showToast(`Selamat datang, ${data.user.name}!`, 'success');
      return { success: true, message: 'Login berhasil!' };
    } catch {
      return {
        success: false,
        message: 'Tidak dapat terhubung ke komputer server CBT. Pastikan Wi-Fi terhubung ke jaringan LAN server.'
      };
    }
  };

  const loginWithUser = async (user: User) => {
    return login(user.username, user.password || '123456', user.role);
  };

  const logout = () => {
    if (authTokenRef.current) {
      void apiFetch('/api/auth/logout', { method: 'POST' });
    }
    authTokenRef.current = null;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setWsConnected(false);
    setCurrentUser(null);
    setLiveViolationAlerts([]);
    setEmergencyImportAuditLogs([]);
    setActiveExamSessionId(null);
    try {
      localStorage.removeItem('CBT_MADRASAH_CURRENT_VIEW');
      localStorage.removeItem('CBT_MADRASAH_RUNNING_EXAM_ID');
      localStorage.removeItem('CBT_MADRASAH_RUNNING_EXAM_TOKEN');
    } catch {
      // ignore
    }
    showToast('Anda telah keluar dari akun CBT.', 'info');
  };

  const switchDemoRole = (role: UserRole) => {
    const target = users.find((u) => u.role === role) || users[0];
    if (target) {
      setCurrentUser(target);
      showToast(`Beralih tampilan ke peran: ${role.toUpperCase()}`, 'info');
    }
  };

  // Madrasah Profile
  const updateMadrasah = (data: Partial<MadrasahProfile>) => {
    setMadrasah((prev) => {
      const next = { ...prev, ...data };
      void persistCollection('madrasah', next);
      return next;
    });
    logActivity('UPDATE_MADRASAH_PROFILE', 'Memperbarui profil madrasah');
    showToast('Profil identitas madrasah berhasil disimpan ke SQLite!', 'success');
  };

  // Academic Years
  const addAcademicYear = (ay: AcademicYear) => {
    setAcademicYears((prev) => {
      const next = [...prev, ay];
      void persistCollection('academicYears', next);
      return next;
    });
    logActivity('ADD_ACADEMIC_YEAR', `Menambah tahun pelajaran: ${ay.tahunPelajaran}`);
    showToast('Tahun pelajaran baru berhasil ditambahkan!', 'success');
  };

  const toggleAcademicYear = (id: string) => {
    setAcademicYears((prev) => {
      const next = prev.map((a) => ({ ...a, statusAktif: a.id === id ? !a.statusAktif : false }));
      void persistCollection('academicYears', next);
      return next;
    });
    showToast('Status tahun pelajaran berhasil diubah.', 'info');
  };

  // Semesters
  const toggleSemester = (id: string) => {
    setSemesters((prev) => {
      const next = prev.map((s) => ({ ...s, statusAktif: s.id === id }));
      void persistCollection('semesters', next);
      return next;
    });
    showToast('Status semester aktif berhasil diperbarui.', 'info');
  };

  // Classes
  const addClass = (cls: ClassGroup) => {
    setClasses((prev) => {
      const next = [...prev, cls];
      void persistCollection('classes', next);
      return next;
    });
    logActivity('ADD_CLASS', `Menambah rombel kelas: ${cls.namaKelas}`);
    showToast(`Kelas ${cls.namaKelas} berhasil ditambahkan!`, 'success');
  };
  const updateClass = (cls: ClassGroup) => {
    setClasses((prev) => {
      const next = prev.map((c) => (c.id === cls.id ? cls : c));
      void persistCollection('classes', next);
      return next;
    });
    showToast(`Data kelas ${cls.namaKelas} berhasil diperbarui!`, 'success');
  };
  const deleteClass = (id: string) => {
    setClasses((prev) => {
      const next = prev.filter((c) => c.id !== id);
      void persistCollection('classes', next);
      return next;
    });
    showToast('Data kelas berhasil dihapus.', 'info');
  };

  // Subjects
  const addSubject = (sub: Subject) => {
    const normalized: Subject = {
      ...sub,
      status: sub.status === 'nonaktif' ? 'nonaktif' : 'aktif'
    };
    setSubjects((prev) => {
      const next = [...prev, normalized];
      void persistCollection('subjects', next);
      return next;
    });
    logActivity('ADD_SUBJECT', `Menambah mata pelajaran: ${normalized.namaMataPelajaran}`);
    showToast(`Mata pelajaran ${normalized.namaMataPelajaran} berhasil ditambahkan!`, 'success');
  };
  const updateSubject = (sub: Subject) => {
    const normalized: Subject = {
      ...sub,
      status: sub.status === 'nonaktif' ? 'nonaktif' : 'aktif'
    };
    setSubjects((prev) => {
      const next = prev.map((s) => (s.id === normalized.id ? normalized : s));
      void persistCollection('subjects', next);
      return next;
    });
    showToast(`Mata pelajaran ${normalized.namaMataPelajaran} berhasil diperbarui!`, 'success');
  };
  const toggleSubjectStatus = (id: string) => {
    let targetName = '';
    let nextStatus: 'aktif' | 'nonaktif' = 'aktif';
    setSubjects((prev) => {
      const next = prev.map((s) => {
        if (s.id === id) {
          targetName = s.namaMataPelajaran;
          nextStatus = s.status === 'nonaktif' ? 'aktif' : 'nonaktif';
          return { ...s, status: nextStatus };
        }
        return s;
      });
      void persistCollection('subjects', next);
      return next;
    });
    if (targetName) {
      logActivity(
        'TOGGLE_SUBJECT_STATUS',
        `Mengubah status mata pelajaran ${targetName} menjadi ${nextStatus === 'aktif' ? 'Aktif' : 'Nonaktif'}`
      );
      showToast(
        `Mata pelajaran ${targetName} diubah menjadi ${nextStatus === 'aktif' ? 'AKTIF' : 'NONAKTIF'}.`,
        nextStatus === 'aktif' ? 'success' : 'warning'
      );
    }
  };
  const bulkSetSubjectStatus = (ids: string[], status: 'aktif' | 'nonaktif') => {
    if (!ids || ids.length === 0) return;
    const idSet = new Set(ids);
    setSubjects((prev) => {
      const next = prev.map((s) => (idSet.has(s.id) ? { ...s, status } : s));
      void persistCollection('subjects', next);
      return next;
    });
    logActivity(
      'BULK_SUBJECT_STATUS',
      `Mengubah status ${ids.length} mata pelajaran menjadi ${status === 'aktif' ? 'Aktif' : 'Nonaktif'}`
    );
    showToast(
      `${ids.length} mata pelajaran terpilih berhasil diubah menjadi ${status === 'aktif' ? 'AKTIF' : 'NONAKTIF'}.`,
      status === 'aktif' ? 'success' : 'warning'
    );
  };
  const deleteSubject = (id: string) => {
    setSubjects((prev) => {
      const next = prev.filter((s) => s.id !== id);
      void persistCollection('subjects', next);
      return next;
    });
    showToast('Mata pelajaran berhasil dihapus.', 'info');
  };

  // Teachers
  const addTeacher = (t: Teacher) => {
    setTeachers((prev) => {
      const next = [...prev, t];
      void persistCollection('teachers', next);
      return next;
    });
    const newUser: User = {
      id: t.userId || 'usr-' + t.id,
      username: t.username,
      name: t.nama,
      email: t.email,
      role: 'guru',
      phone: t.nomorHp,
      teacherId: t.id,
      status: t.status
    };
    setUsers((prev) => [...prev, newUser]);
    logActivity('ADD_TEACHER', `Menambah guru baru: ${t.nama}`);
    showToast(`Data guru ${t.nama} berhasil ditambahkan!`, 'success');
  };
  const updateTeacher = (t: Teacher) => {
    setTeachers((prev) => {
      const next = prev.map((item) => (item.id === t.id ? t : item));
      void persistCollection('teachers', next);
      return next;
    });
    setUsers((prev) =>
      prev.map((u) =>
        u.teacherId === t.id
          ? { ...u, name: t.nama, email: t.email, username: t.username, status: t.status }
          : u
      )
    );
    showToast(`Data guru ${t.nama} berhasil diperbarui!`, 'success');
  };
  const deleteTeacher = (id: string) => {
    setTeachers((prev) => {
      const next = prev.filter((item) => item.id !== id);
      void persistCollection('teachers', next);
      return next;
    });
    setUsers((prev) => prev.filter((u) => u.teacherId !== id));
    showToast('Data guru berhasil dihapus.', 'info');
  };
  const importTeachersList = (tList: Teacher[]) => {
    setTeachers((prev) => {
      const next = [...prev, ...tList];
      void persistCollection('teachers', next);
      return next;
    });
    const newUsers: User[] = tList.map((t) => ({
      id: t.userId || 'usr-' + t.id,
      username: t.username,
      name: t.nama,
      email: t.email,
      role: 'guru',
      teacherId: t.id,
      status: t.status
    }));
    setUsers((prev) => [...prev, ...newUsers]);
    logActivity('IMPORT_TEACHERS', `Mengimpor ${tList.length} data guru dari Excel`);
    showToast(`Berhasil mengimpor ${tList.length} data guru!`, 'success');
  };

  // Students
  const addStudent = (s: Student) => {
    setStudents((prev) => {
      const next = [...prev, s];
      void persistCollection('students', next);
      return next;
    });
    const newUser: User = {
      id: s.userId || 'usr-' + s.id,
      username: s.username,
      name: s.nama,
      role: 'siswa',
      studentId: s.id,
      status: s.status
    };
    setUsers((prev) => [...prev, newUser]);
    logActivity('ADD_STUDENT', `Menambah siswa baru: ${s.nama} (${s.namaKelas})`);
    showToast(`Data siswa ${s.nama} berhasil ditambahkan!`, 'success');
  };
  const updateStudent = (s: Student) => {
    setStudents((prev) => {
      const next = prev.map((item) => (item.id === s.id ? s : item));
      void persistCollection('students', next);
      return next;
    });
    setUsers((prev) =>
      prev.map((u) =>
        u.studentId === s.id ? { ...u, name: s.nama, username: s.username, status: s.status } : u
      )
    );
    showToast(`Data siswa ${s.nama} berhasil diperbarui!`, 'success');
  };
  const toggleStudentStatus = (id: string) => {
    let targetName = '';
    let nextStatus: 'aktif' | 'nonaktif' = 'aktif';
    setStudents((prev) => {
      const next = prev.map((item) => {
        if (item.id === id) {
          targetName = item.nama;
          nextStatus = item.status === 'aktif' ? 'nonaktif' : 'aktif';
          return { ...item, status: nextStatus };
        }
        return item;
      });
      void persistCollection('students', next);
      return next;
    });
    setUsers((prev) =>
      prev.map((u) => (u.studentId === id ? { ...u, status: nextStatus } : u))
    );
    if (targetName) {
      logActivity(
        'TOGGLE_STUDENT_STATUS',
        `Mengubah status siswa ${targetName} menjadi ${nextStatus === 'aktif' ? 'Aktif' : 'Nonaktif'}`
      );
      showToast(
        `Status ${targetName} diubah menjadi ${nextStatus === 'aktif' ? 'AKTIF (Bisa Ujian)' : 'NONAKTIF (Diblokir Ujian)'}.`,
        nextStatus === 'aktif' ? 'success' : 'warning'
      );
    }
  };
  const bulkSetStudentStatus = (ids: string[], status: 'aktif' | 'nonaktif') => {
    if (!ids || ids.length === 0) return;
    const idSet = new Set(ids);
    setStudents((prev) => {
      const next = prev.map((item) => (idSet.has(item.id) ? { ...item, status } : item));
      void persistCollection('students', next);
      return next;
    });
    setUsers((prev) =>
      prev.map((u) => (u.studentId && idSet.has(u.studentId) ? { ...u, status } : u))
    );
    logActivity(
      'BULK_STUDENT_STATUS',
      `Mengubah status ${ids.length} siswa terpilih menjadi ${status === 'aktif' ? 'Aktif' : 'Nonaktif'}`
    );
    showToast(
      `${ids.length} siswa terpilih berhasil diubah menjadi ${status === 'aktif' ? 'AKTIF' : 'NONAKTIF'}.`,
      status === 'aktif' ? 'success' : 'warning'
    );
  };
  const deleteStudent = (id: string) => {
    setStudents((prev) => {
      const target = prev.find((item) => item.id === id);
      const next = prev.filter((item) => item.id !== id);
      void persistCollection('students', next);
      if (target) {
        logActivity('DELETE_STUDENT', `Menghapus siswa: ${target.nama} (${target.namaKelas})`);
      }
      return next;
    });
    setUsers((prev) => prev.filter((u) => u.studentId !== id));
    showToast('Data siswa berhasil dihapus.', 'info');
  };
  const deleteStudentsBulk = (ids: string[]) => {
    if (!ids || ids.length === 0) return;
    const idSet = new Set(ids);
    setStudents((prev) => {
      const next = prev.filter((item) => !idSet.has(item.id));
      void persistCollection('students', next);
      return next;
    });
    setUsers((prev) => prev.filter((u) => !u.studentId || !idSet.has(u.studentId)));
    logActivity('DELETE_STUDENTS_BULK', `Menghapus ${ids.length} data siswa terpilih`);
    showToast(`${ids.length} data siswa berhasil dihapus.`, 'info');
  };
  const importStudentsList = (sList: Student[]) => {
    setStudents((prev) => {
      const next = [...prev, ...sList];
      void persistCollection('students', next);
      return next;
    });
    const newUsers: User[] = sList.map((s) => ({
      id: s.userId || 'usr-' + s.id,
      username: s.username,
      name: s.nama,
      role: 'siswa',
      studentId: s.id,
      status: s.status
    }));
    setUsers((prev) => [...prev, ...newUsers]);
    logActivity('IMPORT_STUDENTS', `Mengimpor ${sList.length} data siswa dari Excel`);
    showToast(`Berhasil mengimpor ${sList.length} data siswa!`, 'success');
  };

  // Rooms
  const addRoom = (r: ExamRoom) => {
    setRooms((prev) => {
      const next = [...prev, r];
      void persistCollection('rooms', next);
      return next;
    });
    showToast(`Ruang ujian ${r.namaRuang} berhasil ditambahkan!`, 'success');
  };
  const updateRoom = (r: ExamRoom) => {
    setRooms((prev) => {
      const next = prev.map((item) => (item.id === r.id ? r : item));
      void persistCollection('rooms', next);
      return next;
    });
    showToast(`Ruang ujian ${r.namaRuang} berhasil diperbarui!`, 'success');
  };
  const deleteRoom = (id: string) => {
    setRooms((prev) => {
      const next = prev.filter((item) => item.id !== id);
      void persistCollection('rooms', next);
      return next;
    });
    showToast('Ruang ujian berhasil dihapus.', 'info');
  };

  // Session Configs
  const addSessionConfig = (cfg: ExamSessionConfig): { success: boolean; message: string } => {
    if (sessionConfigs.length >= 4) {
      showToast('Batas maksimal telah tercapai (Maksimal 4 Sesi Ujian)!', 'warning');
      return {
        success: false,
        message: 'Maksimal 4 sesi ujian telah tercapai. Hapus atau edit sesi yang sudah ada.'
      };
    }
    if (sessionConfigs.some((s) => s.nomorSesi === cfg.nomorSesi)) {
      showToast(`Sesi ${cfg.nomorSesi} sudah ada dalam konfigurasi!`, 'error');
      return {
        success: false,
        message: `Nomor Sesi ${cfg.nomorSesi} sudah terdaftar.`
      };
    }

    setSessionConfigs((prev) => {
      const updated = [...prev, cfg].sort((a, b) => a.nomorSesi - b.nomorSesi);
      void persistCollection('sessionConfigs', updated);
      return updated;
    });
    logActivity('ADD_SESSION_CONFIG', `Menambah pengaturan sesi ujian: ${cfg.namaSesi} (${cfg.jamMulai} - ${cfg.jamSelesai})`);
    showToast(`Pengaturan ${cfg.namaSesi} berhasil ditambahkan!`, 'success');
    return { success: true, message: 'Sesi ujian berhasil ditambahkan.' };
  };

  const updateSessionConfig = (cfg: ExamSessionConfig) => {
    setSessionConfigs((prev) => {
      const updated = prev.map((s) => (s.id === cfg.id ? cfg : s)).sort((a, b) => a.nomorSesi - b.nomorSesi);
      void persistCollection('sessionConfigs', updated);
      return updated;
    });
    logActivity('UPDATE_SESSION_CONFIG', `Memperbarui pengaturan sesi: ${cfg.namaSesi}`);
    showToast(`Pengaturan ${cfg.namaSesi} berhasil diperbarui!`, 'success');
  };

  const deleteSessionConfig = (id: string) => {
    if (sessionConfigs.length <= 1) {
      showToast('Minimal harus ada 1 sesi ujian aktif di madrasah!', 'warning');
      return;
    }
    const target = sessionConfigs.find((s) => s.id === id);
    setSessionConfigs((prev) => {
      const next = prev.filter((s) => s.id !== id);
      void persistCollection('sessionConfigs', next);
      return next;
    });
    if (target) {
      logActivity('DELETE_SESSION_CONFIG', `Menghapus konfigurasi sesi: ${target.namaSesi}`);
    }
    showToast('Sesi ujian berhasil dihapus.', 'info');
  };

  const toggleSessionStatus = (id: string) => {
    setSessionConfigs((prev) => {
      const next = prev.map((s) => {
        if (s.id === id) {
          const nextStatus = !s.statusAktif;
          logActivity('TOGGLE_SESSION', `Mengubah status ${s.namaSesi} menjadi ${nextStatus ? 'Aktif' : 'Nonaktif'}`);
          return { ...s, statusAktif: nextStatus };
        }
        return s;
      });
      void persistCollection('sessionConfigs', next);
      return next;
    });
  };

  const autoAssignStudentSessions = (mode: 'even' | 'by_class' | 'by_room' = 'even') => {
    const activeSessions = sessionConfigs.filter((s) => s.statusAktif).sort((a, b) => a.nomorSesi - b.nomorSesi);
    if (activeSessions.length === 0) {
      showToast('Tidak ada sesi ujian yang berstatus aktif!', 'error');
      return;
    }

    setStudents((prev) => {
      let next: Student[];
      if (mode === 'by_class') {
        const uniqueClasses: string[] = Array.from(new Set(prev.map((s) => s.classId)));
        const classToSessionMap = new Map<string, number>();
        uniqueClasses.forEach((clsId: string, idx: number) => {
          const sess = activeSessions[idx % activeSessions.length];
          classToSessionMap.set(clsId, sess.nomorSesi);
        });
        next = prev.map((s) => ({
          ...s,
          sesi: classToSessionMap.get(s.classId) || activeSessions[0].nomorSesi
        }));
      } else {
        next = prev.map((s, idx) => {
          const sess = activeSessions[idx % activeSessions.length];
          return { ...s, sesi: sess.nomorSesi };
        });
      }
      void persistCollection('students', next);
      return next;
    });

    logActivity('AUTO_ASSIGN_SESSIONS', `Mendistribusikan sesi siswa secara otomatis (${activeSessions.length} sesi aktif)`);
    showToast(`Berhasil membagikan ${students.length} siswa ke dalam ${activeSessions.length} sesi aktif!`, 'success');
  };

  const bulkAssignSessionToStudents = (studentIds: string[], sessionNumber: number) => {
    if (!studentIds || studentIds.length === 0) {
      showToast('Pilih setidaknya satu siswa untuk mengatur sesi!', 'warning');
      return;
    }
    setStudents((prev) => {
      const next = prev.map((s) => (studentIds.includes(s.id) ? { ...s, sesi: sessionNumber } : s));
      void persistCollection('students', next);
      return next;
    });
    logActivity('BULK_ASSIGN_SESSION', `Mengatur Sesi ${sessionNumber} untuk ${studentIds.length} siswa`);
    showToast(`Berhasil menerapkan Sesi ${sessionNumber} ke ${studentIds.length} siswa!`, 'success');
  };

  const syncKisiKisiWithBankAndQuestions = useCallback(
    (bankId: string, nextQuestions: Question[], bankOverride?: QuestionBank) => {
      const targetBank = bankOverride || questionBanks.find((b) => b.id === bankId);
      if (!targetBank) return;
      const activeAY = academicYears.find((a) => a.statusAktif)?.tahunPelajaran || '2025/2026';
      const activeSem = semesters.find((s) => s.statusAktif)?.semester || 'Genap';
      const relatedExam = exams.find((e) => e.bankId === bankId);

      setKisiKisiList((prev) => {
        const existing = prev.find((k) => k.bankId === bankId);
        const generated = generateKisiKisiFromBank({
          bank: targetBank,
          questions: nextQuestions,
          tahunPelajaran: activeAY,
          semester: activeSem,
          relatedExam,
          existingKisi: existing,
          forceRegenerate: false
        });
        const next = existing
          ? prev.map((k) => (k.bankId === bankId ? generated : k))
          : [generated, ...prev];
        void persistCollection('kisiKisiList', next);
        return next;
      });
    },
    [questionBanks, academicYears, semesters, exams, persistCollection]
  );

  // Question Banks & Questions
  const addQuestionBank = (qb: QuestionBank) => {
    setQuestionBanks((prev) => {
      const next = [...prev, qb];
      void persistCollection('questionBanks', next);
      return next;
    });
    logActivity('ADD_QUESTION_BANK', `Menambah bank soal: ${qb.namaBank}`);
    showToast(`Bank soal ${qb.namaBank} berhasil dibuat!`, 'success');
  };
  const updateQuestionBank = (qb: QuestionBank) => {
    setQuestionBanks((prev) => {
      const next = prev.map((b) => (b.id === qb.id ? qb : b));
      void persistCollection('questionBanks', next);
      return next;
    });
    syncKisiKisiWithBankAndQuestions(qb.id, questionsRef.current, qb);
    showToast(`Bank soal ${qb.namaBank} berhasil diperbarui!`, 'success');
  };
  const deleteQuestionBank = (id: string) => {
    setQuestionBanks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      void persistCollection('questionBanks', next);
      return next;
    });
    setQuestions((prev) => {
      const next = prev.filter((q) => q.bankId !== id);
      void persistCollection('questions', next);
      return next;
    });
    setKisiKisiList((prev) => {
      const next = prev.filter((k) => k.bankId !== id);
      void persistCollection('kisiKisiList', next);
      return next;
    });
    showToast('Bank soal beserta seluruh soal dan kisi-kisinya berhasil dihapus.', 'info');
  };

  const addQuestion = (q: Question) => {
    const nextQuestions = [...questionsRef.current, q];
    questionsRef.current = nextQuestions;
    setQuestions(nextQuestions);
    void persistCollection('questions', nextQuestions);
    const bankQs = nextQuestions.filter((item) => item.bankId === q.bankId);
    const totalBobot = Math.round(bankQs.reduce((acc, item) => acc + (Number(item.bobot) || 0), 0) * 100) / 100;
    setQuestionBanks((prev) => {
      const next = prev.map((b) =>
        b.id === q.bankId ? { ...b, totalSoal: bankQs.length, totalBobot } : b
      );
      void persistCollection('questionBanks', next);
      return next;
    });
    syncKisiKisiWithBankAndQuestions(q.bankId, nextQuestions);
    showToast('Soal berhasil ditambahkan & kisi-kisi soal otomatis diperbarui!', 'success');
  };
  const updateQuestion = (q: Question) => {
    const nextQuestions = questionsRef.current.map((item) => (item.id === q.id ? q : item));
    questionsRef.current = nextQuestions;
    setQuestions(nextQuestions);
    void persistCollection('questions', nextQuestions);
    const bankQs = nextQuestions.filter((item) => item.bankId === q.bankId);
    const totalBobot = Math.round(bankQs.reduce((acc, item) => acc + (Number(item.bobot) || 0), 0) * 100) / 100;
    setQuestionBanks((prev) => {
      const next = prev.map((b) =>
        b.id === q.bankId ? { ...b, totalSoal: bankQs.length, totalBobot } : b
      );
      void persistCollection('questionBanks', next);
      return next;
    });
    syncKisiKisiWithBankAndQuestions(q.bankId, nextQuestions);
    showToast('Soal berhasil diperbarui & kisi-kisi otomatis disinkronkan!', 'success');
  };
  const deleteQuestion = (id: string) => {
    const target = questionsRef.current.find((q) => q.id === id);
    const nextQuestions = questionsRef.current.filter((item) => item.id !== id);
    questionsRef.current = nextQuestions;
    if (target) {
      const bankQs = nextQuestions.filter((item) => item.bankId === target.bankId);
      const totalBobot = Math.round(bankQs.reduce((acc, item) => acc + (Number(item.bobot) || 0), 0) * 100) / 100;
      setQuestionBanks((prev) => {
        const next = prev.map((b) =>
          b.id === target.bankId
            ? { ...b, totalSoal: bankQs.length, totalBobot }
            : b
        );
        void persistCollection('questionBanks', next);
        return next;
      });
    }
    setQuestions(nextQuestions);
    void persistCollection('questions', nextQuestions);
    if (target) {
      syncKisiKisiWithBankAndQuestions(target.bankId, nextQuestions);
    }
    showToast('Soal berhasil dihapus dari bank soal.', 'info');
  };
  const duplicateQuestion = (id: string) => {
    const target = questionsRef.current.find((q) => q.id === id);
    if (!target) return;
    const duplicated: Question = {
      ...target,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nomorUrut: target.nomorUrut + 1,
      pertanyaan: target.pertanyaan + ' (Salinan)',
      options: target.options ? target.options.map((o) => ({ ...o })) : undefined,
      trueFalseStatements: target.trueFalseStatements
        ? target.trueFalseStatements.map((s) => ({ ...s }))
        : undefined,
      matchingPairs: target.matchingPairs
        ? target.matchingPairs.map((p) => ({ ...p }))
        : undefined,
      kunciJawabanSingkat: target.kunciJawabanSingkat
        ? [...target.kunciJawabanSingkat]
        : undefined
    };
    addQuestion(duplicated);
    showToast('Soal berhasil diduplikasi & kisi-kisi diperbarui!', 'success');
  };
  const importQuestionsList = (qList: Question[]) => {
    if (qList.length === 0) return;
    const bankId = qList[0].bankId;
    const nextQuestions = [...questionsRef.current, ...qList];
    questionsRef.current = nextQuestions;
    setQuestions(nextQuestions);
    void persistCollection('questions', nextQuestions);
    const bankQs = nextQuestions.filter((item) => item.bankId === bankId);
    const totalBobot = Math.round(bankQs.reduce((acc, item) => acc + (Number(item.bobot) || 0), 0) * 100) / 100;
    setQuestionBanks((prev) => {
      const next = prev.map((b) =>
        b.id === bankId
          ? { ...b, totalSoal: bankQs.length, totalBobot }
          : b
      );
      void persistCollection('questionBanks', next);
      return next;
    });
    syncKisiKisiWithBankAndQuestions(bankId, nextQuestions);
    logActivity('IMPORT_QUESTIONS', `Mengimpor ${qList.length} butir soal ke bank soal dan menyinkronkan kisi-kisi`);
    showToast(`Berhasil mengimpor ${qList.length} soal & meng-generate kisi-kisi otomatis!`, 'success');
  };

  // Pustaka Gambar (Media Library)
  const addMediaLibraryItems = (items: MediaLibraryItem[]) => {
    if (items.length === 0) return;
    setMediaLibrary((prev) => {
      const next = [...items, ...prev];
      void persistCollection('mediaLibrary', next);
      return next;
    });
    logActivity('UPLOAD_MEDIA_LIBRARY', `Mengunggah ${items.length} gambar ke Pustaka Gambar`);
  };

  const updateMediaLibraryItem = (item: MediaLibraryItem) => {
    setMediaLibrary((prev) => {
      const next = prev.map((m) => (m.id === item.id ? item : m));
      void persistCollection('mediaLibrary', next);
      return next;
    });
    showToast(`Gambar "${item.name}" berhasil diperbarui.`, 'success');
  };

  const deleteMediaLibraryItem = (id: string) => {
    setMediaLibrary((prev) => {
      const next = prev.filter((m) => m.id !== id);
      void persistCollection('mediaLibrary', next);
      return next;
    });
    showToast('Gambar berhasil dihapus dari Pustaka Gambar.', 'info');
  };

  // Kisi-Kisi Operations
  const generateKisiKisiForBank = (
    bankId: string,
    options?: {
      forceRegenerate?: boolean;
      kurikulum?: KisiKisi['kurikulum'];
      jenisAsesmen?: string;
      alokasiWaktuMenit?: number;
      silent?: boolean;
    }
  ): KisiKisi | null => {
    const bank = questionBanks.find((b) => b.id === bankId);
    if (!bank) return null;

    const activeAY = academicYears.find((a) => a.statusAktif)?.tahunPelajaran || '2025/2026';
    const activeSem = semesters.find((s) => s.statusAktif)?.semester || 'Genap';
    const relatedExam = exams.find((e) => e.bankId === bankId);
    const existing = kisiKisiList.find((k) => k.bankId === bankId);

    const generated = generateKisiKisiFromBank({
      bank,
      questions: questionsRef.current,
      tahunPelajaran: activeAY,
      semester: activeSem,
      relatedExam,
      existingKisi: existing,
      forceRegenerate: options?.forceRegenerate ?? false,
      kurikulum: options?.kurikulum,
      jenisAsesmen: options?.jenisAsesmen,
      alokasiWaktuMenit: options?.alokasiWaktuMenit
    });

    setKisiKisiList((prev) => {
      const exists = prev.some((k) => k.bankId === bankId);
      const next = exists ? prev.map((k) => (k.bankId === bankId ? generated : k)) : [generated, ...prev];
      void persistCollection('kisiKisiList', next);
      return next;
    });

    logActivity('GENERATE_KISI_KISI', `Meng-generate kisi-kisi soal otomatis untuk ${bank.namaBank} (${generated.items.length} butir)`);
    if (!options?.silent) {
      showToast(`Kisi-kisi soal "${bank.subjectName}" berhasil di-generate (${generated.items.length} butir)!`, 'success');
    }
    return generated;
  };

  const updateKisiKisi = (kisi: KisiKisi) => {
    const updated: KisiKisi = {
      ...kisi,
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };
    setKisiKisiList((prev) => {
      const next = prev.map((k) => (k.id === updated.id ? updated : k));
      void persistCollection('kisiKisiList', next);
      return next;
    });
    showToast('Metadata kisi-kisi soal berhasil diperbarui!', 'success');
  };

  const updateKisiKisiItem = (kisiId: string, item: KisiKisiItem) => {
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    setKisiKisiList((prev) => {
      const next = prev.map((k) => {
        if (k.id !== kisiId) return k;
        return {
          ...k,
          updatedAt: nowStr,
          items: k.items.map((it) => (it.id === item.id ? { ...item, isEditedManually: true } : it))
        };
      });
      void persistCollection('kisiKisiList', next);
      return next;
    });
    showToast(`Butir kisi-kisi soal No. ${item.nomorSoal} berhasil disimpan!`, 'success');
  };

  const deleteKisiKisi = (id: string) => {
    setKisiKisiList((prev) => {
      const next = prev.filter((k) => k.id !== id);
      void persistCollection('kisiKisiList', next);
      return next;
    });
    showToast('Dokumen kisi-kisi berhasil dihapus.', 'info');
  };

  // Exams
  const addExam = (exam: Exam) => {
    setExams((prev) => {
      const next = [...prev, exam];
      void persistCollection('exams', next);
      return next;
    });
    logActivity('ADD_EXAM', `Membuat jadwal ujian baru: ${exam.namaUjian} (${exam.kodeUjian})`);
    showToast(`Jadwal ujian ${exam.namaUjian} berhasil dibuat!`, 'success');
  };
  const updateExam = (exam: Exam) => {
    setExams((prev) => {
      const next = prev.map((e) => (e.id === exam.id ? exam : e));
      void persistCollection('exams', next);
      return next;
    });
    showToast(`Jadwal ujian ${exam.namaUjian} berhasil diperbarui!`, 'success');
  };
  const deleteExam = (id: string) => {
    setExams((prev) => {
      const next = prev.filter((e) => e.id !== id);
      void persistCollection('exams', next);
      return next;
    });
    showToast('Jadwal ujian berhasil dihapus.', 'info');
  };
  const toggleExamStatus = (id: string, status: 'draft' | 'aktif' | 'selesai' | 'arsip') => {
    setExams((prev) => {
      const next = prev.map((e) => (e.id === id ? { ...e, status } : e));
      void persistCollection('exams', next);
      return next;
    });
    logActivity('EXAM_STATUS_CHANGE', `Mengubah status ujian menjadi ${status.toUpperCase()}`);
    showToast(`Status ujian berhasil diubah menjadi: ${status.toUpperCase()}`, 'info');
  };
  const regenerateExamToken = (id: string) => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let newToken = 'CBT-';
    for (let i = 0; i < 4; i++) {
      newToken += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    newToken += '-';
    for (let i = 0; i < 2; i++) {
      newToken += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setExams((prev) => {
      const next = prev.map((e) => (e.id === id ? { ...e, token: newToken } : e));
      void persistCollection('exams', next);
      return next;
    });
    logActivity('REGENERATE_TOKEN', `Memperbarui token ujian ${id} menjadi ${newToken}`);
    showToast(`Token ujian baru berhasil dibuat: ${newToken}`, 'success');
    return newToken;
  };

  // Server-backed Exam Taking Engine (with Offline IndexedDB Fallback)
  const startExam = async (examId: string, tokenInput: string, studentId: string) => {
    try {
      const res = await apiFetch(`/api/exams/${examId}/start`, {
        method: 'POST',
        body: JSON.stringify({
          tokenInput,
          studentId,
          deviceLockId: deviceLockIdRef.current,
          deviceInfo: typeof navigator !== 'undefined' ? navigator.userAgent.substring(0, 60) : 'Browser'
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.session) {
        return {
          success: false,
          code: data.code,
          message: data.message || 'Gagal memulai ujian.'
        };
      }

      const serverSession = data.session as ExamSession;
      const sanitizedQuestions = (data.questions || []) as Question[];
      const sanitizedExam = (data.exam || examsRef.current.find((e) => e.id === examId)) as Exam;

      examSessionsRef.current = { ...examSessionsRef.current, [serverSession.id]: serverSession };
      setExamSessions((prev) => ({ ...prev, [serverSession.id]: serverSession }));
      if (sanitizedQuestions.length > 0) {
        setQuestions((prev) => {
          const otherBankQs = prev.filter((q) => q.bankId !== sanitizedExam?.bankId);
          return [...otherBankQs, ...sanitizedQuestions];
        });
      }
      setActiveExamSessionId(serverSession.id);

      // Subscribe WS to this session for instant proctor commands
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'subscribe_session', sessionId: serverSession.id }));
      } else if (authTokenRef.current) {
        connectWebSocket(authTokenRef.current, serverSession.id);
      }

      // Cache student-safe questions & reopen/update local session snapshot in IndexedDB
      if (sanitizedExam && sanitizedQuestions.length > 0) {
        void offlineSyncManager.cacheExamAndQuestions(sanitizedExam, sanitizedQuestions);
      }
      void offlineSyncManager.reopenSessionOfflineSnapshot(serverSession);

      return {
        success: true,
        message: data.message || 'Selamat mengerjakan ujian!',
        session: serverSession
      };
    } catch {
      // Offline fallback: resume only if session was already cached locally in IndexedDB
      const fallbackSessionId = `sess-${studentId}-${examId}`;
      const snapshot = await offlineSyncManager.getSessionSnapshot(fallbackSessionId);
      if (snapshot && snapshot.status === 'sedang_mengerjakan') {
        const savedAnswers = await offlineSyncManager.getAnswersBySession(fallbackSessionId);
        const mergedAnswers = { ...snapshot.answers, ...savedAnswers };
        const recovered: ExamSession = {
          id: fallbackSessionId,
          examId: snapshot.examId,
          studentId: snapshot.studentId,
          studentName: snapshot.studentName,
          nisn: snapshot.nisn,
          namaKelas: snapshot.namaKelas,
          roomName: snapshot.roomName || 'LAB-01',
          tokenUsed: snapshot.tokenUsed || tokenInput,
          status: 'sedang_mengerjakan',
          startedAt: snapshot.startedAt,
          lastHeartbeat: new Date().toISOString().replace('T', ' ').substring(0, 19),
          ipAddress: 'OFFLINE-IDB',
          deviceInfo: 'Mode Luring (IndexedDB)',
          deviceLockId: deviceLockIdRef.current,
          remainingSeconds: snapshot.remainingSeconds,
          answers: mergedAnswers,
          questionOrder: snapshot.questionOrder || Object.keys(mergedAnswers),
          optionsOrder: snapshot.optionsOrder,
          matchingOptionsOrder: snapshot.matchingOptionsOrder,
          totalAnswered: Object.values(mergedAnswers).filter((a) => a.isAnswered).length,
          totalQuestions: snapshot.totalQuestions || (snapshot.questionOrder?.length || 0)
        };
        setExamSessions((prev) => ({ ...prev, [fallbackSessionId]: recovered }));
        setActiveExamSessionId(fallbackSessionId);
        return {
          success: true,
          message: 'Sesi dilanjutkan dalam Mode Luring (IndexedDB).',
          session: recovered
        };
      }
      return {
        success: false,
        message: 'Tidak dapat terhubung ke server CBT untuk verifikasi token & kunci perangkat.'
      };
    }
  };

  const saveStudentAnswer = (sessionId: string, questionId: string, value: any, isFlagged?: boolean) => {
    const existingSession = examSessionsRef.current[sessionId];
    const targetQ = questionsRef.current.find((q) => q.id === questionId);
    const currentAnswer = existingSession?.answers?.[questionId] || {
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
        targetQ.trueFalseStatements.every((stmt) => typeof value[stmt.id] === 'boolean');
    } else if (targetQ?.tipe === 'menjodohkan') {
      const activePairs = (targetQ.matchingPairs || []).filter(
        (p) => String(p.premise || '').trim().length > 0
      );
      if (activePairs.length > 0) {
        hasAnswer =
          Boolean(value) &&
          typeof value === 'object' &&
          !Array.isArray(value) &&
          activePairs.every((pair) => {
            const selected = (value as Record<string, unknown>)[pair.id];
            return typeof selected === 'string' && selected.trim().length > 0;
          });
      } else if (targetQ.options && targetQ.options.length > 0) {
        hasAnswer = typeof value === 'string' && value.trim().length > 0;
      } else {
        hasAnswer = false;
      }
    }

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const updatedAnswer: StudentAnswer = {
      ...currentAnswer,
      tipe: targetQ?.tipe || currentAnswer.tipe,
      jawaban: value,
      isAnswered: hasAnswer,
      isFlagged: isFlagged !== undefined ? isFlagged : currentAnswer.isFlagged,
      savedAt: nowStr
    };

    if (existingSession) {
      const updatedAnswers = {
        ...existingSession.answers,
        [questionId]: updatedAnswer
      };
      const totalAnswered = (Object.values(updatedAnswers) as StudentAnswer[]).filter(
        (a) => a.isAnswered
      ).length;
      examSessionsRef.current = {
        ...examSessionsRef.current,
        [sessionId]: {
          ...existingSession,
          answers: updatedAnswers,
          totalAnswered,
          lastHeartbeat: nowStr
        }
      };
    }

    setExamSessions((prev) => {
      const session = prev[sessionId];
      if (!session) return prev;

      const prevAns = session.answers[questionId] || currentAnswer;
      const mergedAnswer: StudentAnswer = {
        ...prevAns,
        tipe: targetQ?.tipe || prevAns.tipe,
        jawaban: value,
        isAnswered: hasAnswer,
        isFlagged: isFlagged !== undefined ? isFlagged : prevAns.isFlagged,
        savedAt: nowStr
      };

      const updatedAnswers = {
        ...session.answers,
        [questionId]: mergedAnswer
      };

      const totalAnswered = (Object.values(updatedAnswers) as StudentAnswer[]).filter(
        (a) => a.isAnswered
      ).length;

      return {
        ...prev,
        [sessionId]: {
          ...session,
          answers: updatedAnswers,
          totalAnswered,
          lastHeartbeat: nowStr
        }
      };
    });

    void offlineSyncManager.saveAnswerLocally(sessionId, questionId, updatedAnswer);

    // Push answer directly to SQLite server when online; register SW Background Sync if offline/unstable
    if (authTokenRef.current && typeof navigator !== 'undefined' && navigator.onLine) {
      void apiFetch(`/api/sessions/${sessionId}/answer`, {
        method: 'POST',
        body: JSON.stringify({
          questionId,
          value,
          isFlagged,
          deviceLockId: deviceLockIdRef.current
        })
      })
        .then(async (res) => {
          if (res.ok) {
            await offlineSyncManager.markItemsAsSynced(sessionId, [questionId]);
          } else if (res.status === 409) {
            const errData = await res.json().catch(() => ({}));
            if (errData.code === 'DEVICE_LOCKED') {
              showToast(errData.message || 'Sesi dipindahkan ke perangkat lain oleh Proktor.', 'error');
            }
          } else if (res.status >= 500) {
            void registerExamBackgroundSync('cbt-exam-sync');
          }
        })
        .catch(() => {
          // Remains queued in IndexedDB + Service Worker Background Sync queue
          void registerExamBackgroundSync('cbt-exam-sync');
        });
    } else {
      void registerExamBackgroundSync('cbt-exam-sync');
    }
  };

  const heartbeatSession = useCallback(
    async (sessionId: string) => {
      if (!authTokenRef.current || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return {};
      }
      try {
        const res = await apiFetch(`/api/sessions/${sessionId}/heartbeat`, {
          method: 'POST',
          body: JSON.stringify({ deviceLockId: deviceLockIdRef.current })
        });
        const data = await res.json();
        if (res.status === 409 && data.code === 'DEVICE_LOCKED') {
          return { deviceLockedOut: true, message: data.message };
        }
        if (res.ok && data.session) {
          setExamSessions((prev) => ({
            ...prev,
            [sessionId]: {
              ...prev[sessionId],
              ...data.session,
              answers: prev[sessionId]?.answers || data.session.answers
            }
          }));
          if (data.autoFinished && data.result) {
            setExamResults((prev) => [data.result, ...prev.filter((r) => r.id !== data.result.id)]);
          }
          return {
            remainingSeconds: data.remainingSeconds ?? data.session.remainingSeconds,
            autoFinished: Boolean(data.autoFinished)
          };
        }
      } catch {
        // Offline / transient error
      }
      return {};
    },
    [apiFetch]
  );

  const reportExamViolation = useCallback(
    async (
      sessionId: string,
      type: ExamViolationType,
      message: string,
      autoFinish = false,
      offlineAnswers?: Record<string, StudentAnswer>
    ): Promise<{ violationCount: number; autoFinished: boolean }> => {
      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const localViolation: ExamViolation = {
        id: `vio-${Date.now()}`,
        type,
        message,
        timestamp: nowStr
      };

      const shouldTerminate =
        autoFinish ||
        type === 'tab_switch' ||
        type === 'window_blur' ||
        type === 'fullscreen_exit' ||
        type === 'split_screen';

      let nextLocalCount = 1;
      let capturedTerminatedSession: ExamSession | null = null;
      setExamSessions((prev) => {
        const sess = prev[sessionId];
        if (!sess) return prev;
        nextLocalCount = (sess.violationCount || 0) + 1;
        const mergedAnswers = offlineAnswers ? { ...sess.answers, ...offlineAnswers } : sess.answers;
        const updated: ExamSession = {
          ...sess,
          answers: mergedAnswers,
          totalAnswered: (Object.values(mergedAnswers) as StudentAnswer[]).filter(
            (a) => a && a.isAnswered
          ).length,
          violationCount: nextLocalCount,
          violations: [localViolation, ...(sess.violations || [])].slice(0, 50),
          ...(shouldTerminate
            ? {
                status: 'selesai',
                finishedAt: nowStr,
                remainingSeconds: 0,
                terminatedByViolation: true,
                terminationReason: message
              }
            : {})
        };
        capturedTerminatedSession = updated;
        return {
          ...prev,
          [sessionId]: updated
        };
      });

      if (authTokenRef.current && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const currentAnswers =
            offlineAnswers || examSessionsRef.current[sessionId]?.answers;
          const res = await apiFetch(`/api/sessions/${sessionId}/violation`, {
            method: 'POST',
            keepalive: shouldTerminate,
            body: JSON.stringify({
              type,
              message,
              autoFinish: shouldTerminate,
              offlineAnswers: shouldTerminate ? currentAnswers : undefined
            })
          });
          if (res.ok) {
            const data = await res.json();
            const count = typeof data.violationCount === 'number' ? data.violationCount : nextLocalCount;
            const autoFinished = Boolean(data.autoFinished);
            if (data.session) {
              setExamSessions((prev) => ({ ...prev, [sessionId]: data.session }));
            } else {
              setExamSessions((prev) => {
                const sess = prev[sessionId];
                if (!sess) return prev;
                return {
                  ...prev,
                  [sessionId]: {
                    ...sess,
                    violationCount: count,
                    violations: data.violations || sess.violations
                  }
                };
              });
            }
            if (data.result) {
              setExamResults((prev) => [
                data.result,
                ...prev.filter((r) => r.id !== data.result.id)
              ]);
            }
            if (autoFinished) {
              await offlineSyncManager.markItemsAsSynced(
                sessionId,
                Object.keys(currentAnswers || {})
              );
              await offlineSyncManager.markSubmissionSynced(sessionId);
              setActiveExamSessionId(null);
            }
            return { violationCount: count, autoFinished };
          }
        } catch {
          // Fall through to offline queue if auto-terminating
        }
      }

      if (shouldTerminate) {
        const sessSnapshot = capturedTerminatedSession || examSessionsRef.current[sessionId];
        const exam = sessSnapshot
          ? examsRef.current.find((e) => e.id === sessSnapshot.examId)
          : undefined;
        if (sessSnapshot) {
          const terminatedSess: ExamSession = {
            ...sessSnapshot,
            status: 'selesai',
            finishedAt: sessSnapshot.finishedAt || nowStr,
            remainingSeconds: 0,
            terminatedByViolation: true,
            terminationReason: message
          };
          await offlineSyncManager.saveSessionSnapshot({
            sessionId,
            examId: terminatedSess.examId,
            studentId: terminatedSess.studentId,
            studentName: terminatedSess.studentName,
            nisn: terminatedSess.nisn,
            namaKelas: terminatedSess.namaKelas,
            roomName: terminatedSess.roomName,
            tokenUsed: terminatedSess.tokenUsed,
            startedAt: terminatedSess.startedAt,
            finishedAt: terminatedSess.finishedAt,
            questionOrder: terminatedSess.questionOrder,
            optionsOrder: terminatedSess.optionsOrder,
            matchingOptionsOrder: terminatedSess.matchingOptionsOrder,
            totalQuestions: terminatedSess.totalQuestions,
            answers: terminatedSess.answers,
            currentIndex: 0,
            remainingSeconds: 0,
            updatedAt: new Date().toISOString(),
            status: 'selesai'
          });
          if (exam) {
            await offlineSyncManager.queueOfflineSubmission({
              sessionId,
              examId: exam.id,
              studentId: terminatedSess.studentId,
              session: terminatedSess,
              result: {
                id: `res-${sessionId}`,
                examId: exam.id,
                examName: exam.namaUjian,
                subjectName: exam.subjectName,
                studentId: terminatedSess.studentId,
                studentName: terminatedSess.studentName,
                nisn: terminatedSess.nisn,
                namaKelas: terminatedSess.namaKelas,
                roomName: terminatedSess.roomName,
                startedAt: terminatedSess.startedAt || nowStr,
                finishedAt: nowStr,
                durasiPengerjaanMenit: exam.durasiMenit,
                totalSoal: terminatedSess.totalQuestions,
                benarCount: 0,
                salahCount: 0,
                kosongCount: 0,
                nilaiObjektif: 0,
                nilaiEssay: 0,
                nilaiAkhir: 0,
                kkm: exam.nilaiMinimum,
                statusLulus: 'TIDAK LULUS',
                essayGraded: false
              },
              submittedAt: new Date().toISOString(),
              synced: false
            });
          }
          void registerExamBackgroundSync('cbt-exam-sync');
          setActiveExamSessionId(null);
        }
      }

      return { violationCount: nextLocalCount, autoFinished: shouldTerminate };
    },
    [apiFetch]
  );

  const syncOfflineQueue = useCallback(
    async (sessionId: string): Promise<{ syncedCount: number }> => {
      try {
        const pendingItems = await offlineSyncManager.getPendingQueue(sessionId);
        if (pendingItems.length === 0) {
          return { syncedCount: 0 };
        }

        const answersPayload: { [qId: string]: StudentAnswer } = {};
        const syncedIds: string[] = [];
        pendingItems.forEach((item) => {
          answersPayload[item.questionId] = item.answer;
          syncedIds.push(item.questionId);
        });

        if (authTokenRef.current && (typeof navigator === 'undefined' || navigator.onLine)) {
          const res = await apiFetch(`/api/sessions/${sessionId}/sync-offline`, {
            method: 'POST',
            body: JSON.stringify({ answers: answersPayload })
          });
          if (!res.ok) {
            return { syncedCount: 0 };
          }
          const data = await res.json();
          if (data.session) {
            setExamSessions((prev) => ({ ...prev, [sessionId]: data.session }));
          }
          if (data.result) {
            setExamResults((prev) => [
              data.result,
              ...prev.filter((r) => r.id !== data.result.id)
            ]);
          }
        } else {
          return { syncedCount: 0 };
        }

        await offlineSyncManager.markItemsAsSynced(sessionId, syncedIds);
        return { syncedCount: syncedIds.length };
      } catch (e) {
        console.warn('Error during syncOfflineQueue:', e);
        return { syncedCount: 0 };
      }
    },
    [apiFetch]
  );

  const syncAllOfflineQueues = useCallback(async (): Promise<{ totalSynced: number }> => {
    try {
      if (!authTokenRef.current || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return { totalSynced: 0 };
      }
      void requestSwBgSyncFlush();
      let totalSynced = 0;

      const allQueues = await offlineSyncManager.getAllPendingQueues();
      for (const sid of Object.keys(allQueues)) {
        const res = await syncOfflineQueue(sid);
        totalSynced += res.syncedCount;
      }

      const pendingSubs = await offlineSyncManager.getPendingSubmissions();
      for (const sub of pendingSubs) {
        try {
          if (sub.session.terminatedByViolation) {
            const vioRes = await apiFetch(`/api/sessions/${sub.sessionId}/violation`, {
              method: 'POST',
              body: JSON.stringify({
                type: sub.session.violations?.[0]?.type || 'tab_switch',
                message:
                  sub.session.terminationReason ||
                  'Pelanggaran keluar browser / belah layar (Mode Luring)',
                autoFinish: true,
                offlineAnswers: sub.session.answers
              })
            });
            if (vioRes.status === 404) {
              await offlineSyncManager.deleteSessionOfflineData(sub.sessionId);
              continue;
            }
            if (vioRes.ok) {
              const data = await vioRes.json();
              if (data.session) {
                setExamSessions((prev) => ({ ...prev, [sub.sessionId]: data.session }));
              }
              if (data.result) {
                setExamResults((prev) => [
                  data.result,
                  ...prev.filter((r) => r.id !== data.result.id)
                ]);
              }
              await offlineSyncManager.markSubmissionSynced(sub.sessionId);
              totalSynced += 1;
            }
            continue;
          }

          const res = await apiFetch(`/api/sessions/${sub.sessionId}/finish`, {
            method: 'POST',
            body: JSON.stringify({
              autoSubmit: sub.session.status === 'waktu_habis',
              offlineAnswers: sub.session.answers
            })
          });
          if (res.status === 404) {
            await offlineSyncManager.deleteSessionOfflineData(sub.sessionId);
            continue;
          }
          if (res.ok) {
            const data = await res.json();
            if (data.session) {
              setExamSessions((prev) => ({ ...prev, [sub.sessionId]: data.session }));
            }
            if (data.result) {
              setExamResults((prev) => [
                data.result,
                ...prev.filter((r) => r.id !== data.result.id)
              ]);
            }
            await offlineSyncManager.markSubmissionSynced(sub.sessionId);
            totalSynced += 1;
          }
        } catch {
          // Retry next interval
        }
      }

      return { totalSynced };
    } catch (e) {
      console.warn('Error during syncAllOfflineQueues:', e);
      return { totalSynced: 0 };
    }
  }, [apiFetch, syncOfflineQueue]);

  // Listen to Service Worker Background Sync wakeups & replayed queue notifications
  useEffect(() => {
    return subscribeBackgroundSyncEvents((evt) => {
      if (evt.type === 'CBT_BG_SYNC_WAKEUP') {
        void syncAllOfflineQueues();
      } else if (evt.type === 'CBT_BG_SYNC_REPLAYED' && (evt.replayedCount || 0) > 0) {
        showToast(
          `Sinkronisasi latar belakang mengirim ${evt.replayedCount} paket jawaban/ujian ke server.`,
          'success'
        );
        void syncAllOfflineQueues();
      }
    });
  }, [syncAllOfflineQueues, showToast]);

  const cacheExamOffline = useCallback(
    async (examId: string): Promise<boolean> => {
      const targetExam = examsRef.current.find((e) => e.id === examId);
      if (!targetExam) return false;
      const bankQuestions = questionsRef.current.filter((q) => q.bankId === targetExam.bankId);
      await offlineSyncManager.cacheExamAndQuestions(targetExam, bankQuestions);
      return true;
    },
    []
  );

  const restoreSessionFromIndexedDB = useCallback(async (sessionId: string): Promise<ExamSession | null> => {
    const [snapshot, savedAnswers] = await Promise.all([
      offlineSyncManager.getSessionSnapshot(sessionId),
      offlineSyncManager.getAnswersBySession(sessionId)
    ]);

    if (!snapshot && Object.keys(savedAnswers).length === 0) return null;

    const existing = examSessionsRef.current[sessionId];
    const mergedAnswers = {
      ...(snapshot?.answers || {}),
      ...(existing?.answers || {}),
      ...savedAnswers
    };
    const totalAnswered = (Object.values(mergedAnswers) as StudentAnswer[]).filter((a) => a.isAnswered).length;

    const hydratedSession: ExamSession = existing
      ? {
          ...existing,
          answers: mergedAnswers,
          totalAnswered,
          remainingSeconds:
            !existing.serverLastTickAt &&
            snapshot &&
            snapshot.status === 'sedang_mengerjakan' &&
            snapshot.remainingSeconds > 0 &&
            snapshot.remainingSeconds < existing.remainingSeconds
              ? snapshot.remainingSeconds
              : existing.remainingSeconds
        }
      : {
          id: sessionId,
          examId: snapshot!.examId,
          studentId: snapshot!.studentId,
          studentName: snapshot!.studentName,
          nisn: snapshot!.nisn,
          namaKelas: snapshot!.namaKelas,
          roomName: snapshot!.roomName || 'LAB-01',
          tokenUsed: snapshot!.tokenUsed || '',
          status: (snapshot!.status as ExamSession['status']) || 'sedang_mengerjakan',
          startedAt: snapshot!.startedAt || snapshot!.updatedAt,
          finishedAt: snapshot!.finishedAt,
          lastHeartbeat: new Date().toISOString().replace('T', ' ').substring(0, 19),
          ipAddress: madrasah.serverIp,
          deviceInfo: navigator.userAgent.substring(0, 50),
          remainingSeconds: snapshot!.remainingSeconds,
          answers: mergedAnswers,
          questionOrder: snapshot!.questionOrder || Object.keys(mergedAnswers),
          optionsOrder: snapshot!.optionsOrder,
          matchingOptionsOrder: snapshot!.matchingOptionsOrder,
          totalAnswered,
          totalQuestions:
            snapshot!.totalQuestions || (snapshot!.questionOrder?.length || Object.keys(mergedAnswers).length)
        };

    setExamSessions((prev) => ({
      ...prev,
      [sessionId]: hydratedSession
    }));

    return hydratedSession;
  }, [madrasah.serverIp]);

  const exportEmergencySessionBackup = async (sessionId: string) => {
    const session = examSessionsRef.current[sessionId] || null;
    return await offlineSyncManager.exportEmergencyBackup(sessionId, session);
  };

  const appendOrUpdateAuditLogState = useCallback((auditEntry?: EmergencyImportAuditLog) => {
    if (!auditEntry) return;
    setEmergencyImportAuditLogs((prev) => {
      const filtered = prev.filter((item) => item.id !== auditEntry.id);
      return [auditEntry, ...filtered].slice(0, 300);
    });
  }, []);

  const refreshEmergencyImportAuditLogs = useCallback(async () => {
    if (currentUserRef.current?.role !== 'super_admin' || !authTokenRef.current) return;
    try {
      const res = await apiFetch('/api/audit/emergency-imports');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.logs)) {
        setEmergencyImportAuditLogs(data.logs);
      }
    } catch {
      // ignore transient network error
    }
  }, [apiFetch]);

  const recordFailedEmergencyImportAttempt = useCallback(
    async (attempt: {
      fileName: string;
      fileSizeBytes?: number;
      sessionId?: string;
      studentName?: string;
      nisn?: string;
      examId?: string;
      answeredCount?: number;
      totalQuestions?: number;
      mode: 'restore_session' | 'finalize_and_grade';
      checksumStatus: 'valid' | 'mismatch' | 'missing';
      schemaValid: boolean;
      message: string;
    }) => {
      if (currentUserRef.current?.role !== 'super_admin' || !authTokenRef.current) return;
      try {
        const res = await apiFetch('/api/audit/emergency-imports/failed', {
          method: 'POST',
          body: JSON.stringify(attempt)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success && data.auditLog) {
          appendOrUpdateAuditLogState(data.auditLog as EmergencyImportAuditLog);
        }
      } catch {
        // ignore network error
      }
    },
    [apiFetch, appendOrUpdateAuditLogState]
  );

  const importEmergencySessionBackup = async (
    jsonString: string,
    options?: {
      finalizeAndGrade?: boolean;
      fileName?: string;
      fileSizeBytes?: number;
    }
  ): Promise<{
    success: boolean;
    message: string;
    studentName?: string;
    session?: ExamSession;
    result?: ExamResult;
    checksumStatus?: 'valid' | 'missing' | 'mismatch';
    schemaValid?: boolean;
    createdNew?: boolean;
    auditLog?: EmergencyImportAuditLog;
  }> => {
    if (currentUserRef.current?.role !== 'super_admin') {
      const denied = 'Akses ditolak: Impor berkas CBT darurat hanya diizinkan untuk Super Admin.';
      showToast(denied, 'error');
      return { success: false, message: denied };
    }

    const mode: 'restore_session' | 'finalize_and_grade' = options?.finalizeAndGrade
      ? 'finalize_and_grade'
      : 'restore_session';
    const fileName = options?.fileName || 'cadangan.cbt';
    const fileSizeBytes = options?.fileSizeBytes;

    const validation = validateEmergencyBackupInput(jsonString);
    if (!validation.valid || !validation.payload) {
      const errMsg = validation.errors[0] || 'Validasi skema atau integritas JSON berkas CBT darurat gagal.';
      await recordFailedEmergencyImportAttempt({
        fileName,
        fileSizeBytes,
        sessionId: validation.summary.sessionId,
        studentName: validation.summary.studentName,
        nisn: validation.summary.nisn,
        examId: validation.summary.examId,
        answeredCount: validation.summary.answeredCount,
        totalQuestions: validation.summary.totalQuestions,
        mode,
        checksumStatus: validation.checksumStatus,
        schemaValid: validation.schemaValid,
        message: errMsg
      });
      return {
        success: false,
        message: errMsg,
        studentName: validation.summary.studentName,
        checksumStatus: validation.checksumStatus,
        schemaValid: validation.schemaValid
      };
    }

    if (!authTokenRef.current) {
      return { success: false, message: 'Sesi login Super Admin tidak aktif. Silakan login ulang.' };
    }

    try {
      const validPayload = validation.payload;
      const res = await apiFetch(
        `/api/sessions/${encodeURIComponent(validPayload.sessionId)}/import-emergency`,
        {
          method: 'POST',
          body: JSON.stringify({
            payload: validPayload,
            rawJson: jsonString,
            fileName,
            fileSizeBytes,
            finalizeAndGrade: Boolean(options?.finalizeAndGrade)
          })
        }
      );
      const data = await res.json().catch(() => ({}));
      if (data?.auditLog) {
        appendOrUpdateAuditLogState(data.auditLog as EmergencyImportAuditLog);
      }

      if (!res.ok || !data?.success || !data?.session) {
        const errMsg =
          (data && typeof data.message === 'string' && data.message) ||
          `Gagal mengimpor berkas CBT darurat (HTTP ${res.status}).`;
        return {
          success: false,
          message: errMsg,
          studentName: validPayload.studentName,
          checksumStatus: data?.checksumStatus || validation.checksumStatus,
          schemaValid: data?.schemaValid ?? validation.schemaValid,
          auditLog: data?.auditLog
        };
      }

      const importedSession = data.session as ExamSession;
      const importedResult = data.result as ExamResult | undefined;

      setExamSessions((prev) => ({
        ...prev,
        [importedSession.id]: importedSession
      }));

      if (importedResult) {
        setExamResults((prev) => {
          const idx = prev.findIndex((r) => r.id === importedResult.id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = importedResult;
            return next;
          }
          return [importedResult, ...prev];
        });
      }

      return {
        success: true,
        message: importedResult
          ? `Jawaban ${importedSession.studentName} berhasil diimpor, diselesaikan, dan dinilai (${importedResult.nilaiObjektif}).`
          : `Berhasil mengimpor ${importedSession.totalAnswered} jawaban darurat untuk ${importedSession.studentName}.`,
        studentName: importedSession.studentName,
        session: importedSession,
        result: importedResult,
        checksumStatus: data.checksumStatus,
        schemaValid: data.schemaValid,
        createdNew: Boolean(data.createdNew),
        auditLog: data.auditLog
      };
    } catch (err: any) {
      const errMsg = 'Gagal mengirim berkas ke server: ' + (err?.message || 'Koneksi terputus');
      await recordFailedEmergencyImportAttempt({
        fileName,
        fileSizeBytes,
        sessionId: validation.summary.sessionId,
        studentName: validation.summary.studentName,
        nisn: validation.summary.nisn,
        examId: validation.summary.examId,
        answeredCount: validation.summary.answeredCount,
        totalQuestions: validation.summary.totalQuestions,
        mode,
        checksumStatus: validation.checksumStatus,
        schemaValid: validation.schemaValid,
        message: errMsg
      });
      return {
        success: false,
        message: errMsg,
        studentName: validation.summary.studentName
      };
    }
  };

  const toggleFlagAnswer = (sessionId: string, questionId: string) => {
    setExamSessions((prev) => {
      const session = prev[sessionId];
      if (!session || !session.answers[questionId]) return prev;
      const current = session.answers[questionId];
      return {
        ...prev,
        [sessionId]: {
          ...session,
          answers: {
            ...session.answers,
            [questionId]: { ...current, isFlagged: !current.isFlagged }
          }
        }
      };
    });
    if (authTokenRef.current && (typeof navigator === 'undefined' || navigator.onLine)) {
      void apiFetch(`/api/sessions/${sessionId}/flag`, {
        method: 'POST',
        body: JSON.stringify({ questionId })
      }).catch(() => {});
    }
  };

  // Authoritative Server-Side Grading & Finish
  const finishExamSession = async (sessionId: string, autoSubmit = false) => {
    const session = examSessionsRef.current[sessionId];
    if (!session) return;
    const exam = examsRef.current.find((e) => e.id === session.examId);
    if (!exam) return;

    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

    if (authTokenRef.current && isOnline) {
      try {
        const res = await apiFetch(`/api/sessions/${sessionId}/finish`, {
          method: 'POST',
          body: JSON.stringify({
            autoSubmit,
            offlineAnswers: session.answers
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.session) {
            setExamSessions((prev) => ({ ...prev, [sessionId]: data.session }));
          }
          if (data.result) {
            setExamResults((prev) => [data.result, ...prev.filter((r) => r.id !== data.result.id)]);
          }
          await offlineSyncManager.markItemsAsSynced(sessionId, Object.keys(session.answers));
          await offlineSyncManager.markSubmissionSynced(sessionId);
          setActiveExamSessionId(null);
          showToast(
            autoSubmit
              ? 'Waktu habis! Jawaban Anda telah otomatis dikirim dan dikoreksi oleh server.'
              : 'Ujian berhasil diselesaikan & dikoreksi oleh komputer server!',
            'success'
          );
          return;
        }
      } catch {
        // Fall through to offline IndexedDB queue
      }
    }

    // Offline fallback: queue submission in IndexedDB so server grades it once Wi-Fi reconnects
    const finishedTime = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const offlineSession: ExamSession = {
      ...session,
      status: autoSubmit ? 'waktu_habis' : 'selesai',
      finishedAt: finishedTime,
      remainingSeconds: 0
    };
    const placeholderResult: ExamResult = {
      id: `res-${sessionId}`,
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
      totalSoal: session.totalQuestions,
      benarCount: 0,
      salahCount: 0,
      kosongCount: 0,
      nilaiObjektif: 0,
      nilaiEssay: 0,
      nilaiAkhir: 0,
      kkm: exam.nilaiMinimum,
      statusLulus: 'TIDAK LULUS',
      essayGraded: false
    };

    setExamSessions((prev) => ({ ...prev, [sessionId]: offlineSession }));
    await offlineSyncManager.saveSessionSnapshot({
      sessionId,
      examId: exam.id,
      studentId: session.studentId,
      studentName: session.studentName,
      nisn: session.nisn,
      namaKelas: session.namaKelas,
      roomName: session.roomName,
      tokenUsed: session.tokenUsed,
      startedAt: session.startedAt,
      finishedAt: finishedTime,
      questionOrder: session.questionOrder,
      optionsOrder: session.optionsOrder,
      matchingOptionsOrder: session.matchingOptionsOrder,
      totalQuestions: session.totalQuestions,
      answers: offlineSession.answers,
      currentIndex: 0,
      remainingSeconds: 0,
      updatedAt: new Date().toISOString(),
      status: offlineSession.status
    });
    await offlineSyncManager.queueOfflineSubmission({
      sessionId,
      examId: exam.id,
      studentId: session.studentId,
      session: offlineSession,
      result: placeholderResult,
      submittedAt: new Date().toISOString(),
      synced: false
    });
    void registerExamBackgroundSync('cbt-exam-sync');
    setActiveExamSessionId(null);
    showToast(
      'Mode Luring: Jawaban disimpan aman di IndexedDB & antrean Service Worker Background Sync, lalu otomatis dikirim saat koneksi stabil.',
      'warning'
    );
  };

  // Proctor: Unlock Device Lock ("Pindah Perangkat") without erasing answers/time
  const unlockStudentDevice = async (sessionId: string): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await apiFetch(`/api/sessions/${sessionId}/unlock-device`, {
        method: 'POST'
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || 'Gagal membuka kunci perangkat.', 'error');
        return { success: false, message: data.message || 'Gagal membuka kunci perangkat.' };
      }
      if (data.session) {
        setExamSessions((prev) => ({ ...prev, [sessionId]: data.session }));
      }
      showToast(data.message, 'success');
      return { success: true, message: data.message };
    } catch {
      return { success: false, message: 'Gagal terhubung ke server.' };
    }
  };

  const resetStudentSession = async (
    sessionId: string,
    options?: { preserveProgress?: boolean }
  ): Promise<{ success: boolean; message?: string; session?: ExamSession }> => {
    const preserveProgress = Boolean(options?.preserveProgress);

    if (authTokenRef.current) {
      try {
        const res = await apiFetch(`/api/sessions/${sessionId}/reset`, {
          method: 'POST',
          body: JSON.stringify({ preserveProgress })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          const errMsg =
            data.message ||
            'Hanya Super Admin atau Operator CBT yang dapat mereset sesi ujian.';
          showToast(errMsg, 'error');
          return { success: false, message: errMsg };
        }

        if (preserveProgress && data.session) {
          const restoredSession = data.session as ExamSession;
          examSessionsRef.current = { ...examSessionsRef.current, [sessionId]: restoredSession };
          setExamSessions((prev) => ({ ...prev, [sessionId]: restoredSession }));
          setExamResults((prev) => prev.filter((r) => r.id !== 'res-' + sessionId));
          setLiveViolationAlerts((prev) => prev.filter((a) => a.sessionId !== sessionId));
          void offlineSyncManager.reopenSessionOfflineSnapshot(restoredSession);
          const okMsg =
            data.message ||
            `Sesi ujian ${restoredSession.studentName} berhasil di-reset tanpa menghapus progres jawaban.`;
          showToast(okMsg, 'success');
          return { success: true, message: okMsg, session: restoredSession };
        }
      } catch {
        const errMsg = 'Gagal terhubung ke server saat mereset sesi ujian.';
        showToast(errMsg, 'error');
        return { success: false, message: errMsg };
      }
    }

    if (preserveProgress) {
      const existing = examSessionsRef.current[sessionId];
      if (!existing) {
        const errMsg = 'Sesi ujian tidak ditemukan sehingga progres tidak dapat dipulihkan.';
        showToast(errMsg, 'error');
        return { success: false, message: errMsg };
      }
      const examObj = examsRef.current.find((e) => e.id === existing.examId);
      const fallbackSeconds =
        existing.remainingSeconds > 0
          ? existing.remainingSeconds
          : existing.remainingSecondsBeforeFinish && existing.remainingSecondsBeforeFinish > 0
          ? existing.remainingSecondsBeforeFinish
          : Math.max(60, (Number(examObj?.durasiMenit) || 60) * 60);
      const localRestored: ExamSession = {
        ...existing,
        status: 'sedang_mengerjakan',
        finishedAt: undefined,
        remainingSeconds: fallbackSeconds,
        remainingSecondsBeforeFinish: undefined,
        deviceLocked: false,
        deviceLockId: undefined,
        terminatedByViolation: false,
        terminationReason: undefined,
        scoreTotal: undefined,
        isPassed: undefined,
        essayGraded: undefined
      };
      examSessionsRef.current = { ...examSessionsRef.current, [sessionId]: localRestored };
      setExamSessions((prev) => ({ ...prev, [sessionId]: localRestored }));
      setExamResults((prev) => prev.filter((r) => r.id !== 'res-' + sessionId));
      setLiveViolationAlerts((prev) => prev.filter((a) => a.sessionId !== sessionId));
      void offlineSyncManager.reopenSessionOfflineSnapshot(localRestored);
      const okMsg = 'Sesi ujian berhasil di-reset tanpa menghapus progres.';
      showToast(okMsg, 'success');
      return { success: true, message: okMsg, session: localRestored };
    }

    setExamSessions((prev) => {
      const copy = { ...prev };
      delete copy[sessionId];
      return copy;
    });
    setExamResults((prev) => prev.filter((r) => r.id !== 'res-' + sessionId));
    setLiveViolationAlerts((prev) => prev.filter((a) => a.sessionId !== sessionId));
    void offlineSyncManager.deleteSessionOfflineData(sessionId);
    const fullMsg = 'Sesi ujian siswa berhasil di-reset total. Siswa dapat mengikuti ujian dari awal.';
    showToast(fullMsg, 'info');
    return { success: true, message: fullMsg };
  };

  const addTimeSession = (sessionId: string, additionalMinutes: number) => {
    setExamSessions((prev) => {
      const sess = prev[sessionId];
      if (!sess) return prev;
      return {
        ...prev,
        [sessionId]: {
          ...sess,
          remainingSeconds: sess.remainingSeconds + additionalMinutes * 60
        }
      };
    });
    if (authTokenRef.current) {
      void apiFetch(`/api/sessions/${sessionId}/add-time`, {
        method: 'POST',
        body: JSON.stringify({ additionalMinutes })
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.session) {
            setExamSessions((prev) => ({ ...prev, [sessionId]: data.session }));
          }
        })
        .catch(() => {});
    }
    showToast(`Berhasil menambahkan waktu ${additionalMinutes} menit kepada siswa!`, 'success');
  };

  const gradeEssayAnswer = (resultId: string, questionId: string, score: number, feedback: string) => {
    setExamResults((prev) =>
      prev.map((res) => {
        if (res.id === resultId) {
          const finalScore = res.nilaiObjektif + score;
          const isPassed = finalScore >= res.kkm;
          return {
            ...res,
            nilaiEssay: score,
            nilaiAkhir: finalScore,
            statusLulus: isPassed ? 'LULUS' : 'TIDAK LULUS',
            essayGraded: true
          };
        }
        return res;
      })
    );

    if (authTokenRef.current) {
      void apiFetch(`/api/results/${resultId}/grade-essay`, {
        method: 'POST',
        body: JSON.stringify({ questionId, score, feedback })
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.result) {
            setExamResults((prev) =>
              prev.map((r) => (r.id === resultId ? data.result : r))
            );
          }
        })
        .catch(() => {});
    }

    showToast('Penilaian essay berhasil disimpan ke server & nilai akhir dihitung ulang!', 'success');
  };

  const reconcileAndRefreshResults = useCallback(async (): Promise<{ reconciledCount: number }> => {
    if (!authTokenRef.current || currentUserRef.current?.role === 'siswa') {
      return { reconciledCount: 0 };
    }
    try {
      const res = await apiFetch('/api/results/reconcile', {
        method: 'POST',
      });
      if (!res.ok) return { reconciledCount: 0 };
      const data = await res.json();
      if (Array.isArray(data.examResults)) {
        setExamResults(data.examResults);
      }
      if (data.examSessions && typeof data.examSessions === 'object') {
        setExamSessions(data.examSessions);
      }
      return { reconciledCount: Number(data.reconciledCount) || 0 };
    } catch {
      return { reconciledCount: 0 };
    }
  }, [apiFetch]);

  const deleteResult = (id: string) => {
    setExamResults((prev) => prev.filter((r) => r.id !== id));
    if (authTokenRef.current) {
      void apiFetch(`/api/results/${id}`, { method: 'DELETE' }).catch(() => {});
    }
    showToast('Data hasil ujian berhasil dihapus.', 'info');
  };

  // Backup & Restore
  const createBackup = (type: 'full' | 'database_only' | 'questions_only' = 'full') => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `cbt_sqlite_backup_${type}_${timestamp}.json`;

    const fullDump = {
      meta: {
        appName: 'CBT Madrasah',
        version: '3.0-SQLITE-LAN',
        createdAt: new Date().toISOString(),
        madrasah: madrasah.namaMadrasah
      },
      madrasah,
      academicYears,
      semesters,
      classes,
      subjects,
      teachers,
      students,
      users,
      rooms,
      sessionConfigs,
      questionBanks,
      questions,
      mediaLibrary,
      kisiKisiList,
      exams,
      examSessions,
      examResults,
      activityLogs
    };

    const payloadString = JSON.stringify(fullDump, null, 2);
    const sizeKb = Math.max(1, Math.round(payloadString.length / 1024));

    const newBackup: BackupItem = {
      id: 'bkp-' + Date.now(),
      fileName,
      createdAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
      sizeKb,
      type,
      dataPayload: payloadString
    };

    setBackups((prev) => [newBackup, ...prev]);
    if (authTokenRef.current) {
      void apiFetch('/api/backups', {
        method: 'POST',
        body: JSON.stringify({ type })
      }).catch(() => {});
    }
    showToast(`Cadangan database SQLite berhasil dibuat: ${fileName}`, 'success');
    return newBackup;
  };

  const restoreBackup = (backupId: string) => {
    const backup = backups.find((b) => b.id === backupId);
    if (!backup) {
      showToast('File backup tidak ditemukan!', 'error');
      return false;
    }
    return restoreFromJSON(backup.dataPayload);
  };

  const restoreFromJSON = (jsonString: string) => {
    try {
      const data = JSON.parse(jsonString);
      if (data.madrasah) setMadrasah(data.madrasah);
      if (data.academicYears) setAcademicYears(data.academicYears);
      if (data.semesters) setSemesters(data.semesters);
      if (data.classes) setClasses(data.classes);
      if (data.subjects) setSubjects(data.subjects);
      if (data.teachers) setTeachers(data.teachers);
      if (data.students) setStudents(data.students);
      if (data.users) setUsers(data.users);
      if (data.rooms) setRooms(data.rooms);
      if (data.sessionConfigs) setSessionConfigs(data.sessionConfigs);
      if (data.questionBanks) setQuestionBanks(data.questionBanks);
      if (data.questions) setQuestions(data.questions);
      if (Array.isArray(data.mediaLibrary)) setMediaLibrary(data.mediaLibrary);
      if (data.kisiKisiList) setKisiKisiList(data.kisiKisiList);
      if (data.exams) setExams(data.exams);
      if (data.examSessions) setExamSessions(data.examSessions);
      if (data.examResults) setExamResults(data.examResults);
      if (data.activityLogs) setActivityLogs(data.activityLogs);

      if (authTokenRef.current) {
        void apiFetch('/api/restore', {
          method: 'POST',
          body: JSON.stringify({ dump: data })
        }).catch(() => {});
      }

      showToast('Database SQLite CBT Madrasah berhasil dipulihkan secara penuh!', 'success');
      return true;
    } catch {
      showToast('Format file backup tidak valid!', 'error');
      return false;
    }
  };

  const resetToDefaultDatabase = () => {
    if (authTokenRef.current) {
      void apiFetch('/api/reset-db', { method: 'POST' })
        .then(() => {
          if (authTokenRef.current) {
            return bootstrapFromServer(authTokenRef.current);
          }
        })
        .catch(() => {});
    } else {
      setMadrasah(defaultMadrasah);
      setAcademicYears(defaultAcademicYears);
      setSemesters(defaultSemesters);
      setClasses(defaultClasses);
      setSubjects(defaultSubjects);
      setTeachers(defaultTeachers);
      setStudents(defaultStudents);
      setRooms(defaultRooms);
      setSessionConfigs(defaultSessionConfigs);
      setQuestionBanks(defaultQuestionBanks);
      setQuestions(defaultQuestions);
      setMediaLibrary([]);
      setKisiKisiList([]);
      setExams(defaultExams);
      setExamSessions(defaultExamSessions);
      setExamResults(defaultExamResults);
      setActivityLogs(defaultActivityLogs);
    }
    showToast('Database SQLite berhasil di-reset ke data default madrasah!', 'info');
  };

  // System Health
  const systemHealth: SystemHealthStatus = {
    applicationStatus: 'ONLINE',
    databaseStatus: 'ONLINE',
    dbEngine: serverInfo?.dbEngine || 'SQLite 3 (Server LAN Portable)',
    storageStatus: 'OK',
    diskFreeGb: 48.5,
    lanNetworkStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'DISCONNECTED' : 'OK',
    serverIp: serverInfo?.lanIps?.[0] || madrasah.serverIp,
    serverPort: serverInfo?.port || 3000,
    serverTime: serverTime.toLocaleTimeString('id-ID'),
    timezone: madrasah.timezone,
    activeExamCount: exams.filter((e) => e.status === 'aktif').length,
    activeParticipantCount: (Object.values(examSessions) as ExamSession[]).filter(
      (s) => s.status === 'sedang_mengerjakan'
    ).length,
    lastBackupDate: backups.length > 0 ? backups[0].createdAt : 'Belum Ada'
  };

  return (
    <CBTContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        users,
        login,
        loginWithUser,
        logout,
        switchDemoRole,
        madrasah,
        updateMadrasah,
        serverInfo,
        wsConnected,
        refreshServerInfo,
        academicYears,
        addAcademicYear,
        toggleAcademicYear,
        semesters,
        toggleSemester,
        classes,
        addClass,
        updateClass,
        deleteClass,
        subjects,
        addSubject,
        updateSubject,
        toggleSubjectStatus,
        bulkSetSubjectStatus,
        deleteSubject,
        teachers,
        addTeacher,
        updateTeacher,
        deleteTeacher,
        importTeachersList,
        students,
        addStudent,
        updateStudent,
        toggleStudentStatus,
        bulkSetStudentStatus,
        deleteStudent,
        deleteStudentsBulk,
        importStudentsList,
        rooms,
        addRoom,
        updateRoom,
        deleteRoom,
        sessionConfigs,
        addSessionConfig,
        updateSessionConfig,
        deleteSessionConfig,
        toggleSessionStatus,
        autoAssignStudentSessions,
        bulkAssignSessionToStudents,
        questionBanks,
        addQuestionBank,
        updateQuestionBank,
        deleteQuestionBank,
        questions,
        addQuestion,
        updateQuestion,
        deleteQuestion,
        duplicateQuestion,
        importQuestionsList,
        mediaLibrary,
        addMediaLibraryItems,
        updateMediaLibraryItem,
        deleteMediaLibraryItem,
        kisiKisiList,
        generateKisiKisiForBank,
        updateKisiKisi,
        updateKisiKisiItem,
        deleteKisiKisi,
        exams,
        addExam,
        updateExam,
        deleteExam,
        toggleExamStatus,
        regenerateExamToken,
        examSessions,
        activeExamSessionId,
        setActiveExamSessionId,
        deviceLockId: deviceLockIdRef.current,
        startExam,
        saveStudentAnswer,
        toggleFlagAnswer,
        heartbeatSession,
        reportExamViolation,
        finishExamSession,
        unlockStudentDevice,
        resetStudentSession,
        addTimeSession,
        liveViolationAlerts,
        unreadViolationCount,
        markViolationAlertRead,
        markAllViolationAlertsRead,
        dismissViolationAlert,
        clearAllViolationAlerts,
        gradeEssayAnswer,
        syncOfflineQueue,
        syncAllOfflineQueues,
        cacheExamOffline,
        restoreSessionFromIndexedDB,
        exportEmergencySessionBackup,
        importEmergencySessionBackup,
        examResults,
        reconcileAndRefreshResults,
        deleteResult,
        activityLogs,
        emergencyImportAuditLogs,
        refreshEmergencyImportAuditLogs,
        recordFailedEmergencyImportAttempt,
        logActivity,
        systemHealth,
        serverTime,
        backups,
        createBackup,
        restoreBackup,
        restoreFromJSON,
        resetToDefaultDatabase,
        toasts,
        showToast,
        removeToast
      }}
    >
      {children}
    </CBTContext.Provider>
  );
};

export const useCBT = () => {
  const context = useContext(CBTContext);
  if (!context) {
    throw new Error('useCBT must be used within a CBTProvider');
  }
  return context;
};
