import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AcademicYear,
  ActivityLog,
  BackupItem,
  ClassGroup,
  EmergencyImportAuditLog,
  Exam,
  ExamResult,
  ExamRoom,
  ExamSession,
  ExamSessionConfig,
  KisiKisi,
  MadrasahProfile,
  MediaLibraryItem,
  Question,
  QuestionBank,
  Semester,
  Student,
  Subject,
  Teacher,
  User,
  UserRole
} from '../src/types.ts';
import {
  defaultAcademicYears,
  defaultActivityLogs,
  defaultBackups,
  defaultClasses,
  defaultExamResults,
  defaultExamSessions,
  defaultExams,
  defaultMadrasah,
  defaultQuestionBanks,
  defaultQuestions,
  defaultRooms,
  defaultSemesters,
  defaultSessionConfigs,
  defaultStudents,
  defaultSubjects,
  defaultTeachers,
  defaultUsers
} from '../src/config/systemDefaults.ts';
import { hashPassword, verifyPassword } from './security.ts';

export interface StoredUserRow {
  id: string;
  username: string;
  passwordHash: string;
  name: string;
  email?: string;
  role: UserRole;
  phone?: string;
  status: 'aktif' | 'nonaktif';
  lastLogin?: string;
  lastLoginIp?: string;
  studentId?: string;
  teacherId?: string;
}

const DEFAULT_DB_DIR = path.resolve(process.cwd(), 'data');
export const DB_FILE_PATH = process.env.CBT_DB_PATH
  ? path.resolve(process.env.CBT_DB_PATH)
  : path.join(DEFAULT_DB_DIR, 'cbt-madrasah.sqlite');

fs.mkdirSync(path.dirname(DB_FILE_PATH), { recursive: true });

