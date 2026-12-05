import * as XLSX from 'xlsx';
import { Student, Teacher, Question, Exam, ExamResult, QuestionOption, KisiKisi, Subject, User, MadrasahProfile } from '../types';
import type { StudentAttendanceInfo } from './attendanceHelper';
import type { StudentAllSubjectsRecap } from './studentRecapHelper';
import { stripQuestionFormatting } from './questionFormatHelper';

export function exportStudentsToExcel(students: Student[], filename = 'Data_Siswa_CBT.xlsx') {
  const data = students.map((s, idx) => ({
    No: idx + 1,
    NIS: s.nis,
    NISN: s.nisn,
    'Nama Lengkap': s.nama,
    'Jenis Kelamin': s.jenisKelamin,
    'Tempat Lahir': s.tempatLahir,
    'Tanggal Lahir': s.tanggalLahir,
    Kelas: s.namaKelas,
    'Nomor Peserta': s.nomorPeserta,
    Ruang: s.ruangId || 'LAB-01',
    Sesi: s.sesi || 1,
    Username: s.username,
    Password: s.password || '123456',
    Status: s.status
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Siswa');
  XLSX.writeFile(workbook, filename);
}

export function exportTeachersToExcel(teachers: Teacher[], filename = 'Data_Guru_CBT.xlsx') {
  const data = teachers.map((t, idx) => ({
    No: idx + 1,
    NIP: t.nip,
    NUPTK: t.nuptk,
    'Nama Lengkap': t.nama,
    'Jenis Kelamin': t.jenisKelamin,
    'Mata Pelajaran': t.mapelUtama,
    Email: t.email,
    'No HP': t.nomorHp,
    Username: t.username,
    Password: t.password || '123456',
    Status: t.status
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Guru');
  XLSX.writeFile(workbook, filename);
}

export function exportQuestionsToExcel(questions: Question[], subjectName: string, filename = 'Bank_Soal_CBT.xlsx') {
  const data = questions.map((q, idx) => {
    let optA = '', optB = '', optC = '', optD = '', optE = '', kunci = '';
    if (q.tipe === 'benar_salah' && q.trueFalseStatements && q.trueFalseStatements.length > 0) {
      optA = q.trueFalseStatements[0]?.statement || '';
      optB = q.trueFalseStatements[1]?.statement || '';
      optC = q.trueFalseStatements[2]?.statement || '';
      optD = q.trueFalseStatements[3]?.statement || '';
      optE = q.trueFalseStatements[4]?.statement || '';
      kunci = q.trueFalseStatements
        .slice(0, 5)
        .map(s => (s.correctValue ? 'BENAR' : 'SALAH'))
        .join(', ');
    } else if (q.tipe === 'menjodohkan' && q.matchingPairs && q.matchingPairs.length > 0) {
      const pairs = q.matchingPairs.slice(0, 5);
      optA = pairs[0] ? `${pairs[0].premise} => ${pairs[0].match}` : '';
      optB = pairs[1] ? `${pairs[1].premise} => ${pairs[1].match}` : '';
      optC = pairs[2] ? `${pairs[2].premise} => ${pairs[2].match}` : '';
      optD = pairs[3] ? `${pairs[3].premise} => ${pairs[3].match}` : '';
      optE = pairs[4] ? `${pairs[4].premise} => ${pairs[4].match}` : '';
      kunci = pairs.map((p, pIdx) => `${pIdx + 1}=>${p.match}`).join(' | ');
    } else if (q.options) {
      optA = q.options.find(o => o.id === 'A')?.text || '';
      optB = q.options.find(o => o.id === 'B')?.text || '';
      optC = q.options.find(o => o.id === 'C')?.text || '';
      optD = q.options.find(o => o.id === 'D')?.text || '';
      optE = q.options.find(o => o.id === 'E')?.text || '';
      const correctOpts = q.options.filter(o => o.isCorrect).map(o => o.id);
      kunci = correctOpts.join(',');
    } else if (q.kunciJawabanSingkat) {
      kunci = q.kunciJawabanSingkat.join(' | ');
    }

    return {
      'No Urut': idx + 1,
      'Tipe Soal': q.tipe,
      Pertanyaan: q.pertanyaan,
      'Rumus / LaTeX': q.rumusMath || '',
      'Opsi A': optA,
      'Opsi B': optB,
      'Opsi C': optC,
      'Opsi D': optD,
      'Opsi E': optE,
      'Kunci Jawaban': kunci,
      Bobot: q.bobot,
      'Tingkat Kesulitan': q.tingkatKesulitan,
      Materi: q.materi || '',
      Kompetensi: q.kompetensi || ''
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Bank Soal');
  XLSX.writeFile(workbook, filename);
}

export function exportResultsToExcel(results: ExamResult[], examName: string, classLabel?: string) {
  const data = results.map((r, idx) => ({
    No: idx + 1,
    NISN: r.nisn,
    'Nama Siswa': r.studentName,
    Kelas: r.namaKelas,
    'Ruang Ujian': r.roomName,
    'Mulai Ujian': r.startedAt,
    'Selesai Ujian': r.finishedAt,
    'Durasi (Menit)': r.durasiPengerjaanMenit,
    'Jumlah Soal': r.totalSoal,
    'Jawaban Benar': r.benarCount,
    'Jawaban Salah': r.salahCount,
    'Nilai PG': r.nilaiObjektif,
    'Nilai Essay': r.nilaiEssay,
    'Nilai Akhir': r.nilaiAkhir,
    KKM: r.kkm,
    'Status Kelulusan': r.statusLulus
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Hasil Ujian');
  const safeExam = examName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Ujian';
  const safeClass =
    classLabel && classLabel.trim()
      ? '_' + classLabel.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '')
      : '';
  XLSX.writeFile(workbook, `Hasil_Ujian_${safeExam}${safeClass}.xlsx`);
}

export function exportDaftarHadirToExcel(params: {
  exam: Exam;
  students: Student[];
  madrasah: MadrasahProfile;
  sesiLabel: string;
  classLabel: string;
  roomLabel: string;
  pengawasName: string;
  tahunPelajaran?: string;
  semester?: string;
  attendanceMap?: Record<string, StudentAttendanceInfo>;
}) {
  const {
    exam,
    students,
    madrasah,
    sesiLabel,
    classLabel,
    roomLabel,
    pengawasName,
    tahunPelajaran,
    semester,
    attendanceMap = {}
  } = params;

  let hadirCount = 0;
  for (const st of students) {
    if (attendanceMap[st.id]?.isPresent) hadirCount += 1;
  }
  const tidakHadirCount = Math.max(0, students.length - hadirCount);

  const headerRows: (string | number)[][] = [
    ['DAFTAR HADIR & ABSENSI PESERTA UJIAN CBT'],
    [madrasah.namaMadrasah.toUpperCase()],
    [
      'Mata Ujian',
      `${exam.namaUjian} (${exam.subjectName})`,
      '',
      'Tahun Pelajaran',
      `${tahunPelajaran || '-'} (${semester || '-'})`
    ],
    [
      'Tanggal Ujian',
      exam.tanggalMulai,
      '',
      'Sesi / Kelas',
      `${sesiLabel} / ${classLabel}`
    ],
    [
      'Ruang Ujian',
      roomLabel,
      '',
      'Pengawas Ruang',
      pengawasName || '-'
    ],
    [],
    [
      'No',
      'No. Peserta',
      'NIS',
      'NISN',
      'Nama Lengkap Peserta',
      'L/P',
      'Kelas',
      'Ruang',
      'Sesi',
      'Status Kehadiran',
      'Riwayat Login',
      'IP Siswa (LAN)',
      'Tanda Tangan / Paraf',
      'Keterangan'
    ]
  ];

  const dataRows = students.map((st, idx) => {
    const info = attendanceMap[st.id];
    return [
      idx + 1,
      st.nomorPeserta || '-',
      st.nis || '-',
      st.nisn || '-',
      st.nama,
      st.jenisKelamin || '-',
      st.namaKelas || '-',
      st.ruangId || '-',
      `Sesi ${st.sesi || 1}`,
      info ? info.status : 'Tidak Hadir',
      info?.isPresent ? info.loginDateTime : '-',
      info?.isPresent ? info.lanIp : '-',
      idx % 2 === 0 ? `${idx + 1}.` : `       ${idx + 1}.`,
      info ? info.activityLabel : 'Belum Login'
    ];
  });

  const footerRows: (string | number)[][] = [
    [],
    [
      'Rekapitulasi Kehadiran (Riwayat Login)',
      `Total Terdaftar: ${students.length} Peserta`,
      '',
      `Hadir: ${hadirCount}`,
      `Tidak Hadir: ${tidakHadirCount}`
    ],
    [],
    ['', '', '', '', '', '', '', '', '', `${madrasah.kabupaten || 'Madrasah'}, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`],
    ['', '', '', '', '', '', '', '', '', 'Pengawas Ruang,'],
    [],
    [],
    ['', '', '', '', '', '', '', '', '', pengawasName || '_______________________']
  ];

  const sheetData = [...headerRows, ...dataRows, ...footerRows];
  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);

  worksheet['!cols'] = [
    { wch: 5 },  // No
    { wch: 16 }, // No. Peserta
    { wch: 13 }, // NIS
    { wch: 14 }, // NISN
    { wch: 28 }, // Nama
    { wch: 5 },  // L/P
    { wch: 12 }, // Kelas
    { wch: 11 }, // Ruang
    { wch: 9 },  // Sesi
    { wch: 16 }, // Status Kehadiran
    { wch: 20 }, // Riwayat Login
    { wch: 17 }, // IP Siswa (LAN)
    { wch: 20 }, // Tanda Tangan
    { wch: 24 }  // Keterangan
  ];

  worksheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 13 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 13 } }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Daftar Hadir');

  const safeExam = (exam.kodeUjian || 'UJIAN').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeSesi = sesiLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeClass = classLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(workbook, `Daftar_Hadir_${safeExam}_${safeSesi}_${safeClass}.xlsx`);
}

// Generate Templates for download
export function downloadStudentTemplate() {
  const sampleData = [
    {
      NIS: '232407010',
      NISN: '0098765440',
      Nama: 'Zaidan Al-Ayyubi',
      'Jenis Kelamin': 'L',
      'Tempat Lahir': 'Bandung',
      'Tanggal Lahir': '2011-05-10',
      Kelas: 'IX-A',
      'Nomor Peserta': '02-001-030-8',
      Ruang: 'LAB-01',
      Sesi: 1,
      Username: 'siswa06',
      Password: 'password123',
      Status: 'aktif'
    },
    {
      NIS: '232407011',
      NISN: '0098765441',
      Nama: 'Khadijah Az-Zahra',
      'Jenis Kelamin': 'P',
      'Tempat Lahir': 'Cimahi',
      'Tanggal Lahir': '2011-09-15',
      Kelas: 'IX-A',
      'Nomor Peserta': '02-001-031-7',
      Ruang: 'LAB-01',
      Sesi: 2,
      Username: 'siswa07',
      Password: 'password123',
      Status: 'aktif'
    }
  ];

  const ws = XLSX.utils.json_to_sheet(sampleData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Siswa');
  XLSX.writeFile(wb, 'Template_Import_Siswa_CBT.xlsx');
}

export function downloadTeacherTemplate() {
  const sampleData = [
    {
      NIP: '198501012010011005',
      NUPTK: '1234567890123456',
      Nama: 'Drs. H. Syarifudin',
      'Jenis Kelamin': 'L',
      'Tempat Lahir': 'Bandung',
      'Tanggal Lahir': '1985-01-01',
      'Mata Pelajaran': 'Bahasa Arab Madrasah',
      Email: 'syarifudin@mtsn1.sch.id',
      'No HP': '081234567899',
      Username: 'guru.syarif',
      Password: 'password123'
    }
  ];

  const ws = XLSX.utils.json_to_sheet(sampleData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Guru');
  XLSX.writeFile(wb, 'Template_Import_Guru_CBT.xlsx');
}

export function downloadQuestionTemplate() {
  const sampleData = [
    {
      'Tipe Soal': 'pilihan_ganda',
      Pertanyaan: 'Berapakah hasil dari 25 x 4 + 50?',
      'Rumus / LaTeX': '25 \\times 4 + 50 = 150',
      'Opsi A': '150',
      'Opsi B': '100',
      'Opsi C': '200',
      'Opsi D': '125',
      'Opsi E': '175',
      'Kunci Jawaban': 'A',
      Bobot: 10,
      'Tingkat Kesulitan': 'Mudah',
      Materi: 'Operasi Bilangan',
      Kompetensi: 'Hitung aritmatika dasar'
    },
    {
      'Tipe Soal': 'pilihan_ganda_kompleks',
      Pertanyaan: 'Manakah bilangan prima berikut?',
      'Rumus / LaTeX': '',
      'Opsi A': '2',
      'Opsi B': '3',
      'Opsi C': '4',
      'Opsi D': '5',
      'Opsi E': '6',
      'Kunci Jawaban': 'A,B,D',
      Bobot: 15,
      'Tingkat Kesulitan': 'Sedang',
      Materi: 'Teori Bilangan',
      Kompetensi: 'Klasifikasi bilangan'
    },
    {
      'Tipe Soal': 'benar_salah',
      Pertanyaan: 'Tentukan kebenaran (Benar/Salah) dari setiap pernyataan berikut:',
      'Rumus / LaTeX': '',
      'Opsi A': 'Jumlah sudut segitiga adalah 180 derajat.',
      'Opsi B': 'Bilangan 9 merupakan bilangan prima.',
      'Opsi C': 'Segi empat memiliki 4 sisi.',
      'Opsi D': '',
      'Opsi E': '',
      'Kunci Jawaban': 'BENAR,SALAH,BENAR',
      Bobot: 15,
      'Tingkat Kesulitan': 'Mudah',
      Materi: 'Geometri Dasar',
      Kompetensi: 'Mengidentifikasi kebenaran pernyataan'
    },
    {
      'Tipe Soal': 'menjodohkan',
      Pertanyaan: 'Pasangkan bangun ruang berikut dengan rumus volumenya secara tepat!',
      'Rumus / LaTeX': '',
      'Opsi A': 'Kubus rusuk s => s^3',
      'Opsi B': 'Tabung jari-jari r, tinggi t => \\pi r^2 t',
      'Opsi C': 'Kerucut jari-jari r, tinggi t => 1/3 \\pi r^2 t',
      'Opsi D': '',
      'Opsi E': '',
      'Kunci Jawaban': '1=>s^3 | 2=>\\pi r^2 t | 3=>1/3 \\pi r^2 t',
      Bobot: 15,
      'Tingkat Kesulitan': 'Sedang',
      Materi: 'Bangun Ruang',
      Kompetensi: 'Memasangkan bangun ruang dengan rumus volumenya'
    }
  ];

  const ws = XLSX.utils.json_to_sheet(sampleData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Soal');
  XLSX.writeFile(wb, 'Template_Import_Soal_CBT.xlsx');
}

// Convert Excel serial date number or common date strings to YYYY-MM-DD
export function formatExcelDateValue(value: unknown, fallback = '2011-01-01'): string {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'number' && Number.isFinite(value) && value > 1000 && value < 100000) {
    // Excel epoch offset (25569 days between 1899-12-30 and 1970-01-01)
    const utcMs = Math.round((Math.floor(value) - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }
  const str = String(value).trim();
  if (!str) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return str;
}

// Parse Excel/CSV file buffer or arrayBuffer
export async function parseExcelFile<T = any>(file: File): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = readWorkbookFromInput(data, file.name);
        if (!workbook.SheetNames.length) {
          resolve([]);
          return;
        }
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        if (!worksheet) {
          resolve([]);
          return;
        }
        const jsonData = XLSX.utils.sheet_to_json<T>(worksheet, { defval: '' });
        resolve(jsonData);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
}

export interface TeacherImportValidationError {
  rowNumber: number; // 0 = file/header level, >= 2 = spreadsheet row number
  field: string;
  message: string;
}

export interface TeacherImportValidationContext {
  existingTeachers: Teacher[];
  existingUsers: User[];
  existingStudents: Student[];
  subjects: Subject[];
}

export interface TeacherImportParseResult {
  valid: boolean;
  teachers: Teacher[];
  errors: TeacherImportValidationError[];
  warnings: string[];
  detectedColumns: string[];
  totalRows: number;
}

function normalizeHeaderKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const TEACHER_NAME_KEYS = ['namalengkap', 'namaguru', 'nama'];
const TEACHER_NIP_KEYS = ['nip'];
const TEACHER_NUPTK_KEYS = ['nuptk'];
const TEACHER_JK_KEYS = ['jeniskelamin', 'jk', 'gender', 'kelamin'];
const TEACHER_TEMPAT_KEYS = ['tempatlahir', 'kotalahir'];
const TEACHER_TANGGAL_KEYS = ['tanggallahir', 'tgllahir'];
const TEACHER_MAPEL_KEYS = ['matapelajaran', 'matapelajarandiampu', 'mapelutama', 'mapel'];
const TEACHER_EMAIL_KEYS = ['email', 'posel'];
const TEACHER_HP_KEYS = ['nohp', 'hp', 'telepon', 'whatsapp', 'wa', 'nomorhp'];
const TEACHER_USERNAME_KEYS = ['username', 'akun', 'login'];
const TEACHER_PASSWORD_KEYS = ['password', 'katasandi', 'pass'];
const TEACHER_STATUS_KEYS = ['status'];

function readWorkbookFromInput(
  input: ArrayBuffer | Uint8Array | string,
  fileName = ''
): XLSX.WorkBook {
  const lower = fileName.toLowerCase();
  if (typeof input === 'string' || lower.endsWith('.csv')) {
    const rawText =
      typeof input === 'string'
        ? input
        : new TextDecoder('utf-8').decode(input instanceof Uint8Array ? input : new Uint8Array(input));
    const cleanText = rawText.replace(/^\uFEFF/, '');
    const firstLine = cleanText.split(/\r?\n/).find((l) => l.trim().length > 0) || '';
    const semicolonCount = (firstLine.match(/;/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const FS = semicolonCount > commaCount ? ';' : ',';
    return XLSX.read(cleanText, { type: 'string', FS });
  }
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return XLSX.read(bytes, { type: 'array' });
}

export function parseAndValidateTeacherSheet(
  input: ArrayBuffer | Uint8Array | string,
  fileName: string,
  ctx: TeacherImportValidationContext
): TeacherImportParseResult {
  const errors: TeacherImportValidationError[] = [];
  const warnings: string[] = [];

  const lowerName = fileName.toLowerCase();
  if (lowerName && !/\.(xlsx|xls|csv)$/.test(lowerName)) {
    return {
      valid: false,
      teachers: [],
      errors: [
        {
          rowNumber: 0,
          field: 'File',
          message: 'Format file tidak didukung. Gunakan file Excel (.xlsx, .xls) atau CSV (.csv).'
        }
      ],
      warnings: [],
      detectedColumns: [],
      totalRows: 0
    };
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = readWorkbookFromInput(input, fileName);
  } catch {
    return {
      valid: false,
      teachers: [],
      errors: [
        {
          rowNumber: 0,
          field: 'File',
          message: 'File tidak dapat dibaca atau rusak. Pastikan file berformat Excel (.xlsx/.xls) atau CSV valid.'
        }
      ],
      warnings: [],
      detectedColumns: [],
      totalRows: 0
    };
  }

  if (!workbook.SheetNames.length) {
    return {
      valid: false,
      teachers: [],
      errors: [{ rowNumber: 0, field: 'Sheet', message: 'File tidak memiliki worksheet yang dapat dibaca.' }],
      warnings: [],
      detectedColumns: [],
      totalRows: 0
    };
  }

  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!worksheet) {
    return {
      valid: false,
      teachers: [],
      errors: [{ rowNumber: 0, field: 'Sheet', message: 'Worksheet pertama kosong.' }],
      warnings: [],
      detectedColumns: [],
      totalRows: 0
    };
  }

  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: '' });
  if (!rawMatrix.length) {
    return {
      valid: false,
      teachers: [],
      errors: [{ rowNumber: 0, field: 'Header', message: 'File kosong dan tidak memiliki baris header template guru.' }],
      warnings: [],
      detectedColumns: [],
      totalRows: 0
    };
  }

  const headerRowRaw = (rawMatrix[0] || []).map((cell) => String(cell ?? '').trim());
  const detectedColumns = headerRowRaw.filter(Boolean);
  const normalizedHeaders = detectedColumns.map(normalizeHeaderKey);
  const headerSet = new Set(normalizedHeaders);

  const hasAny = (candidates: string[]) => candidates.some((c) => headerSet.has(c));

  // Detect wrong templates (Student / Question Bank)
  const looksLikeStudentTemplate =
    hasAny(['nis', 'nisn', 'nomorpeserta', 'kelas', 'namakelas', 'ruang']) &&
    !hasAny([...TEACHER_NIP_KEYS, ...TEACHER_NUPTK_KEYS, ...TEACHER_MAPEL_KEYS]);
  if (looksLikeStudentTemplate) {
    return {
      valid: false,
      teachers: [],
      errors: [
        {
          rowNumber: 0,
          field: 'Template',
          message:
            'File ini terdeteksi sebagai template Data Siswa (mengandung kolom NIS/NISN/Kelas). Silakan gunakan template Data Guru.'
        }
      ],
      warnings: [],
      detectedColumns,
      totalRows: 0
    };
  }

  const looksLikeQuestionTemplate = hasAny(['tipesoal', 'pertanyaan', 'kuncijawaban', 'opsia']);
  if (looksLikeQuestionTemplate) {
    return {
      valid: false,
      teachers: [],
      errors: [
        {
          rowNumber: 0,
          field: 'Template',
          message:
            'File ini terdeteksi sebagai template Bank Soal, bukan template Data Guru Pengampu Mapel.'
        }
      ],
      warnings: [],
      detectedColumns,
      totalRows: 0
    };
  }

  // Required header columns check
  if (!hasAny(TEACHER_NAME_KEYS)) {
    errors.push({
      rowNumber: 0,
      field: 'Header Kolom',
      message: "Kolom wajib 'Nama' atau 'Nama Lengkap' tidak ditemukan pada baris header."
    });
  }
  if (!hasAny(TEACHER_USERNAME_KEYS)) {
    errors.push({
      rowNumber: 0,
      field: 'Header Kolom',
      message: "Kolom wajib 'Username' tidak ditemukan pada baris header."
    });
  }
  if (!hasAny([...TEACHER_NIP_KEYS, ...TEACHER_NUPTK_KEYS, ...TEACHER_MAPEL_KEYS])) {
    errors.push({
      rowNumber: 0,
      field: 'Header Kolom',
      message:
        "Template harus memiliki minimal kolom identitas guru ('NIP', 'NUPTK', atau 'Mata Pelajaran'). Unduh template resmi agar struktur kolom sesuai."
    });
  }

  if (errors.length > 0) {
    return {
      valid: false,
      teachers: [],
      errors,
      warnings,
      detectedColumns,
      totalRows: Math.max(0, rawMatrix.length - 1)
    };
  }

  const dataRows = rawMatrix.slice(1);
  const nonEmptyEntries = dataRows
    .map((cells, idx) => ({ cells, rowNumber: idx + 2 }))
    .filter(({ cells }) => cells.some((c) => String(c ?? '').trim() !== ''));

  if (nonEmptyEntries.length === 0) {
    return {
      valid: false,
      teachers: [],
      errors: [
        {
          rowNumber: 0,
          field: 'Data',
          message: 'Header template sesuai, tetapi belum ada baris data guru yang diisi.'
        }
      ],
      warnings: [],
      detectedColumns,
      totalRows: 0
    };
  }

  // Map header column indices cleanly so duplicate/trimmed headers resolve reliably
  const colIndexByNormKey = new Map<string, number>();
  headerRowRaw.forEach((colName, idx) => {
    const norm = normalizeHeaderKey(colName);
    if (norm && !colIndexByNormKey.has(norm)) {
      colIndexByNormKey.set(norm, idx);
    }
  });

  const getCellByKeys = (cells: unknown[], keys: string[]): unknown => {
    for (const k of keys) {
      const idx = colIndexByNormKey.get(k);
      if (idx !== undefined && idx < cells.length) {
        const val = cells[idx];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          return val;
        }
      }
    }
    return '';
  };

  const existingUsernames = new Set<string>([
    ...ctx.existingUsers.map((u) => (u.username || '').trim().toLowerCase()),
    ...ctx.existingTeachers.map((t) => (t.username || '').trim().toLowerCase()),
    ...ctx.existingStudents.map((s) => (s.username || '').trim().toLowerCase())
  ]);
  const existingNips = new Map<string, string>();
  ctx.existingTeachers.forEach((t) => {
    const cleanNip = (t.nip || '').trim();
    if (cleanNip && cleanNip !== '-') {
      existingNips.set(cleanNip, t.nama);
    }
  });

  const seenFileUsernames = new Map<string, number>();
  const seenFileNips = new Map<string, number>();
  const batchTs = Date.now();
  const parsedTeachers: Teacher[] = [];
  let defaultPasswordCount = 0;
  let defaultMapelCount = 0;

  nonEmptyEntries.forEach(({ cells, rowNumber }, idx) => {
    const rawNama = String(getCellByKeys(cells, TEACHER_NAME_KEYS) ?? '').trim();
    const rawNip = String(getCellByKeys(cells, TEACHER_NIP_KEYS) ?? '').trim();
    const rawNuptk = String(getCellByKeys(cells, TEACHER_NUPTK_KEYS) ?? '').trim();
    const rawJk = String(getCellByKeys(cells, TEACHER_JK_KEYS) ?? '').trim();
    const rawTempat = String(getCellByKeys(cells, TEACHER_TEMPAT_KEYS) ?? '').trim();
    const rawTanggal = getCellByKeys(cells, TEACHER_TANGGAL_KEYS);
    const rawMapel = String(getCellByKeys(cells, TEACHER_MAPEL_KEYS) ?? '').trim();
    const rawEmail = String(getCellByKeys(cells, TEACHER_EMAIL_KEYS) ?? '').trim();
    const rawHp = String(getCellByKeys(cells, TEACHER_HP_KEYS) ?? '').trim();
    const rawUsername = String(getCellByKeys(cells, TEACHER_USERNAME_KEYS) ?? '').trim();
    const rawPassword = String(getCellByKeys(cells, TEACHER_PASSWORD_KEYS) ?? '').trim();
    const rawStatus = String(getCellByKeys(cells, TEACHER_STATUS_KEYS) ?? '').trim();

    let rowHasError = false;

    // 1. Nama validation
    if (!rawNama || rawNama.length < 2) {
      errors.push({
        rowNumber,
        field: 'Nama',
        message: 'Nama guru wajib diisi (minimal 2 karakter).'
      });
      rowHasError = true;
    }

    // 2. Jenis Kelamin validation
    let jenisKelamin: 'L' | 'P' = 'L';
    if (rawJk) {
      const jkUpper = rawJk.toUpperCase();
      if (
        jkUpper === 'L' ||
        jkUpper === 'LK' ||
        jkUpper === 'M' ||
        jkUpper.startsWith('LAKI') ||
        jkUpper === 'PRIA'
      ) {
        jenisKelamin = 'L';
      } else if (
        jkUpper === 'P' ||
        jkUpper === 'PR' ||
        jkUpper === 'F' ||
        jkUpper.startsWith('PEREMPUAN') ||
        jkUpper.startsWith('WANITA')
      ) {
        jenisKelamin = 'P';
      } else {
        errors.push({
          rowNumber,
          field: 'Jenis Kelamin',
          message: `Nilai '${rawJk}' tidak valid. Gunakan 'L' atau 'P'.`
        });
        rowHasError = true;
      }
    }

    // 3. Username validation
    const usernameLower = rawUsername.toLowerCase();
    if (!rawUsername) {
      errors.push({
        rowNumber,
        field: 'Username',
        message: 'Username wajib diisi untuk login akun guru.'
      });
      rowHasError = true;
    } else if (/\s/.test(rawUsername)) {
      errors.push({
        rowNumber,
        field: 'Username',
        message: `Username '${rawUsername}' tidak boleh mengandung spasi.`
      });
      rowHasError = true;
    } else if (rawUsername.length < 3 || !/^[a-zA-Z0-9._-]+$/.test(rawUsername)) {
      errors.push({
        rowNumber,
        field: 'Username',
        message: `Username '${rawUsername}' minimal 3 karakter dan hanya boleh huruf, angka, titik (.), garis bawah (_), atau strip (-).`
      });
      rowHasError = true;
    } else if (seenFileUsernames.has(usernameLower)) {
      errors.push({
        rowNumber,
        field: 'Username',
        message: `Username '${rawUsername}' duplikat dengan baris ${seenFileUsernames.get(usernameLower)} di dalam file ini.`
      });
      rowHasError = true;
    } else if (existingUsernames.has(usernameLower)) {
      errors.push({
        rowNumber,
        field: 'Username',
        message: `Username '${rawUsername}' sudah terdaftar di sistem. Gunakan username lain.`
      });
      rowHasError = true;
    } else {
      seenFileUsernames.set(usernameLower, rowNumber);
    }

    // 4. NIP duplicate check (when explicitly provided and non-trivial)
    if (rawNip && rawNip !== '-') {
      if (seenFileNips.has(rawNip)) {
        errors.push({
          rowNumber,
          field: 'NIP',
          message: `NIP '${rawNip}' duplikat dengan baris ${seenFileNips.get(rawNip)} di dalam file ini.`
        });
        rowHasError = true;
      } else if (existingNips.has(rawNip)) {
        errors.push({
          rowNumber,
          field: 'NIP',
          message: `NIP '${rawNip}' sudah terdaftar atas nama ${existingNips.get(rawNip)}.`
        });
        rowHasError = true;
      } else {
        seenFileNips.set(rawNip, rowNumber);
      }
    }

    // 5. Email validation
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      errors.push({
        rowNumber,
        field: 'Email',
        message: `Format email '${rawEmail}' tidak valid.`
      });
      rowHasError = true;
    }

    // 6. No HP validation
    if (rawHp) {
      const digitsOnly = rawHp.replace(/\D/g, '');
      if (digitsOnly.length < 7 || digitsOnly.length > 16 || /[^0-9+\-()\s.]/.test(rawHp)) {
        errors.push({
          rowNumber,
          field: 'No HP',
          message: `Nomor HP '${rawHp}' tidak valid (gunakan 7-16 digit angka).`
        });
        rowHasError = true;
      }
    }

    // 7. Password validation
    let finalPassword = rawPassword;
    if (!finalPassword) {
      finalPassword = '123456';
      defaultPasswordCount += 1;
    } else if (finalPassword.length < 4) {
      errors.push({
        rowNumber,
        field: 'Password',
        message: 'Password minimal 4 karakter.'
      });
      rowHasError = true;
    }

    // 8. Tanggal Lahir validation
    const tanggalLahir = formatExcelDateValue(rawTanggal, '1985-01-01');
    if (rawTanggal !== '' && rawTanggal !== null && rawTanggal !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalLahir)) {
        errors.push({
          rowNumber,
          field: 'Tanggal Lahir',
          message: `Format tanggal lahir '${String(rawTanggal)}' tidak valid. Gunakan format YYYY-MM-DD (mis. 1985-01-01).`
        });
        rowHasError = true;
      }
    }

    // 9. Status validation
    let status: 'aktif' | 'nonaktif' = 'aktif';
    if (rawStatus) {
      const stLower = rawStatus.toLowerCase();
      if (stLower === 'aktif' || stLower === 'active') {
        status = 'aktif';
      } else if (stLower === 'nonaktif' || stLower === 'tidak aktif' || stLower === 'inactive') {
        status = 'nonaktif';
      } else {
        errors.push({
          rowNumber,
          field: 'Status',
          message: `Status '${rawStatus}' tidak valid. Gunakan 'aktif' atau 'nonaktif'.`
        });
        rowHasError = true;
      }
    }

    // 10. Mata Pelajaran matching
    const matchedSubject = rawMapel
      ? ctx.subjects.find(
          (s) =>
            s.namaMataPelajaran.toLowerCase() === rawMapel.toLowerCase() ||
            s.kode.toLowerCase() === rawMapel.toLowerCase()
        )
      : undefined;
    if (!rawMapel) {
      defaultMapelCount += 1;
    }
    const mapelUtama =
      matchedSubject?.namaMataPelajaran ||
      rawMapel ||
      ctx.subjects.find((s) => s.status !== 'nonaktif')?.namaMataPelajaran ||
      ctx.subjects[0]?.namaMataPelajaran ||
      'Matematika';

    if (!rowHasError) {
      const teacherId = `tch-imp-${batchTs}-${idx}`;
      parsedTeachers.push({
        id: teacherId,
        userId: `usr-${teacherId}`,
        nip: rawNip || `19850101${String(batchTs).slice(-6)}${String(idx + 1).padStart(4, '0')}`,
        nuptk: rawNuptk || `123456789${String(batchTs).slice(-4)}${String(idx + 1).padStart(3, '0')}`,
        nama: rawNama,
        jenisKelamin,
        tempatLahir: rawTempat || 'Bandung',
        tanggalLahir,
        email: rawEmail || `${rawUsername}@mtsn1.sch.id`,
        nomorHp: rawHp || '081234567890',
        mapelUtama,
        username: rawUsername,
        password: finalPassword,
        status
      });
    }
  });

  if (defaultPasswordCount > 0) {
    warnings.push(
      `${defaultPasswordCount} baris tidak mengisi kolom Password sehingga menggunakan password default '123456'.`
    );
  }
  if (defaultMapelCount > 0) {
    warnings.push(
      `${defaultMapelCount} baris tidak mengisi Mata Pelajaran sehingga diisi otomatis '${ctx.subjects[0]?.namaMataPelajaran || 'Matematika'}'.`
    );
  }

  return {
    valid: errors.length === 0 && parsedTeachers.length > 0,
    teachers: errors.length === 0 ? parsedTeachers : [],
    errors,
    warnings,
    detectedColumns,
    totalRows: nonEmptyEntries.length
  };
}

export async function parseAndValidateTeacherFile(
  file: File,
  ctx: TeacherImportValidationContext
): Promise<TeacherImportParseResult> {
  if (file.size === 0) {
    return {
      valid: false,
      teachers: [],
      errors: [{ rowNumber: 0, field: 'File', message: 'File yang dipilih kosong (0 byte).' }],
      warnings: [],
      detectedColumns: [],
      totalRows: 0
    };
  }
  if (file.name.toLowerCase().endsWith('.csv')) {
    const text = await file.text();
    return parseAndValidateTeacherSheet(text, file.name, ctx);
  }
  const buffer = await file.arrayBuffer();
  return parseAndValidateTeacherSheet(buffer, file.name, ctx);
}

export function exportKisiKisiToExcel(kisiKisi: KisiKisi) {
  const headerRows = [
    { 'No': 'KISI-KISI PENULISAN SOAL MADRASAH' },
    { 'No': 'Judul', 'No. Soal': kisiKisi.judulKisi },
    { 'No': 'Mata Pelajaran', 'No. Soal': kisiKisi.subjectName },
    { 'No': 'Kelas / Jenjang', 'No. Soal': `Kelas ${kisiKisi.tingkat} (${kisiKisi.jenjang})` },
    { 'No': 'Tahun / Semester', 'No. Soal': `${kisiKisi.tahunPelajaran} / ${kisiKisi.semester}` },
    { 'No': 'Kurikulum', 'No. Soal': kisiKisi.kurikulum },
    { 'No': 'Penyusun', 'No. Soal': kisiKisi.penyusun },
    {}
  ];

  const dataRows = kisiKisi.items.map((item, idx) => ({
    'No': idx + 1,
    'No. Soal': item.nomorSoal,
    'Kompetensi / Capaian Pembelajaran': item.kompetensiDasar,
    'Materi Pokok': item.materiPokok,
    'Indikator Soal': item.indikatorSoal,
    'Level Kognitif': item.levelKognitif,
    'Bentuk Soal': item.bentukSoal,
    'Tingkat Kesulitan': item.tingkatKesulitan,
    'Bobot': item.bobot
  }));

  const worksheet = XLSX.utils.json_to_sheet(headerRows, { skipHeader: true });
  XLSX.utils.sheet_add_json(worksheet, dataRows, { origin: 'A10' });
  worksheet['!cols'] = [
    { wch: 6 },
    { wch: 10 },
    { wch: 36 },
    { wch: 24 },
    { wch: 48 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 10 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Kisi-Kisi Soal');
  const safeName = kisiKisi.subjectName.replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(workbook, `Kisi_Kisi_${safeName}_Kelas_${kisiKisi.tingkat}.xlsx`);
}

// ==================== SUPER ADMIN: IMPORT JAWABAN SISWA ====================

export interface StudentAnswerImportError {
  rowNumber: number; // 0 = file/header level, >= 2 = spreadsheet row
  field: string;
  message: string;
}

export interface ParsedStudentAnswerRow {
  rowNumber: number;
  studentId: string;
  nisn: string;
  nis: string;
  nomorPeserta: string;
  username: string;
  nama: string;
  namaKelas: string;
  answeredCount: number;
  answersByNumber: Record<number, unknown>;
}

export interface StudentAnswerImportParseResult {
  valid: boolean;
  rows: ParsedStudentAnswerRow[];
  errors: StudentAnswerImportError[];
  warnings: string[];
  detectedQuestionColumns: number[];
  totalRows: number;
}

function getEffectiveExamQuestions(exam: Exam, bankQuestions: Question[]): Question[] {
  const sorted = [...bankQuestions]
    .filter((q) => q.bankId === exam.bankId)
    .sort((a, b) => a.nomorUrut - b.nomorUrut);
  if (exam.jumlahSoal && exam.jumlahSoal > 0 && exam.jumlahSoal < sorted.length) {
    return sorted.slice(0, exam.jumlahSoal);
  }
  return sorted;
}

function getAnswerFormatHint(q: Question): { format: string; example: string } {
  switch (q.tipe) {
    case 'pilihan_ganda':
      return {
        format: 'Huruf Opsi Tunggal (A / B / C / D / E)',
        example: q.options?.[0]?.id || 'A'
      };
    case 'pilihan_ganda_kompleks':
      return {
        format: 'Daftar Huruf Opsi dipisah koma (mis. A,C atau A,B,D)',
        example: 'A,C'
      };
    case 'benar_salah': {
      const count = q.trueFalseStatements?.length || 3;
      const sample = Array.from({ length: count }, (_, idx) => (idx % 2 === 0 ? 'B' : 'S')).join(',');
      return {
        format: `Urutan B/S atau BENAR/SALAH dipisah koma (${count} pernyataan)`,
        example: sample
      };
    }
    case 'menjodohkan': {
      const count = q.matchingPairs?.length || 2;
      const sample = (q.matchingPairs || [])
        .slice(0, 3)
        .map((p, idx) => `${idx + 1}=>${p.match}`)
        .join(' | ');
      return {
        format: `Pasangan "No=>Jawaban" dipisah tanda | (${count} pasangan)`,
        example: sample || '1=>Pasangan A | 2=>Pasangan B'
      };
    }
    case 'isian_singkat':
      return {
        format: 'Teks jawaban singkat',
        example: q.kunciJawabanSingkat?.[0] || 'Jawaban singkat'
      };
    case 'essay':
      return {
        format: 'Teks uraian / jawaban essay (dikoreksi guru/admin)',
        example: 'Penjelasan jawaban essay siswa...'
      };
  }
}

export function downloadStudentAnswersTemplate(
  exam: Exam,
  allQuestions: Question[],
  students: Student[]
) {
  const targetQuestions = getEffectiveExamQuestions(exam, allQuestions);

  // Filter students belonging to exam's target classes (if specified)
  const targetClassIds = new Set(exam.targetClassIds || []);
  const targetClassNames = new Set((exam.targetClassNames || []).map((c) => c.trim().toLowerCase()));
  const scopedStudents = students.filter((st) => {
    if (st.status !== 'aktif') return false;
    if (targetClassIds.size === 0 && targetClassNames.size === 0) return true;
    return (
      targetClassIds.has(st.classId) ||
      targetClassNames.has((st.namaKelas || '').trim().toLowerCase())
    );
  });

  const rowsToExport: Record<string, string | number>[] =
    scopedStudents.length > 0
      ? scopedStudents.map((st) => {
          const row: Record<string, string | number> = {
            NISN: st.nisn,
            NIS: st.nis,
            'Nomor Peserta': st.nomorPeserta,
            Username: st.username,
            'Nama Siswa': st.nama,
            Kelas: st.namaKelas
          };
          targetQuestions.forEach((_, idx) => {
            row[`Soal ${idx + 1}`] = '';
          });
          return row;
        })
      : [
          (() => {
            const sample: Record<string, string | number> = {
              NISN: '0098765432',
              NIS: '232407001',
              'Nomor Peserta': '02-001-001-8',
              Username: 'siswa01',
              'Nama Siswa': 'Nama Siswa Contoh',
              Kelas: exam.targetClassNames?.[0] || 'IX-A'
            };
            targetQuestions.forEach((q, idx) => {
              sample[`Soal ${idx + 1}`] = getAnswerFormatHint(q).example;
            });
            return sample;
          })()
        ];

  const wsAnswers = XLSX.utils.json_to_sheet(rowsToExport);
  wsAnswers['!cols'] = [
    { wch: 15 },
    { wch: 13 },
    { wch: 16 },
    { wch: 16 },
    { wch: 28 },
    { wch: 12 },
    ...targetQuestions.map(() => ({ wch: 16 }))
  ];

  const guideRows = targetQuestions.map((q, idx) => {
    const hint = getAnswerFormatHint(q);
    return {
      'Kolom Soal': `Soal ${idx + 1}`,
      'No Urut Bank': q.nomorUrut,
      'Tipe Soal': q.tipe.replace(/_/g, ' ').toUpperCase(),
      'Ringkasan Pertanyaan': stripQuestionFormatting(q.pertanyaan).replace(/\s+/g, ' ').slice(0, 120),
      'Format Pengisian Valid': hint.format,
      'Contoh Jawaban': hint.example,
      Bobot: q.bobot
    };
  });

  const wsGuide = XLSX.utils.json_to_sheet(
    guideRows.length > 0
      ? guideRows
      : [{ Info: 'Bank soal ujian ini belum memiliki butir soal.' }]
  );
  wsGuide['!cols'] = [
    { wch: 12 },
    { wch: 13 },
    { wch: 22 },
    { wch: 48 },
    { wch: 40 },
    { wch: 26 },
    { wch: 8 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsAnswers, 'Template Jawaban');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan Format');
  const safeName = (exam.namaUjian || 'Ujian').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  XLSX.writeFile(wb, `Template_Import_Jawaban_${safeName}.xlsx`);
}

export function parseAndValidateStudentAnswerSheet(
  input: ArrayBuffer | Uint8Array | string,
  fileName: string,
  ctx: { exam: Exam; allQuestions: Question[]; students: Student[] }
): StudentAnswerImportParseResult {
  const errors: StudentAnswerImportError[] = [];
  const warnings: string[] = [];

  const lowerName = fileName.toLowerCase();
  if (lowerName && !/\.(xlsx|xls|csv)$/.test(lowerName)) {
    return {
      valid: false,
      rows: [],
      errors: [
        {
          rowNumber: 0,
          field: 'File',
          message: 'Format file tidak didukung. Gunakan file Excel (.xlsx, .xls) atau CSV (.csv).'
        }
      ],
      warnings: [],
      detectedQuestionColumns: [],
      totalRows: 0
    };
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = readWorkbookFromInput(input, fileName);
  } catch {
    return {
      valid: false,
      rows: [],
      errors: [
        {
          rowNumber: 0,
          field: 'File',
          message: 'File tidak dapat dibaca atau rusak.'
        }
      ],
      warnings: [],
      detectedQuestionColumns: [],
      totalRows: 0
    };
  }

  if (!workbook.SheetNames.length) {
    return {
      valid: false,
      rows: [],
      errors: [{ rowNumber: 0, field: 'Sheet', message: 'File tidak memiliki worksheet.' }],
      warnings: [],
      detectedQuestionColumns: [],
      totalRows: 0
    };
  }

  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawMatrix = worksheet
    ? XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: '' })
    : [];

  if (!rawMatrix.length) {
    return {
      valid: false,
      rows: [],
      errors: [{ rowNumber: 0, field: 'Header', message: 'File kosong dan tidak memiliki baris header.' }],
      warnings: [],
      detectedQuestionColumns: [],
      totalRows: 0
    };
  }

  const headerRowRaw = (rawMatrix[0] || []).map((cell) => String(cell ?? '').trim());
  const normalizedHeaders = headerRowRaw.map((h) => normalizeHeaderKey(h));
  const headerSet = new Set(normalizedHeaders.filter(Boolean));

  // Reject wrong templates clearly
  if (
    headerSet.has('nip') ||
    headerSet.has('nuptk') ||
    headerSet.has('tipesoal') ||
    headerSet.has('pertanyaan')
  ) {
    return {
      valid: false,
      rows: [],
      errors: [
        {
          rowNumber: 0,
          field: 'Template',
          message:
            'File ini terdeteksi sebagai template Data Guru / Bank Soal, bukan template Import Jawaban Siswa.'
        }
      ],
      warnings: [],
      detectedQuestionColumns: [],
      totalRows: 0
    };
  }

  const hasIdentifierColumn = ['nisn', 'nis', 'nomorpeserta', 'nopeserta', 'username', 'namasiswa', 'namalengkap', 'nama'].some(
    (k) => headerSet.has(k)
  );
  if (!hasIdentifierColumn) {
    return {
      valid: false,
      rows: [],
      errors: [
        {
          rowNumber: 0,
          field: 'Header',
          message:
            'Header file wajib memuat minimal satu kolom identitas siswa (NISN, NIS, Nomor Peserta, Username, atau Nama Siswa).'
        }
      ],
      warnings: [],
      detectedQuestionColumns: [],
      totalRows: 0
    };
  }

  const questionColMap = new Map<number, number>(); // colIdx -> questionNumber (1-based)
  headerRowRaw.forEach((rawHeader, colIdx) => {
    const clean = rawHeader.trim();
    const match = clean.match(/^(?:soal|no\.?|nomor|q|s)?[\s_.-]*(\d+)$/i);
    if (match) {
      const qNum = Number(match[1]);
      if (Number.isInteger(qNum) && qNum >= 1 && qNum <= 500) {
        // Avoid treating standalone "No" column as a question unless prefixed or strictly numeric > 0 when not index 0 named "No"
        if (/^no\.?$/i.test(clean)) return;
        questionColMap.set(colIdx, qNum);
      }
    }
  });

  if (questionColMap.size === 0) {
    return {
      valid: false,
      rows: [],
      errors: [
        {
          rowNumber: 0,
          field: 'Kolom Soal',
          message:
            'Tidak ditemukan kolom jawaban soal (contoh: "Soal 1", "Soal 2", ..., "Soal N"). Silakan unduh template resmi.'
        }
      ],
      warnings: [],
      detectedQuestionColumns: [],
      totalRows: 0
    };
  }

  const detectedQuestionColumns = Array.from(new Set(questionColMap.values())).sort((a, b) => a - b);
  const targetQuestions = getEffectiveExamQuestions(ctx.exam, ctx.allQuestions);

  if (targetQuestions.length === 0) {
    return {
      valid: false,
      rows: [],
      errors: [
        {
          rowNumber: 0,
          field: 'Bank Soal',
          message: 'Ujian yang dipilih belum memiliki butir soal di Bank Soal.'
        }
      ],
      warnings: [],
      detectedQuestionColumns,
      totalRows: 0
    };
  }

  // Build student lookup maps
  const byNisn = new Map<string, Student>();
  const byNis = new Map<string, Student>();
  const byNoPes = new Map<string, Student>();
  const byUsername = new Map<string, Student>();
  const byName = new Map<string, Student>();

  ctx.students.forEach((st) => {
    if (st.nisn) byNisn.set(st.nisn.trim().toLowerCase(), st);
    if (st.nis) byNis.set(st.nis.trim().toLowerCase(), st);
    if (st.nomorPeserta) byNoPes.set(st.nomorPeserta.trim().toLowerCase(), st);
    if (st.username) byUsername.set(st.username.trim().toLowerCase(), st);
    if (st.nama) {
      const normName = st.nama.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!byName.has(normName)) byName.set(normName, st);
    }
  });

  // Helper to read named metadata cell
  const colIndexFor = (candidates: string[]): number =>
    normalizedHeaders.findIndex((h) => candidates.includes(h));

  const nisnCol = colIndexFor(['nisn']);
  const nisCol = colIndexFor(['nis']);
  const noPesCol = colIndexFor(['nomorpeserta', 'nopeserta']);
  const usernameCol = colIndexFor(['username', 'akun']);
  const namaCol = colIndexFor(['namasiswa', 'namalengkap', 'nama']);

  const parsedRows: ParsedStudentAnswerRow[] = [];
  const seenStudentIds = new Map<string, number>();

  const dataMatrix = rawMatrix.slice(1);
  let nonEmptyCount = 0;
  let emptyAnswerRows = 0;

  dataMatrix.forEach((rawRow, idx) => {
    const rowNumber = idx + 2;
    const cells = Array.isArray(rawRow) ? rawRow : [];
    const hasAnyValue = cells.some((c) => String(c ?? '').trim() !== '');
    if (!hasAnyValue) return;
    nonEmptyCount++;

    const getCell = (colIdx: number) => (colIdx >= 0 ? String(cells[colIdx] ?? '').trim() : '');
    const rawNisn = getCell(nisnCol);
    const rawNis = getCell(nisCol);
    const rawNoPes = getCell(noPesCol);
    const rawUsername = getCell(usernameCol);
    const rawNama = getCell(namaCol);

    const student =
      (rawNisn && byNisn.get(rawNisn.toLowerCase())) ||
      (rawNis && byNis.get(rawNis.toLowerCase())) ||
      (rawNoPes && byNoPes.get(rawNoPes.toLowerCase())) ||
      (rawUsername && byUsername.get(rawUsername.toLowerCase())) ||
      (rawNama && byName.get(rawNama.replace(/\s+/g, ' ').toLowerCase())) ||
      undefined;

    const identifierLabel = rawNisn || rawNis || rawNoPes || rawUsername || rawNama || `Baris ${rowNumber}`;

    if (!student) {
      errors.push({
        rowNumber,
        field: 'Identitas Siswa',
        message: `Siswa "${identifierLabel}" tidak ditemukan di data siswa madrasah.`
      });
      return;
    }

    if (seenStudentIds.has(student.id)) {
      errors.push({
        rowNumber,
        field: 'Duplikat',
        message: `Siswa "${student.nama}" (${student.nisn}) muncul ganda dengan baris ${seenStudentIds.get(student.id)}.`
      });
      return;
    }
    seenStudentIds.set(student.id, rowNumber);

    const answersByNumber: Record<number, unknown> = {};
    let answeredCount = 0;

    questionColMap.forEach((qNum, colIdx) => {
      const val = cells[colIdx];
      const strVal = val === null || val === undefined ? '' : String(val).trim();
      if (strVal !== '' && strVal !== '-') {
        answersByNumber[qNum] = val;
        if (qNum <= targetQuestions.length) {
          answeredCount++;
        }
      }
    });

    if (answeredCount === 0) {
      emptyAnswerRows++;
    }

    parsedRows.push({
      rowNumber,
      studentId: student.id,
      nisn: student.nisn,
      nis: student.nis,
      nomorPeserta: student.nomorPeserta,
      username: student.username,
      nama: student.nama,
      namaKelas: student.namaKelas,
      answeredCount,
      answersByNumber
    });
  });

  if (nonEmptyCount === 0) {
    errors.push({
      rowNumber: 0,
      field: 'Data',
      message: 'Tidak ada baris data siswa pada file.'
    });
  }

  if (emptyAnswerRows > 0) {
    warnings.push(
      `${emptyAnswerRows} siswa tidak memiliki jawaban terisi pada kolom Soal 1..${targetQuestions.length} (akan dihitung kosong).`
    );
  }

  if (detectedQuestionColumns.some((n) => n > targetQuestions.length)) {
    warnings.push(
      `File memiliki kolom soal melebihi jumlah soal aktif ujian (${targetQuestions.length} soal); kolom berlebih akan diabaikan.`
    );
  }

  return {
    valid: errors.length === 0 && parsedRows.length > 0,
    rows: parsedRows,
    errors,
    warnings,
    detectedQuestionColumns,
    totalRows: nonEmptyCount
  };
}

export async function parseAndValidateStudentAnswerFile(
  file: File,
  ctx: { exam: Exam; allQuestions: Question[]; students: Student[] }
): Promise<StudentAnswerImportParseResult> {
  if (file.size === 0) {
    return {
      valid: false,
      rows: [],
      errors: [{ rowNumber: 0, field: 'File', message: 'File yang dipilih kosong (0 byte).' }],
      warnings: [],
      detectedQuestionColumns: [],
      totalRows: 0
    };
  }
  if (file.name.toLowerCase().endsWith('.csv')) {
    const text = await file.text();
    return parseAndValidateStudentAnswerSheet(text, file.name, ctx);
  }
  const buffer = await file.arrayBuffer();
  return parseAndValidateStudentAnswerSheet(buffer, file.name, ctx);
}

export function exportStudentAllSubjectsToExcel(params: {
  recap: StudentAllSubjectsRecap;
  madrasah: MadrasahProfile;
  classLabel: string;
  examTypeLabel: string;
}) {
  const { recap, madrasah, classLabel, examTypeLabel } = params;
  const { subjectColumns, filteredRows, summary } = recap;

  const subjectHeaders = subjectColumns.map((col) =>
    col.kode ? `${col.name} (${col.kode})` : col.name
  );

  const headerRows: (string | number)[][] = [
    ['REKAPITULASI NILAI PER SISWA (SEMUA MATA PELAJARAN)'],
    [madrasah.namaMadrasah.toUpperCase()],
    ['Cakupan Kelas', classLabel, '', 'Jenis Ujian', examTypeLabel],
    [
      'Total Siswa',
      `${filteredRows.length} Siswa`,
      '',
      'Rata-Rata Kolektif',
      summary.collectiveAverage
    ],
    [],
    [
      'Peringkat',
      'NIS',
      'NISN',
      'Nama Siswa',
      'Kelas',
      ...subjectHeaders,
      'Mapel Dinilai',
      'Total Nilai',
      'Rata-Rata',
      'Status Ketuntasan'
    ]
  ];

  const dataRows = filteredRows.map((row) => [
    row.rank ?? '-',
    row.nis,
    row.nisn,
    row.studentName,
    row.namaKelas,
    ...subjectColumns.map((col) => {
      const val = row.cellsBySubject[col.key]?.score;
      return val !== null && val !== undefined ? val : '-';
    }),
    `${row.subjectsTaken}/${row.totalSubjects}`,
    row.subjectsTaken > 0 ? row.totalScore : '-',
    row.subjectsTaken > 0 ? row.averageScore : '-',
    row.subjectsTaken === 0
      ? 'Belum Ada Nilai'
      : row.allPassed
      ? 'Tuntas Semua'
      : `Remedial (${row.remedialCount} Mapel)`
  ]);

  const footerAvgRow: (string | number)[] = [
    '',
    '',
    '',
    'Rata-Rata Per Mata Pelajaran',
    '',
    ...subjectColumns.map((col) => {
      const avg = summary.subjectAverages[col.key];
      return avg !== null && avg !== undefined ? avg : '-';
    }),
    '',
    '',
    summary.collectiveAverage,
    `${summary.allPassedCount} Tuntas Semua`
  ];

  const wsMatrix = XLSX.utils.aoa_to_sheet([...headerRows, ...dataRows, [], footerAvgRow]);
  const totalCols = 9 + subjectColumns.length;
  wsMatrix['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(5, totalCols - 1) } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(5, totalCols - 1) } }
  ];
  wsMatrix['!cols'] = [
    { wch: 10 },
    { wch: 13 },
    { wch: 14 },
    { wch: 28 },
    { wch: 12 },
    ...subjectColumns.map((c) => ({ wch: Math.max(14, Math.min(24, c.name.length + 4)) })),
    { wch: 13 },
    { wch: 12 },
    { wch: 12 },
    { wch: 20 }
  ];

  // Sheet 2: Rincian Nilai Per Ujian per Siswa
  const detailRows: Record<string, string | number>[] = [];
  filteredRows.forEach((row) => {
    row.allResults.forEach((res) => {
      detailRows.push({
        NISN: row.nisn,
        'Nama Siswa': row.studentName,
        Kelas: row.namaKelas,
        'Mata Pelajaran': res.subjectName,
        'Nama Ujian': res.examName,
        'Nilai PG': res.nilaiObjektif,
        'Nilai Essay': res.nilaiEssay,
        'Nilai Akhir': res.nilaiAkhir,
        KKM: res.kkm,
        Status: res.statusLulus,
        'Waktu Selesai': res.finishedAt
      });
    });
  });

  const wsDetail = XLSX.utils.json_to_sheet(
    detailRows.length > 0
      ? detailRows
      : [{ Info: 'Belum ada hasil ujian yang tersimpan pada filter terpilih.' }]
  );
  wsDetail['!cols'] = [
    { wch: 14 },
    { wch: 26 },
    { wch: 12 },
    { wch: 24 },
    { wch: 28 },
    { wch: 10 },
    { wch: 11 },
    { wch: 11 },
    { wch: 8 },
    { wch: 14 },
    { wch: 20 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Rekap Semua Mapel');
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Rincian Nilai');

  const safeClass = classLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Semua_Kelas';
  const safeType = examTypeLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Semua_Ujian';
  XLSX.writeFile(wb, `Rekap_Nilai_Per_Siswa_${safeClass}_${safeType}.xlsx`);
}
