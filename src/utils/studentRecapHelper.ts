import type { Exam, ExamResult, Student, Subject } from '../types';

export interface SubjectColumnMeta {
  key: string; // normalized lowercase subject name
  name: string; // display subject name
  kode?: string;
  hasExam: boolean;
}

export interface StudentSubjectCell {
  subjectKey: string;
  subjectName: string;
  score: number | null;
  kkm: number;
  passed: boolean;
  examCount: number;
  results: ExamResult[];
}

export interface StudentAllSubjectsRow {
  studentId: string;
  nis: string;
  nisn: string;
  nomorPeserta: string;
  studentName: string;
  namaKelas: string;
  statusSiswa: 'aktif' | 'nonaktif';
  rank: number | null;
  cellsBySubject: Record<string, StudentSubjectCell>;
  subjectsTaken: number;
  totalSubjects: number;
  totalScore: number;
  averageScore: number;
  remedialCount: number;
  allPassed: boolean;
  allResults: ExamResult[];
}

export interface StudentAllSubjectsSummary {
  totalStudents: number;
  studentsWithScores: number;
  totalSubjects: number;
  collectiveAverage: number;
  highestAverage: number;
  highestStudentName: string;
  allPassedCount: number;
  allPassedRate: number;
  subjectAverages: Record<string, number | null>;
}

export interface StudentAllSubjectsRecap {
  subjectColumns: SubjectColumnMeta[];
  rows: StudentAllSubjectsRow[];
  filteredRows: StudentAllSubjectsRow[];
  summary: StudentAllSubjectsSummary;
}

export interface BuildStudentRecapParams {
  students: Student[];
  subjects: Subject[];
  exams: Exam[];
  examResults: ExamResult[];
  selectedClass?: string;
  selectedExamType?: string;
  subjectScope?: 'active_or_tested' | 'tested_only';
  searchQuery?: string;
  onlyWithScores?: boolean;
}

