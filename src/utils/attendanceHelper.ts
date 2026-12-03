import type { ActivityLog, ExamSession, Student, User } from '../types';

export interface StudentAttendanceInfo {
  studentId: string;
  status: 'Hadir' | 'Tidak Hadir';
  isPresent: boolean;
  loginTime: string;
  loginDateTime: string;
  lanIp: string;
  activityLabel: string;
}

export function formatServerTimestampToLocalTime(raw?: string): {
  timeOnly: string;
  dateTime: string;
} {
  if (!raw || !raw.trim()) {
    return { timeOnly: '-', dateTime: '-' };
  }
  const clean = raw.trim();
  const isoCandidate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(clean)
    ? `${clean.replace(' ', 'T')}Z`
    : clean;
  const parsed = new Date(isoCandidate);
  if (Number.isNaN(parsed.getTime())) {
    return {
      timeOnly: clean.length >= 19 ? clean.slice(11, 19) : clean,
      dateTime: clean
    };
  }
  const timeOnly = parsed.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const datePart = parsed.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  return {
    timeOnly,
    dateTime: `${datePart} ${timeOnly}`
  };
}

export function computeStudentAttendanceMap(params: {
  students: Student[];
  users: User[];
  examSessions: Record<string, ExamSession>;
  activityLogs: ActivityLog[];
  examId?: string;
}): Record<string, StudentAttendanceInfo> {
  const { students, users, examSessions, activityLogs, examId } = params;

  const userByStudentId = new Map<string, User>();
  const userById = new Map<string, User>();
  const userByUsername = new Map<string, User>();

  for (const u of users) {
    if (u.studentId) userByStudentId.set(u.studentId, u);
    if (u.id) userById.set(u.id, u);
    if (u.username) userByUsername.set(u.username.trim().toLowerCase(), u);
  }

  const latestLoginByUserId = new Map<string, ActivityLog>();
  const latestLoginByName = new Map<string, ActivityLog>();

  for (const log of activityLogs) {
    if (log.action !== 'USER_LOGIN') continue;
    if (log.userId && !latestLoginByUserId.has(log.userId)) {
      latestLoginByUserId.set(log.userId, log);
    }
    if (log.role === 'siswa' && log.userName) {
      const key = log.userName.trim().toLowerCase();
      if (!latestLoginByName.has(key)) {
        latestLoginByName.set(key, log);
      }
    }
  }

  const sessionByStudentId = new Map<string, ExamSession>();
  for (const sess of Object.values(examSessions)) {
    if (examId && sess.examId !== examId) continue;
    if (!sessionByStudentId.has(sess.studentId)) {
      sessionByStudentId.set(sess.studentId, sess);
    }
  }

  const result: Record<string, StudentAttendanceInfo> = {};

  for (const st of students) {
    const matchedUser =
      userByStudentId.get(st.id) ||
      (st.userId ? userById.get(st.userId) : undefined) ||
      (st.username ? userByUsername.get(st.username.trim().toLowerCase()) : undefined);

    const matchedSession =
      (examId ? examSessions[`sess-${st.id}-${examId}`] : undefined) ||
      sessionByStudentId.get(st.id);

    const matchedLoginLog =
      (matchedUser ? latestLoginByUserId.get(matchedUser.id) : undefined) ||
      (st.userId ? latestLoginByUserId.get(st.userId) : undefined) ||
      latestLoginByName.get((st.nama || '').trim().toLowerCase());

    const isPresent = Boolean(
      matchedUser?.lastLogin || matchedSession || matchedLoginLog
    );

    const rawTimestamp =
      matchedUser?.lastLogin ||
      matchedLoginLog?.timestamp ||
      matchedSession?.startedAt ||
      '';
    const formatted = formatServerTimestampToLocalTime(rawTimestamp);

    const lanIp =
      matchedSession?.ipAddress ||
      matchedUser?.lastLoginIp ||
      matchedLoginLog?.ipAddress ||
      '-';

    let activityLabel = 'Belum Login';
    if (
      matchedSession?.status === 'selesai' ||
      matchedSession?.status === 'waktu_habis'
    ) {
      activityLabel = 'Login & Selesai Ujian';
    } else if (matchedSession?.status === 'sedang_mengerjakan') {
      activityLabel = 'Login & Sedang Ujian';
    } else if (isPresent) {
      activityLabel = 'Riwayat Login Terverifikasi';
    }

    result[st.id] = {
      studentId: st.id,
      status: isPresent ? 'Hadir' : 'Tidak Hadir',
      isPresent,
      loginTime: isPresent ? formatted.timeOnly : '-',
      loginDateTime: isPresent ? formatted.dateTime : '-',
      lanIp: isPresent ? lanIp : '-',
      activityLabel
    };
  }

  return result;
}

export function summarizeAttendance(
  students: Student[],
  attendanceMap: Record<string, StudentAttendanceInfo>
): { total: number; hadirCount: number; tidakHadirCount: number } {
  let hadirCount = 0;
  for (const st of students) {
    if (attendanceMap[st.id]?.isPresent) {
      hadirCount += 1;
    }
  }
  return {
    total: students.length,
    hadirCount,
    tidakHadirCount: Math.max(0, students.length - hadirCount)
  };
}
