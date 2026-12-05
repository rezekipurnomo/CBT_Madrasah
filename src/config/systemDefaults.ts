import type {
  AcademicYear,
  ActivityLog,
  BackupItem,
  ClassGroup,
  Exam,
  ExamResult,
  ExamRoom,
  ExamSession,
  ExamSessionConfig,
  MadrasahProfile,
  Question,
  QuestionBank,
  Semester,
  Student,
  Subject,
  Teacher,
  User
} from '../types';

export const defaultMadrasah: MadrasahProfile = {
  id: 'madrasah-01',
  namaMadrasah: 'MTs Negeri 1 Contoh Madrasah',
  jenjang: 'MTs',
  nsm: '121132010001',
  npsn: '20276543',
  alamat: 'Jl. Pendidikan Madrasah No. 1',
  desa: 'Sukamaju',
  kecamatan: 'Cibinong',
  kabupaten: 'Bogor',
  provinsi: 'Jawa Barat',
  kodePos: '16914',
  email: 'info@mtsn1contoh.sch.id',
  telepon: '(021) 8765432',
  website: 'https://mtsn1contoh.sch.id',
  kepalaMadrasah: 'H. Ahmad Fauzi, S.Ag., M.Pd.',
  nipKepalaMadrasah: '197205121998031004',
  proktorNama: '',
  proktorNip: '',
  teknisiNama: '',
  teknisiNip: '',
  pengawasNama: '',
  pengawasNip: '',
  logo: '',
  serverIp: '192.168.1.10',
  serverPort: 3000,
  timezone: 'WIB (UTC+7)'
};

export const defaultAcademicYears: AcademicYear[] = [
  { id: 'ay-2025', tahunPelajaran: '2025/2026', statusAktif: true }
];

export const defaultSemesters: Semester[] = [
  { id: 'sem-1', semester: 'Ganjil', academicYearId: 'ay-2025', statusAktif: false },
  { id: 'sem-2', semester: 'Genap', academicYearId: 'ay-2025', statusAktif: true }
];

export const defaultClasses: ClassGroup[] = [];
export const defaultSubjects: Subject[] = [];
export const defaultTeachers: Teacher[] = [];
export const defaultStudents: Student[] = [];

export const defaultUsers: User[] = [
  {
    id: 'usr-super-admin',
    username: 'admin',
    password: '123456',
    name: 'Super Admin CBT',
    email: 'admin@madrasah.sch.id',
    role: 'super_admin',
    status: 'aktif'
  },
  {
    id: 'usr-operator-cbt',
    username: 'operator',
    password: '123456',
    name: 'Operator CBT Madrasah',
    email: 'operator@madrasah.sch.id',
    role: 'admin',
    status: 'aktif'
  }
];

export const defaultRooms: ExamRoom[] = [
  {
    id: 'room-01',
    namaRuang: 'Ruang Laboratorium Komputer 1',
    nomorRuang: 'LAB-01',
    kapasitas: 30,
    serverIp: '192.168.1.10',
    pengawasUtama: '-'
  }
];

export const defaultSessionConfigs: ExamSessionConfig[] = [
  {
    id: 'sesi-1',
    nomorSesi: 1,
    namaSesi: 'Sesi 1 (Pagi)',
    jamMulai: '07:30',
    jamSelesai: '09:30',
    keterangan: 'Sesi utama pagi hari',
    statusAktif: true
  },
  {
    id: 'sesi-2',
    nomorSesi: 2,
    namaSesi: 'Sesi 2 (Siang)',
    jamMulai: '10:00',
    jamSelesai: '12:00',
    keterangan: 'Sesi kedua siang hari',
    statusAktif: true
  }
];

export const defaultQuestionBanks: QuestionBank[] = [];
export const defaultQuestions: Question[] = [];
export const defaultExams: Exam[] = [];
export const defaultExamSessions: Record<string, ExamSession> = {};
export const defaultExamResults: ExamResult[] = [];
export const defaultActivityLogs: ActivityLog[] = [];
export const defaultBackups: BackupItem[] = [];