function normalizeText(value?: string): string {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function getSafeNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function buildStudentAllSubjectsRecap(
  params: BuildStudentRecapParams
): StudentAllSubjectsRecap {
  const {
    students,
    subjects,
    exams,
    examResults,
    selectedClass = 'all',
    selectedExamType = 'all',
    subjectScope = 'active_or_tested',
    searchQuery = '',
    onlyWithScores = false
  } = params;

  const studentById = new Map<string, Student>();
  students.forEach((st) => studentById.set(st.id, st));

  const examById = new Map<string, Exam>();
  exams.forEach((ex) => examById.set(ex.id, ex));

  // Scope exams by selectedExamType
  const scopedExams =
    selectedExamType === 'all'
      ? exams
      : exams.filter((ex) => ex.jenisUjian === selectedExamType);
  const scopedExamIds = new Set(scopedExams.map((ex) => ex.id));

  // Filter examResults by selectedExamType
  const scopedResults = examResults.filter((res) => {
    if (selectedExamType === 'all') return true;
    const exam = examById.get(res.examId);
    if (exam) return exam.jenisUjian === selectedExamType;
    return scopedExamIds.has(res.examId);
  });

  // Resolve class and subject metadata for every scoped result
  const normalizedResults = scopedResults.map((res) => {
    const matchedStudent = studentById.get(res.studentId);
    const matchedExam = examById.get(res.examId);
    const resolvedClass =
      (res.namaKelas || '').trim() && (res.namaKelas || '').trim() !== '-'
        ? res.namaKelas.trim()
        : (matchedStudent?.namaKelas || '').trim() || 'Tanpa Kelas';
    const resolvedSubject =
      (res.subjectName || '').trim() ||
      (matchedExam?.subjectName || '').trim() ||
      (matchedExam?.namaUjian || '').trim() ||
      'Umum';
    return {
      ...res,
      namaKelas: resolvedClass,
      subjectName: resolvedSubject
    };
  });

  // Register subject columns
  const subjectColMap = new Map<string, SubjectColumnMeta>();
  const masterSubjectByNorm = new Map<string, Subject>();
  subjects.forEach((subj) => {
    const key = normalizeText(subj.namaMataPelajaran);
    if (key && !masterSubjectByNorm.has(key)) {
      masterSubjectByNorm.set(key, subj);
    }
  });

  const registerSubject = (rawName: string, hasExam: boolean) => {
    const clean = (rawName || '').trim();
    const key = normalizeText(clean);
    if (!key) return;
    const master = masterSubjectByNorm.get(key);
    const existing = subjectColMap.get(key);
    if (existing) {
      if (hasExam) existing.hasExam = true;
      return;
    }
    subjectColMap.set(key, {
      key,
      name: master?.namaMataPelajaran || clean,
      kode: master?.kode,
      hasExam
    });
  };

  // Mark subjects present in scoped exams or scoped results
  scopedExams.forEach((ex) => registerSubject(ex.subjectName, true));
  normalizedResults.forEach((res) => registerSubject(res.subjectName, true));

  if (subjectScope === 'active_or_tested') {
    subjects
      .filter((s) => s.status === 'aktif')
      .forEach((s) => registerSubject(s.namaMataPelajaran, false));
  }

  const subjectColumns = Array.from(subjectColMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, 'id')
  );

  // Assemble candidate student records (all active students + any student who already has results)
  const candidateMap = new Map<
    string,
    {
      studentId: string;
      nis: string;
      nisn: string;
      nomorPeserta: string;
      studentName: string;
      namaKelas: string;
      statusSiswa: 'aktif' | 'nonaktif';
    }
  >();

  students.forEach((st) => {
    const hasResult = normalizedResults.some((r) => r.studentId === st.id);
    if (st.status === 'nonaktif' && !hasResult) return;
    candidateMap.set(st.id, {
      studentId: st.id,
      nis: st.nis || '-',
      nisn: st.nisn || '-',
      nomorPeserta: st.nomorPeserta || '-',
      studentName: st.nama,
      namaKelas: (st.namaKelas || '').trim() || 'Tanpa Kelas',
      statusSiswa: st.status
    });
  });

  normalizedResults.forEach((res) => {
    if (!candidateMap.has(res.studentId)) {
      candidateMap.set(res.studentId, {
        studentId: res.studentId,
        nis: '-',
        nisn: res.nisn || '-',
        nomorPeserta: '-',
        studentName: res.studentName || 'Peserta',
        namaKelas: res.namaKelas || 'Tanpa Kelas',
        statusSiswa: 'aktif'
      });
    }
  });

  // Scope candidates by selectedClass
  const targetClassNorm = normalizeText(selectedClass);
  const scopedCandidates = Array.from(candidateMap.values()).filter((st) => {
    if (selectedClass === 'all') return true;
    return normalizeText(st.namaKelas) === targetClassNorm;
  });

  // Index results by studentId -> subjectKey -> ExamResult[]
  const resultsByStudentSubject = new Map<string, Map<string, ExamResult[]>>();
  normalizedResults.forEach((res) => {
    const subjKey = normalizeText(res.subjectName);
    if (!subjKey) return;
    let perSubj = resultsByStudentSubject.get(res.studentId);
    if (!perSubj) {
      perSubj = new Map<string, ExamResult[]>();
      resultsByStudentSubject.set(res.studentId, perSubj);
    }
    const list = perSubj.get(subjKey) || [];
    list.push(res);
    perSubj.set(subjKey, list);
  });

  // Build rows with aggregated scores
  const rawRows: StudentAllSubjectsRow[] = scopedCandidates.map((st) => {
    const perSubj = resultsByStudentSubject.get(st.studentId);
    const cellsBySubject: Record<string, StudentSubjectCell> = {};
    const allResults: ExamResult[] = [];

    let subjectsTaken = 0;
    let totalScore = 0;
    let remedialCount = 0;

    subjectColumns.forEach((col) => {
      const subjResults = [...(perSubj?.get(col.key) || [])].sort((a, b) =>
        (b.finishedAt || '').localeCompare(a.finishedAt || '')
      );
      if (subjResults.length === 0) {
        cellsBySubject[col.key] = {
          subjectKey: col.key,
          subjectName: col.name,
          score: null,
          kkm: 75,
          passed: false,
          examCount: 0,
          results: []
        };
        return;
      }

      const avgSubj =
        subjResults.reduce((acc, r) => acc + getSafeNumber(r.nilaiAkhir), 0) /
        subjResults.length;
      const roundedScore = roundOneDecimal(avgSubj);
      const effectiveKkm = Math.round(
        subjResults.reduce(
          (acc, r) => acc + getSafeNumber(r.kkm, examById.get(r.examId)?.nilaiMinimum ?? 75),
          0
        ) / subjResults.length
      );
      const passed = roundedScore >= effectiveKkm;

      subjectsTaken += 1;
      totalScore += roundedScore;
      if (!passed) remedialCount += 1;
      allResults.push(...subjResults);

      cellsBySubject[col.key] = {
        subjectKey: col.key,
        subjectName: col.name,
        score: roundedScore,
        kkm: effectiveKkm,
        passed,
        examCount: subjResults.length,
        results: subjResults
      };
    });

    allResults.sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'id'));

    const averageScore = subjectsTaken > 0 ? roundOneDecimal(totalScore / subjectsTaken) : 0;
    return {
      ...st,
      rank: null,
      cellsBySubject,
      subjectsTaken,
      totalSubjects: subjectColumns.length,
      totalScore: roundOneDecimal(totalScore),
      averageScore,
      remedialCount,
      allPassed: subjectsTaken > 0 && remedialCount === 0,
      allResults
    };
  });

  // Sort & rank rows (students with scores ranked descending by averageScore -> totalScore -> subjectsTaken -> name)
  const sortedRows = [...rawRows].sort((a, b) => {
    const aHas = a.subjectsTaken > 0 ? 1 : 0;
    const bHas = b.subjectsTaken > 0 ? 1 : 0;
    if (aHas !== bHas) return bHas - aHas;
    if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.subjectsTaken !== a.subjectsTaken) return b.subjectsTaken - a.subjectsTaken;
    return a.studentName.localeCompare(b.studentName, 'id');
  });

  let rankCounter = 0;
  sortedRows.forEach((row) => {
    if (row.subjectsTaken > 0) {
      rankCounter += 1;
      row.rank = rankCounter;
    } else {
      row.rank = null;
    }
  });

  const rowsAfterScoreFilter = onlyWithScores
    ? sortedRows.filter((r) => r.subjectsTaken > 0)
    : sortedRows;

  const q = normalizeText(searchQuery);
  const filteredRows = q
    ? rowsAfterScoreFilter.filter(
        (r) =>
          normalizeText(r.studentName).includes(q) ||
          normalizeText(r.nisn).includes(q) ||
          normalizeText(r.nis).includes(q) ||
          normalizeText(r.nomorPeserta).includes(q) ||
          normalizeText(r.namaKelas).includes(q)
      )
    : rowsAfterScoreFilter;

  // Calculate subject averages & summary KPIs across rowsAfterScoreFilter
  const subjectAverages: Record<string, number | null> = {};
  subjectColumns.forEach((col) => {
    let sum = 0;
    let cnt = 0;
    rowsAfterScoreFilter.forEach((row) => {
      const val = row.cellsBySubject[col.key]?.score;
      if (val !== null && val !== undefined) {
        sum += val;
        cnt += 1;
      }
    });
    subjectAverages[col.key] = cnt > 0 ? roundOneDecimal(sum / cnt) : null;
  });

  const scoredRows = rowsAfterScoreFilter.filter((r) => r.subjectsTaken > 0);
  const studentsWithScores = scoredRows.length;
  const collectiveAverage =
    studentsWithScores > 0
      ? roundOneDecimal(
          scoredRows.reduce((acc, r) => acc + r.averageScore, 0) / studentsWithScores
        )
      : 0;
  const topRow = scoredRows[0];
  const allPassedCount = scoredRows.filter((r) => r.allPassed).length;
  const allPassedRate =
    studentsWithScores > 0 ? Math.round((allPassedCount / studentsWithScores) * 100) : 0;

  return {
    subjectColumns,
    rows: rowsAfterScoreFilter,
    filteredRows,
    summary: {
      totalStudents: rowsAfterScoreFilter.length,
      studentsWithScores,
      totalSubjects: subjectColumns.length,
      collectiveAverage,
      highestAverage: topRow ? topRow.averageScore : 0,
      highestStudentName: topRow ? topRow.studentName : '-',
      allPassedCount,
      allPassedRate
    ,
      subjectAverages
    }
  };
}
