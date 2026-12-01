import type { QuestionType, StudentAnswer } from '../types';

export interface ValidatedEmergencyBackupPayload {
  app: 'CBT_MADRASAH_OFFLINE_BACKUP';
  version: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  nisn: string;
  namaKelas: string;
  examId: string;
  tokenUsed: string;
  exportedAt: string;
  totalQuestions: number;
  answers: Record<string, StudentAnswer>;
  integrityChecksum: string;
}

export interface EmergencySchemaValidationResult {
  valid: boolean;
  schemaValid: boolean;
  checksumStatus: 'valid' | 'mismatch' | 'missing';
  errors: string[];
  warnings: string[];
  payload?: ValidatedEmergencyBackupPayload;
  summary: {
    sessionId: string;
    studentId: string;
    studentName: string;
    nisn: string;
    namaKelas: string;
    examId: string;
    tokenUsed: string;
    exportedAt: string;
    totalQuestions: number;
    answeredCount: number;
    totalAnswerEntries: number;
    version: string;
    integrityChecksum?: string;
  };
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_QUESTION_TYPES = new Set<QuestionType>([
  'pilihan_ganda',
  'pilihan_ganda_kompleks',
  'benar_salah',
  'menjodohkan',
  'isian_singkat',
  'essay'
]);
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;
const CHECKSUM_FORMAT_REGEX = /^CHK-[0-9A-F]{1,16}$/i;
const MAX_JSON_BYTES = 10 * 1024 * 1024;
const MAX_ANSWERS_COUNT = 500;

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function computeEmergencyAnswersChecksum(rawAnswersJson: string): string {
  let hash = 0;
  for (let i = 0; i < rawAnswersJson.length; i++) {
    const char = rawAnswersJson.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return 'CHK-' + Math.abs(hash).toString(16).toUpperCase();
}

export function validateEmergencyBackupInput(
  input: string | unknown
): EmergencySchemaValidationResult {
  const emptySummary = {
    sessionId: '',
    studentId: '',
    studentName: '-',
    nisn: '-',
    namaKelas: '-',
    examId: '',
    tokenUsed: '',
    exportedAt: '',
    totalQuestions: 0,
    answeredCount: 0,
    totalAnswerEntries: 0,
    version: ''
  };

  let parsed: unknown = input;
  if (typeof input === 'string') {
    if (input.length === 0) {
      return {
        valid: false,
        schemaValid: false,
        checksumStatus: 'missing',
        errors: ['Isi berkas kosong.'],
        warnings: [],
        summary: emptySummary
      };
    }
    if (input.length > MAX_JSON_BYTES) {
      return {
        valid: false,
        schemaValid: false,
        checksumStatus: 'missing',
        errors: ['Ukuran berkas melebihi batas maksimal 10 MB.'],
        warnings: [],
        summary: emptySummary
      };
    }
    try {
      parsed = JSON.parse(input);
    } catch (err: any) {
      return {
        valid: false,
        schemaValid: false,
        checksumStatus: 'missing',
        errors: ['JSON tidak valid / rusak: ' + (err?.message || 'Sintaks JSON gagal diurai.')],
        warnings: [],
        summary: emptySummary
      };
    }
  }

  if (!isPlainObject(parsed)) {
    return {
      valid: false,
      schemaValid: false,
      checksumStatus: 'missing',
      errors: ['Struktur root berkas CBT darurat harus berupa objek JSON.'],
      warnings: [],
      summary: emptySummary
    };
  }

  for (const key of Object.keys(parsed)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return {
        valid: false,
        schemaValid: false,
        checksumStatus: 'missing',
        errors: [`Kunci JSON terlarang terdeteksi (${key}).`],
        warnings: [],
        summary: emptySummary
      };
    }
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  if (parsed.app !== 'CBT_MADRASAH_OFFLINE_BACKUP') {
    errors.push('Field "app" wajib bernilai "CBT_MADRASAH_OFFLINE_BACKUP".');
  }

  const version = typeof parsed.version === 'string' ? parsed.version.trim() : '';
  if (!version || !/^\d+\.\d+$/.test(version)) {
    errors.push('Field "version" tidak valid (harus berupa format versi seperti "2.0").');
  }

  const sessionId = typeof parsed.sessionId === 'string' ? parsed.sessionId.trim() : '';
  if (!sessionId || !SAFE_ID_REGEX.test(sessionId)) {
    errors.push('Field "sessionId" wajib diisi dengan ID sesi yang valid (3-128 karakter alfanumerik/-/_).');
  }

  const studentId = typeof parsed.studentId === 'string' ? parsed.studentId.trim() : '';
  if (!studentId || studentId.length > 128) {
    errors.push('Field "studentId" wajib berupa string (maksimal 128 karakter).');
  }

  const studentName = typeof parsed.studentName === 'string' ? parsed.studentName.trim() : '';
  if (!studentName || studentName.length > 150) {
    errors.push('Field "studentName" wajib berupa string nama siswa yang valid.');
  }

  const nisn = typeof parsed.nisn === 'string' ? parsed.nisn.trim() : '';
  if (parsed.nisn !== undefined && (typeof parsed.nisn !== 'string' || nisn.length > 40)) {
    errors.push('Field "nisn" harus berupa string maksimal 40 karakter.');
  }

  const namaKelas = typeof parsed.namaKelas === 'string' ? parsed.namaKelas.trim() : '';
  if (parsed.namaKelas !== undefined && (typeof parsed.namaKelas !== 'string' || namaKelas.length > 60)) {
    errors.push('Field "namaKelas" harus berupa string maksimal 60 karakter.');
  }

  const examId = typeof parsed.examId === 'string' ? parsed.examId.trim() : '';
  if (parsed.examId !== undefined && (typeof parsed.examId !== 'string' || examId.length > 128)) {
    errors.push('Field "examId" harus berupa string maksimal 128 karakter.');
  }

  const tokenUsed = typeof parsed.tokenUsed === 'string' ? parsed.tokenUsed.trim() : '';
  if (parsed.tokenUsed !== undefined && (typeof parsed.tokenUsed !== 'string' || tokenUsed.length > 30)) {
    errors.push('Field "tokenUsed" harus berupa string maksimal 30 karakter.');
  }

  const exportedAt = typeof parsed.exportedAt === 'string' ? parsed.exportedAt.trim() : '';
  if (!exportedAt || Number.isNaN(Date.parse(exportedAt))) {
    errors.push('Field "exportedAt" wajib berupa timestamp ISO 8601 yang valid.');
  }

  const totalQuestionsRaw = parsed.totalQuestions;
  const totalQuestions =
    typeof totalQuestionsRaw === 'number' &&
    Number.isInteger(totalQuestionsRaw) &&
    totalQuestionsRaw >= 0 &&
    totalQuestionsRaw <= MAX_ANSWERS_COUNT
      ? totalQuestionsRaw
      : -1;
  if (totalQuestions < 0) {
    errors.push(`Field "totalQuestions" wajib berupa bilangan bulat antara 0 hingga ${MAX_ANSWERS_COUNT}.`);
  }

  const sanitizedAnswers: Record<string, StudentAnswer> = {};
  let totalAnswerEntries = 0;
  let answeredCount = 0;

  if (!isPlainObject(parsed.answers)) {
    errors.push('Field "answers" wajib berupa objek JSON peta jawaban soal.');
  } else {
    const entries = Object.entries(parsed.answers);
    totalAnswerEntries = entries.length;
    if (entries.length > MAX_ANSWERS_COUNT) {
      errors.push(`Jumlah entri jawaban (${entries.length}) melebihi batas maksimal ${MAX_ANSWERS_COUNT}.`);
    }

    for (const [qKey, rawAns] of entries) {
      if (FORBIDDEN_KEYS.has(qKey)) {
        errors.push(`Kunci jawaban terlarang ditemukan: "${qKey}".`);
        continue;
      }
      const cleanKey = qKey.trim();
      if (!cleanKey || cleanKey.length > 128) {
        errors.push(`ID soal pada objek "answers" tidak valid ("${qKey}").`);
        continue;
      }
      if (!isPlainObject(rawAns)) {
        errors.push(`Entri jawaban untuk soal "${cleanKey}" harus berupa objek.`);
        continue;
      }

      for (const ansField of Object.keys(rawAns)) {
        if (FORBIDDEN_KEYS.has(ansField)) {
          errors.push(`Properti terlarang pada jawaban "${cleanKey}": ${ansField}.`);
        }
      }

      const qId = typeof rawAns.questionId === 'string' ? rawAns.questionId.trim() : '';
      if (!qId || qId.length > 128) {
        errors.push(`Jawaban "${cleanKey}" memiliki field "questionId" yang tidak valid.`);
        continue;
      }
      if (qId !== cleanKey) {
        errors.push(`Ketidakcocokan ID soal pada kunci "${cleanKey}" dengan questionId "${qId}".`);
        continue;
      }

      const tipe = rawAns.tipe as QuestionType;
      if (typeof rawAns.tipe !== 'string' || !ALLOWED_QUESTION_TYPES.has(tipe)) {
        errors.push(`Tipe soal tidak valid pada "${cleanKey}": "${String(rawAns.tipe)}".`);
        continue;
      }

      if (typeof rawAns.isFlagged !== 'boolean') {
        errors.push(`Field "isFlagged" pada jawaban "${cleanKey}" wajib bertipe boolean.`);
        continue;
      }
      if (typeof rawAns.isAnswered !== 'boolean') {
        errors.push(`Field "isAnswered" pada jawaban "${cleanKey}" wajib bertipe boolean.`);
        continue;
      }
      if (
        rawAns.savedAt !== undefined &&
        (typeof rawAns.savedAt !== 'string' || rawAns.savedAt.length > 64)
      ) {
        errors.push(`Field "savedAt" pada jawaban "${cleanKey}" harus berupa string waktu yang valid.`);
        continue;
      }

      // Type-validate `jawaban` shape against `tipe`
      const val = rawAns.jawaban;
      if (val !== undefined && val !== null) {
        if (tipe === 'pilihan_ganda') {
          if (typeof val !== 'string' || val.length > 128) {
            errors.push(`Format jawaban Pilihan Ganda pada "${cleanKey}" tidak valid.`);
            continue;
          }
        } else if (tipe === 'pilihan_ganda_kompleks') {
          if (
            !Array.isArray(val) ||
            val.length > 50 ||
            !val.every((item) => typeof item === 'string' && item.length <= 128)
          ) {
            errors.push(`Format jawaban PG Kompleks pada "${cleanKey}" wajib berupa array string.`);
            continue;
          }
        } else if (tipe === 'benar_salah') {
          if (
            !isPlainObject(val) ||
            Object.entries(val).some(
              ([k, v]) => FORBIDDEN_KEYS.has(k) || typeof v !== 'boolean'
            )
          ) {
            errors.push(`Format jawaban Benar/Salah pada "${cleanKey}" wajib berupa objek boolean.`);
            continue;
          }
        } else if (tipe === 'menjodohkan') {
          if (
            !isPlainObject(val) ||
            Object.entries(val).some(
              ([k, v]) => FORBIDDEN_KEYS.has(k) || typeof v !== 'string' || v.length > 500
            )
          ) {
            errors.push(`Format jawaban Menjodohkan pada "${cleanKey}" wajib berupa objek pasangan string.`);
            continue;
          }
        } else if (tipe === 'isian_singkat' || tipe === 'essay') {
          if (typeof val !== 'string' || val.length > 20000) {
            errors.push(`Format jawaban teks pada "${cleanKey}" tidak valid atau terlalu panjang.`);
            continue;
          }
        }
      }

      if (rawAns.isAnswered) answeredCount += 1;

      sanitizedAnswers[cleanKey] = {
        questionId: qId,
        tipe,
        jawaban: val as StudentAnswer['jawaban'],
        isFlagged: rawAns.isFlagged,
        isAnswered: rawAns.isAnswered,
        savedAt:
          typeof rawAns.savedAt === 'string' && rawAns.savedAt.trim()
            ? rawAns.savedAt.trim()
            : new Date().toISOString().replace('T', ' ').substring(0, 19)
      };
    }
  }

  const schemaValid = errors.length === 0;

  // JSON Integrity Check (integrityChecksum against raw parsed.answers)
  const rawChecksum =
    typeof parsed.integrityChecksum === 'string' ? parsed.integrityChecksum.trim() : '';
  let checksumStatus: 'valid' | 'mismatch' | 'missing' = 'missing';

  if (!rawChecksum) {
    checksumStatus = 'missing';
    errors.push('Field "integrityChecksum" tidak ditemukan — integritas data JSON tidak dapat diverifikasi.');
  } else if (!CHECKSUM_FORMAT_REGEX.test(rawChecksum)) {
    checksumStatus = 'mismatch';
    errors.push('Format "integrityChecksum" tidak sesuai standar (CHK-...).');
  } else if (isPlainObject(parsed.answers)) {
    const expectedChecksum = computeEmergencyAnswersChecksum(JSON.stringify(parsed.answers));
    if (rawChecksum.toUpperCase() !== expectedChecksum.toUpperCase()) {
      checksumStatus = 'mismatch';
      errors.push(
        `Checksum integritas JSON tidak cocok (tercatat: ${rawChecksum}, seharusnya: ${expectedChecksum}). Berkas kemungkinan rusak atau telah dimodifikasi.`
      );
    } else {
      checksumStatus = 'valid';
    }
  }

  if (totalQuestions > 0 && answeredCount > totalQuestions) {
    warnings.push(
      `Jumlah jawaban terisi (${answeredCount}) melebihi totalQuestions (${totalQuestions}).`
    );
  }

  const valid = schemaValid && checksumStatus === 'valid' && errors.length === 0;

  const summary = {
    sessionId,
    studentId,
    studentName: studentName || '-',
    nisn: nisn || '-',
    namaKelas: namaKelas || '-',
    examId,
    tokenUsed,
    exportedAt,
    totalQuestions: totalQuestions >= 0 ? totalQuestions : totalAnswerEntries,
    answeredCount,
    totalAnswerEntries,
    version,
    integrityChecksum: rawChecksum || undefined
  };

  if (!valid) {
    return {
      valid: false,
      schemaValid,
      checksumStatus,
      errors,
      warnings,
      summary
    };
  }

  return {
    valid: true,
    schemaValid: true,
    checksumStatus: 'valid',
    errors: [],
    warnings,
    summary,
    payload: {
      app: 'CBT_MADRASAH_OFFLINE_BACKUP',
      version,
      sessionId,
      studentId,
      studentName,
      nisn,
      namaKelas,
      examId,
      tokenUsed,
      exportedAt,
      totalQuestions,
      answers: sanitizedAnswers,
      integrityChecksum: rawChecksum
    }
  };
}