export const db = new DatabaseSync(DB_FILE_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS meta_kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT,
    role TEXT NOT NULL,
    phone TEXT,
    status TEXT NOT NULL DEFAULT 'aktif',
    last_login TEXT,
    last_login_ip TEXT,
    student_id TEXT,
    teacher_id TEXT
  );

  CREATE TABLE IF NOT EXISTS academic_years (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS semesters (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS teachers (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS session_configs (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS question_banks (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    bank_id TEXT NOT NULL,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS media_library (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS kisi_kisi (
    id TEXT PRIMARY KEY,
    bank_id TEXT NOT NULL,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS exam_sessions (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    status TEXT NOT NULL,
    device_lock_id TEXT,
    violation_count INTEGER NOT NULL DEFAULT 0,
    remaining_seconds INTEGER NOT NULL DEFAULT 0,
    server_last_tick_at INTEGER,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS exam_results (
    id TEXT PRIMARY KEY,
    exam_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    data TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS emergency_import_audit_logs (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    status TEXT NOT NULL,
    data TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_emergency_audit_ts
    ON emergency_import_audit_logs(timestamp DESC);

  CREATE TABLE IF NOT EXISTS backups (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    data TEXT NOT NULL
  );
`);

const userTableColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userTableColumns.some((col) => col.name === 'last_login_ip')) {
  db.exec('ALTER TABLE users ADD COLUMN last_login_ip TEXT;');
}

function getMeta<T>(key: string, fallback: T): T {
  const row = db.prepare('SELECT value FROM meta_kv WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

function setMeta(key: string, value: unknown): void {
  db.prepare(
    'INSERT INTO meta_kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, JSON.stringify(value));
}

function readJsonTable<T>(tableName: string): T[] {
  const rows = db.prepare(`SELECT data FROM ${tableName}`).all() as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as T);
}

function replaceJsonCollection<T extends { id: string }>(tableName: string, items: T[]): void {
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec(`DELETE FROM ${tableName};`);
    const stmt = db.prepare(`INSERT INTO ${tableName} (id, data) VALUES (?, ?)`);
    for (const item of items) {
      stmt.run(item.id, JSON.stringify(item));
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function upsertUser(user: User, plainPassword?: string): void {
  const existing = db
    .prepare('SELECT password_hash, last_login, last_login_ip FROM users WHERE id = ?')
    .get(user.id) as { password_hash: string; last_login?: string | null; last_login_ip?: string | null } | undefined;

  let targetUsername = (user.username || user.id).trim();
  const owner = db
    .prepare('SELECT id, role, student_id, teacher_id FROM users WHERE LOWER(username) = LOWER(?)')
    .get(targetUsername) as
    | { id: string; role: string; student_id: string | null; teacher_id: string | null }
    | undefined;

  if (owner && owner.id !== user.id) {
    let removedOrphan = false;
    if (user.role === 'siswa' && owner.role === 'siswa') {
      const studentStillExists = owner.student_id
        ? db.prepare('SELECT 1 FROM students WHERE id = ?').get(owner.student_id)
        : undefined;
      if (!studentStillExists) {
        db.prepare('DELETE FROM users WHERE id = ?').run(owner.id);
        removedOrphan = true;
      }
    } else if (user.role === 'guru' && owner.role === 'guru') {
      const teacherStillExists = owner.teacher_id
        ? db.prepare('SELECT 1 FROM teachers WHERE id = ?').get(owner.teacher_id)
        : undefined;
      if (!teacherStillExists) {
        db.prepare('DELETE FROM users WHERE id = ?').run(owner.id);
        removedOrphan = true;
      }
    }

    if (!removedOrphan) {
      let suffix = 1;
      while (
        db
          .prepare('SELECT 1 FROM users WHERE LOWER(username) = LOWER(?)')
          .get(`${targetUsername}_${suffix}`)
      ) {
        suffix += 1;
      }
      targetUsername = `${targetUsername}_${suffix}`;
    }
  }

  const passwordHash =
    plainPassword && plainPassword.trim()
      ? hashPassword(plainPassword.trim())
      : user.password && !user.password.startsWith('scrypt$')
      ? hashPassword(user.password)
      : existing?.password_hash || hashPassword('123456');

  const resolvedLastLogin = user.lastLogin ?? existing?.last_login ?? null;
  const resolvedLastLoginIp = user.lastLoginIp ?? existing?.last_login_ip ?? null;

  db.prepare(
    `INSERT INTO users (id, username, password_hash, name, email, role, phone, status, last_login, last_login_ip, student_id, teacher_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       username = excluded.username,
       password_hash = excluded.password_hash,
       name = excluded.name,
       email = excluded.email,
       role = excluded.role,
       phone = excluded.phone,
       status = excluded.status,
       last_login = excluded.last_login,
       last_login_ip = excluded.last_login_ip,
       student_id = excluded.student_id,
       teacher_id = excluded.teacher_id`
  ).run(
    user.id,
    targetUsername,
    passwordHash,
    user.name,
    user.email ?? null,
    user.role,
    user.phone ?? null,
    user.status,
    resolvedLastLogin,
    resolvedLastLoginIp,
    user.studentId ?? null,
    user.teacherId ?? null
  );
}

function ensureDefaultAdminAccounts(): void {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number } | undefined;
  if (!row || Number(row.cnt) === 0) {
    for (const u of defaultUsers) {
      upsertUser(u, u.password || '123456');
    }
  }
}

function seedIfNeeded(): void {
  const seeded = getMeta<boolean>('seeded_v1', false);
  if (seeded) {
    ensureDefaultAdminAccounts();
    return;
  }

  setMeta('madrasah', defaultMadrasah);
  replaceJsonCollection('academic_years', defaultAcademicYears);
  replaceJsonCollection('semesters', defaultSemesters);
  replaceJsonCollection('classes', defaultClasses);
  replaceJsonCollection('subjects', defaultSubjects);
  replaceJsonCollection('teachers', defaultTeachers);
  replaceJsonCollection('students', defaultStudents);
  replaceJsonCollection('rooms', defaultRooms);
  replaceJsonCollection('session_configs', defaultSessionConfigs);
  replaceJsonCollection('question_banks', defaultQuestionBanks);
  replaceJsonCollection('exams', defaultExams);

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec('DELETE FROM questions;');
    const qStmt = db.prepare('INSERT INTO questions (id, bank_id, data) VALUES (?, ?, ?)');
    for (const q of defaultQuestions) {
      qStmt.run(q.id, q.bankId, JSON.stringify(q));
    }
    db.exec('DELETE FROM kisi_kisi;');
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  for (const u of defaultUsers) {
    upsertUser(u, u.password || '123456');
  }

  for (const sess of Object.values(defaultExamSessions)) {
    saveExamSession({
      ...sess,
      violationCount: sess.violationCount ?? 0,
      violations: sess.violations ?? [],
      deviceLocked: sess.status === 'sedang_mengerjakan' ? Boolean(sess.deviceLockId) : false
    });
  }

  for (const res of defaultExamResults) {
    saveExamResult(res);
  }

  for (const log of defaultActivityLogs) {
    saveActivityLog(log);
  }
  for (const bkp of defaultBackups) {
    saveBackup(bkp);
  }

  setMeta('seeded_v1', true);
}

// Public data accessors
export function getMadrasah(): MadrasahProfile {
  return getMeta<MadrasahProfile>('madrasah', defaultMadrasah);
}

export function setMadrasah(profile: MadrasahProfile): void {
  setMeta('madrasah', profile);
}

export function getAllUsersSanitized(): User[] {
  const rows = db.prepare('SELECT * FROM users').all() as Array<Record<string, any>>;
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    name: r.name,
    email: r.email || undefined,
    role: r.role as UserRole,
    phone: r.phone || undefined,
    status: r.status as 'aktif' | 'nonaktif',
    lastLogin: r.last_login || undefined,
    lastLoginIp: r.last_login_ip || undefined,
    studentId: r.student_id || undefined,
    teacherId: r.teacher_id || undefined
  }));
}

export function findUserByIdentifier(identifier: string): StoredUserRow | null {
  const trimmed = identifier.trim().toLowerCase();
  const rows = db.prepare('SELECT * FROM users').all() as Array<Record<string, any>>;

  const mapRow = (r: Record<string, any>): StoredUserRow => ({
    id: r.id,
    username: r.username,
    passwordHash: r.password_hash,
    name: r.name,
    email: r.email || undefined,
    role: r.role as UserRole,
    phone: r.phone || undefined,
    status: r.status as 'aktif' | 'nonaktif',
    lastLogin: r.last_login || undefined,
    lastLoginIp: r.last_login_ip || undefined,
    studentId: r.student_id || undefined,
    teacherId: r.teacher_id || undefined
  });

  const direct = rows.find(
    (r) =>
      String(r.username).toLowerCase() === trimmed ||
      (r.email && String(r.email).toLowerCase() === trimmed)
  );
  if (direct) return mapRow(direct);

  // Match student NISN, NIS, nomorPeserta, or username
  const students = getStudents();
  const matchedStudent = students.find(
    (s) =>
      s.nisn.toLowerCase() === trimmed ||
      (s.nis && s.nis.toLowerCase() === trimmed) ||
      (s.nomorPeserta && s.nomorPeserta.toLowerCase() === trimmed) ||
      s.username.toLowerCase() === trimmed
  );
  if (matchedStudent) {
    const linked = rows.find(
      (r) => r.id === matchedStudent.userId || r.student_id === matchedStudent.id
    );
    if (linked) return mapRow(linked);
    const created: User = {
      id: matchedStudent.userId || `usr-${matchedStudent.id}`,
      username: matchedStudent.username,
      name: matchedStudent.nama,
      role: 'siswa',
      studentId: matchedStudent.id,
      status: matchedStudent.status
    };
    upsertUser(created, matchedStudent.password || '123456');
    const fetched = db.prepare('SELECT * FROM users WHERE id = ?').get(created.id) as Record<
      string,
      any
    >;
    return fetched ? mapRow(fetched) : null;
  }

  // Match teacher NIP, NUPTK, username, email
  const teachers = getTeachers();
  const matchedTeacher = teachers.find(
    (t) =>
      (t.nip && t.nip.toLowerCase() === trimmed) ||
      (t.nuptk && t.nuptk.toLowerCase() === trimmed) ||
      t.username.toLowerCase() === trimmed ||
      (t.email && t.email.toLowerCase() === trimmed)
  );
  if (matchedTeacher) {
    const linked = rows.find(
      (r) => r.id === matchedTeacher.userId || r.teacher_id === matchedTeacher.id
    );
    if (linked) return mapRow(linked);
    const created: User = {
      id: matchedTeacher.userId || `usr-${matchedTeacher.id}`,
      username: matchedTeacher.username,
      email: matchedTeacher.email,
      name: matchedTeacher.nama,
      role: 'guru',
      phone: matchedTeacher.nomorHp,
      teacherId: matchedTeacher.id,
      status: matchedTeacher.status
    };
    upsertUser(created, matchedTeacher.password || '123456');
    const fetched = db.prepare('SELECT * FROM users WHERE id = ?').get(created.id) as Record<
      string,
      any
    >;
    return fetched ? mapRow(fetched) : null;
  }

  return null;
}

export function authenticateUser(
  identifier: string,
  plainPass: string,
  asRole?: UserRole,
  clientIp?: string
): { success: boolean; message: string; user?: User } {
  const row = findUserByIdentifier(identifier);
  if (!row) {
    return {
      success: false,
      message: 'Identitas akun (Username / NISN / NIP / No. Peserta) tidak ditemukan!'
    };
  }

  let effectiveStatus = row.status;
  if (row.role === 'siswa') {
    const matchedStudent = getStudents().find(
      (s) =>
        (row.studentId && s.id === row.studentId) ||
        s.userId === row.id ||
        s.username.toLowerCase() === row.username.toLowerCase()
    );
    if (matchedStudent) {
      effectiveStatus = matchedStudent.status;
    }
  }

  if (effectiveStatus !== 'aktif') {
    return {
      success: false,
      message:
        row.role === 'siswa'
          ? 'Status peserta Anda sedang NONAKTIF. Hanya siswa berstatus AKTIF yang dapat masuk dan mengikuti ujian. Hubungi Operator Madrasah / Proktor.'
          : 'Akun ini berstatus non-aktif. Silakan hubungi proktor/administrator.'
    };
  }
  if (!verifyPassword(plainPass, row.passwordHash)) {
    return { success: false, message: 'Password yang Anda masukkan salah!' };
  }
  if (
    asRole &&
    row.role !== asRole &&
    !(asRole === 'admin' && row.role === 'super_admin')
  ) {
    const roleLabels: Record<UserRole, string> = {
      super_admin: 'Super Admin',
      admin: 'Operator Madrasah',
      guru: 'Guru Mapel',
      siswa: 'Peserta'
    };
    return {
      success: false,
      message: `Akun ini terdaftar sebagai '${roleLabels[row.role]}'. Silakan pilih opsi peran '${roleLabels[row.role]}' untuk melanjutkan.`
    };
  }

  const lastLogin = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const lastLoginIp = clientIp && clientIp.trim() ? clientIp.trim() : row.lastLoginIp || undefined;
  db.prepare('UPDATE users SET last_login = ?, last_login_ip = ? WHERE id = ?').run(
    lastLogin,
    lastLoginIp ?? null,
    row.id
  );

  return {
    success: true,
    message: 'Login berhasil!',
    user: {
      id: row.id,
      username: row.username,
      name: row.name,
      email: row.email,
      role: row.role,
      phone: row.phone,
      status: effectiveStatus,
      lastLogin,
      lastLoginIp,
      studentId: row.studentId,
      teacherId: row.teacherId
    }
  };
}

export function getAcademicYears(): AcademicYear[] {
  return readJsonTable<AcademicYear>('academic_years');
}
export function setAcademicYears(items: AcademicYear[]): void {
  replaceJsonCollection('academic_years', items);
}

export function getSemesters(): Semester[] {
  return readJsonTable<Semester>('semesters');
}
export function setSemesters(items: Semester[]): void {
  replaceJsonCollection('semesters', items);
}

export function getClasses(): ClassGroup[] {
  return readJsonTable<ClassGroup>('classes');
}
export function setClasses(items: ClassGroup[]): void {
  replaceJsonCollection('classes', items);
}

export function getSubjects(): Subject[] {
  return readJsonTable<Subject>('subjects');
}
export function setSubjects(items: Subject[]): void {
  replaceJsonCollection('subjects', items);
}

export function getTeachers(): Teacher[] {
  return readJsonTable<Teacher>('teachers');
}
export function setTeachers(items: Teacher[]): void {
  replaceJsonCollection('teachers', items);
  syncTeacherUsers(items);
}

function syncTeacherUsers(items: Teacher[]): void {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const teacherIds = new Set(items.map((t) => t.id));
    const existingUserRows = db
      .prepare("SELECT id, teacher_id FROM users WHERE role = 'guru' AND teacher_id IS NOT NULL")
      .all() as Array<{ id: string; teacher_id: string }>;

    for (const row of existingUserRows) {
      if (!teacherIds.has(row.teacher_id)) {
        db.prepare('DELETE FROM users WHERE id = ?').run(row.id);
      }
    }
    const seenUserIds = new Set<string>();
    for (const t of items) {
      let uid = t.userId || `usr-${t.id}`;
      if (seenUserIds.has(uid)) {
        uid = `usr-${t.id}`;
      }
      seenUserIds.add(uid);
      upsertUser(
        {
          id: uid,
          username: t.username,
          name: t.nama,
          email: t.email,
          role: 'guru',
          phone: t.nomorHp,
          teacherId: t.id,
          status: t.status
        },
        t.password
      );
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getStudents(): Student[] {
  return readJsonTable<Student>('students');
}
export function setStudents(items: Student[]): void {
  replaceJsonCollection('students', items);
  syncStudentUsers(items);
}

function syncStudentUsers(items: Student[]): void {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const studentIds = new Set(items.map((s) => s.id));
    const existingUserRows = db
      .prepare("SELECT id, student_id FROM users WHERE role = 'siswa' AND student_id IS NOT NULL")
      .all() as Array<{ id: string; student_id: string }>;

    for (const row of existingUserRows) {
      if (!studentIds.has(row.student_id)) {
        db.prepare('DELETE FROM users WHERE id = ?').run(row.id);
      }
    }
    const seenUserIds = new Set<string>();
    for (const s of items) {
      let uid = s.userId || `usr-${s.id}`;
      if (seenUserIds.has(uid)) {
        uid = `usr-${s.id}`;
      }
      seenUserIds.add(uid);
      upsertUser(
        {
          id: uid,
          username: s.username,
          name: s.nama,
          role: 'siswa',
          studentId: s.id,
          status: s.status
        },
        s.password
      );
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getRooms(): ExamRoom[] {
  return readJsonTable<ExamRoom>('rooms');
}
export function setRooms(items: ExamRoom[]): void {
  replaceJsonCollection('rooms', items);
}

export function getSessionConfigs(): ExamSessionConfig[] {
  return readJsonTable<ExamSessionConfig>('session_configs').sort(
    (a, b) => a.nomorSesi - b.nomorSesi
  );
}
export function setSessionConfigs(items: ExamSessionConfig[]): void {
  replaceJsonCollection('session_configs', items);
}

export function getQuestionBanks(): QuestionBank[] {
  return readJsonTable<QuestionBank>('question_banks');
}
export function setQuestionBanks(items: QuestionBank[]): void {
  replaceJsonCollection('question_banks', items);
}

export function getQuestions(): Question[] {
  return readJsonTable<Question>('questions');
}

export function getMediaLibrary(): MediaLibraryItem[] {
  return readJsonTable<MediaLibraryItem>('media_library');
}
export function setMediaLibrary(items: MediaLibraryItem[]): void {
  replaceJsonCollection('media_library', items);
}
export function setQuestions(items: Question[]): void {
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec('DELETE FROM questions;');
    const stmt = db.prepare('INSERT INTO questions (id, bank_id, data) VALUES (?, ?, ?)');
    for (const q of items) {
      stmt.run(q.id, q.bankId, JSON.stringify(q));
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getKisiKisiList(): KisiKisi[] {
  return readJsonTable<KisiKisi>('kisi_kisi');
}
export function setKisiKisiList(items: KisiKisi[]): void {
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec('DELETE FROM kisi_kisi;');
    const stmt = db.prepare('INSERT INTO kisi_kisi (id, bank_id, data) VALUES (?, ?, ?)');
    for (const k of items) {
      stmt.run(k.id, k.bankId, JSON.stringify(k));
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getExams(): Exam[] {
  return readJsonTable<Exam>('exams');
}
export function setExams(items: Exam[]): void {
  replaceJsonCollection('exams', items);
}

export function getExamSessionsMap(): { [id: string]: ExamSession } {
  const rows = db.prepare('SELECT data FROM exam_sessions').all() as Array<{ data: string }>;
  const map: { [id: string]: ExamSession } = {};
  for (const r of rows) {
    const sess = JSON.parse(r.data) as ExamSession;
    map[sess.id] = sess;
  }
  return map;
}

export function getExamSessionById(sessionId: string): ExamSession | null {
  const row = db
    .prepare('SELECT data FROM exam_sessions WHERE id = ?')
    .get(sessionId) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as ExamSession) : null;
}

export function saveExamSession(session: ExamSession): void {
  db.prepare(
    `INSERT INTO exam_sessions (
      id, exam_id, student_id, status, device_lock_id, violation_count, remaining_seconds, server_last_tick_at, data
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      exam_id = excluded.exam_id,
      student_id = excluded.student_id,
      status = excluded.status,
      device_lock_id = excluded.device_lock_id,
      violation_count = excluded.violation_count,
      remaining_seconds = excluded.remaining_seconds,
      server_last_tick_at = excluded.server_last_tick_at,
      data = excluded.data`
  ).run(
    session.id,
    session.examId,
    session.studentId,
    session.status,
    session.deviceLockId ?? null,
    session.violationCount ?? 0,
    Math.max(0, Math.floor(Number(session.remainingSeconds) || 0)),
    session.serverLastTickAt ?? Date.now(),
    JSON.stringify(session)
  );
}

export function deleteExamSessionById(sessionId: string): void {
  db.prepare('DELETE FROM exam_sessions WHERE id = ?').run(sessionId);
}

export function getExamResults(): ExamResult[] {
  return readJsonTable<ExamResult>('exam_results').reverse();
}

export function saveExamResult(result: ExamResult): void {
  db.prepare(
    `INSERT INTO exam_results (id, exam_id, student_id, data)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       exam_id = excluded.exam_id,
       student_id = excluded.student_id,
       data = excluded.data`
  ).run(result.id, result.examId, result.studentId, JSON.stringify(result));
}

export function deleteExamResultById(id: string): void {
  db.prepare('DELETE FROM exam_results WHERE id = ?').run(id);
}

export function deleteExamResultBySessionId(sessionId: string): void {
  db.prepare('DELETE FROM exam_results WHERE id = ?').run(`res-${sessionId}`);
}

export function getActivityLogs(): ActivityLog[] {
  const rows = db
    .prepare('SELECT data FROM activity_logs ORDER BY timestamp DESC LIMIT 200')
    .all() as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as ActivityLog);
}

export function saveActivityLog(log: ActivityLog): void {
  db.prepare(
    `INSERT INTO activity_logs (id, timestamp, data)
     VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET timestamp = excluded.timestamp, data = excluded.data`
  ).run(log.id, log.timestamp, JSON.stringify(log));
}

export function appendActivityLog(
  userId: string,
  userName: string,
  role: UserRole,
  action: string,
  details: string,
  ipAddress = '127.0.0.1'
): ActivityLog {
  const entry: ActivityLog = {
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
    userId,
    userName,
    role,
    action,
    details,
    ipAddress
  };
  saveActivityLog(entry);
  return entry;
}

export function getEmergencyImportAuditLogs(limit = 300): EmergencyImportAuditLog[] {
  const safeLimit = Math.max(1, Math.min(1000, Math.floor(Number(limit) || 300)));
  const rows = db
    .prepare('SELECT data FROM emergency_import_audit_logs ORDER BY timestamp DESC LIMIT ?')
    .all(safeLimit) as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as EmergencyImportAuditLog);
}

export function saveEmergencyImportAuditLog(entry: EmergencyImportAuditLog): void {
  db.prepare(
    `INSERT INTO emergency_import_audit_logs (id, timestamp, status, data)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET timestamp = excluded.timestamp, status = excluded.status, data = excluded.data`
  ).run(entry.id, entry.timestamp, entry.status, JSON.stringify(entry));
}

export function appendEmergencyImportAuditLog(
  entry: Omit<EmergencyImportAuditLog, 'id' | 'timestamp'>
): EmergencyImportAuditLog {
  const fullEntry: EmergencyImportAuditLog = {
    ...entry,
    id: `imp-audit-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19)
  };
  saveEmergencyImportAuditLog(fullEntry);
  return fullEntry;
}

export function getBackups(): BackupItem[] {
  const rows = db
    .prepare('SELECT data FROM backups ORDER BY created_at DESC LIMIT 30')
    .all() as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as BackupItem);
}

export function saveBackup(backup: BackupItem): void {
  db.prepare(
    `INSERT INTO backups (id, created_at, data)
     VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET created_at = excluded.created_at, data = excluded.data`
  ).run(backup.id, backup.createdAt, JSON.stringify(backup));
}

export function exportFullDump(): Record<string, unknown> {
  return {
    meta: {
      appName: 'CBT Madrasah',
      version: '3.0-SQLITE-LAN',
      createdAt: new Date().toISOString(),
      madrasah: getMadrasah().namaMadrasah
    },
    madrasah: getMadrasah(),
    academicYears: getAcademicYears(),
    semesters: getSemesters(),
    classes: getClasses(),
    subjects: getSubjects(),
    teachers: getTeachers(),
    students: getStudents(),
    users: getAllUsersSanitized(),
    rooms: getRooms(),
    sessionConfigs: getSessionConfigs(),
    questionBanks: getQuestionBanks(),
    questions: getQuestions(),
    mediaLibrary: getMediaLibrary(),
    kisiKisiList: getKisiKisiList(),
    exams: getExams(),
    examSessions: getExamSessionsMap(),
    examResults: getExamResults(),
    activityLogs: getActivityLogs(),
    emergencyImportAuditLogs: getEmergencyImportAuditLogs(500)
  };
}

export function restoreFromDump(data: Record<string, any>): void {
  if (data.madrasah) setMadrasah(data.madrasah as MadrasahProfile);
  if (Array.isArray(data.academicYears)) setAcademicYears(data.academicYears);
  if (Array.isArray(data.semesters)) setSemesters(data.semesters);
  if (Array.isArray(data.classes)) setClasses(data.classes);
  if (Array.isArray(data.subjects)) setSubjects(data.subjects);
  if (Array.isArray(data.rooms)) setRooms(data.rooms);
  if (Array.isArray(data.sessionConfigs)) setSessionConfigs(data.sessionConfigs);
  if (Array.isArray(data.questionBanks)) setQuestionBanks(data.questionBanks);
  if (Array.isArray(data.questions)) setQuestions(data.questions);
  if (Array.isArray(data.mediaLibrary)) setMediaLibrary(data.mediaLibrary);
  if (Array.isArray(data.kisiKisiList)) setKisiKisiList(data.kisiKisiList);
  if (Array.isArray(data.exams)) setExams(data.exams);

  if (Array.isArray(data.users)) {
    for (const u of data.users as User[]) {
      upsertUser(u, u.password);
    }
  }
  if (Array.isArray(data.teachers)) setTeachers(data.teachers);
  if (Array.isArray(data.students)) setStudents(data.students);

  if (data.examSessions && typeof data.examSessions === 'object') {
    db.exec('DELETE FROM exam_sessions;');
    for (const sess of Object.values(data.examSessions as Record<string, ExamSession>)) {
      saveExamSession(sess);
    }
  }
  if (Array.isArray(data.examResults)) {
    db.exec('DELETE FROM exam_results;');
    for (const res of data.examResults as ExamResult[]) {
      saveExamResult(res);
    }
  }
  if (Array.isArray(data.activityLogs)) {
    db.exec('DELETE FROM activity_logs;');
    for (const log of data.activityLogs as ActivityLog[]) {
      saveActivityLog(log);
    }
  }
  if (Array.isArray(data.emergencyImportAuditLogs)) {
    db.exec('DELETE FROM emergency_import_audit_logs;');
    for (const log of data.emergencyImportAuditLogs as EmergencyImportAuditLog[]) {
      saveEmergencyImportAuditLog(log);
    }
  }
}

export function resetDatabaseToFactory(): void {
  setMeta('seeded_v1', false);
  db.exec(`
    DELETE FROM users;
    DELETE FROM academic_years;
    DELETE FROM semesters;
    DELETE FROM classes;
    DELETE FROM subjects;
    DELETE FROM teachers;
    DELETE FROM students;
    DELETE FROM rooms;
    DELETE FROM session_configs;
    DELETE FROM question_banks;
    DELETE FROM questions;
    DELETE FROM media_library;
    DELETE FROM kisi_kisi;
    DELETE FROM exams;
    DELETE FROM exam_sessions;
    DELETE FROM exam_results;
    DELETE FROM activity_logs;
    DELETE FROM emergency_import_audit_logs;
    DELETE FROM backups;
  `);
  seedIfNeeded();
}

export function getDbFileSizeBytes(): number {
  try {
    return fs.statSync(DB_FILE_PATH).size;
  } catch {
    return 0;
  }
}

// Initialize seed on module load
seedIfNeeded();
