import type {
  Question,
  QuestionBank,
  QuestionType,
  KisiKisi,
  KisiKisiItem,
  CognitiveLevel,
  Exam
} from '../types';
import { stripQuestionFormatting } from './questionFormatHelper';

export function formatBentukSoal(tipe: QuestionType): string {
  switch (tipe) {
    case 'pilihan_ganda':
      return 'Pilihan Ganda';
    case 'pilihan_ganda_kompleks':
      return 'PG Kompleks';
    case 'benar_salah':
      return 'Benar / Salah';
    case 'menjodohkan':
      return 'Menjodohkan';
    case 'isian_singkat':
      return 'Isian Singkat';
    case 'essay':
      return 'Uraian / Essay';
    default:
      return 'Pilihan Ganda';
  }
}

export function detectCognitiveLevel(q: Question): CognitiveLevel {
  const text = `${stripQuestionFormatting(q.pertanyaan)} ${q.kompetensi || ''}`.toLowerCase();

  const l3Keywords = [
    'analisis',
    'analisislah',
    'evaluasi',
    'simpulkan',
    'kesimpulan',
    'bandingkan',
    'maksimum',
    'minimum',
    'optimasi',
    'mengapa',
    'buktikan',
    'manakah di antara pernyataan',
    'rancang',
    'kritisi',
    'interpretasi',
    'validasi',
    'model matematika'
  ];

  const l2Keywords = [
    'hitung',
    'hitunglah',
    'berapakah',
    'tentukan',
    'tentukanlah',
    'selesaikan',
    'terapkan',
    'jodohkan',
    'pasangkan',
    'peluang',
    'diskriminan',
    'jarak',
    'luas',
    'volume',
    'keliling',
    'persamaan'
  ];

  const l1Keywords = [
    'sebutkan',
    'kapankah',
    'siapakah',
    'dimanakah',
    'apa yang dimaksud',
    'pengertian',
    'definisi',
    'sifat-sifat',
    'syarat-syarat',
    'rukun',
    'batas akhir'
  ];

  if (q.tingkatKesulitan === 'Sukar' || q.tipe === 'essay' || l3Keywords.some(k => text.includes(k))) {
    // Check if essay/sukar is strictly L2 vs L3
    if (q.tingkatKesulitan === 'Mudah' && !l3Keywords.some(k => text.includes(k))) {
      return 'L2 (C3)';
    }
    return 'L3 (C4-C6)';
  }

  if (q.tingkatKesulitan === 'Sedang' || q.rumusMath || q.tipe === 'menjodohkan' || l2Keywords.some(k => text.includes(k))) {
    if (l1Keywords.some(k => text.includes(k)) && q.tingkatKesulitan === 'Mudah') {
      return 'L1 (C1-C2)';
    }
    return 'L2 (C3)';
  }

  return 'L1 (C1-C2)';
}

function extractCleanSnippet(text: string, maxLength = 95): string {
  const cleaned = stripQuestionFormatting(text)
    .replace(/\r?\n+/g, ' ')
    .replace(/\(Pilihlah.*?\)/gi, '')
    .replace(/\(Tuliskan.*?\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxLength) {
    return cleaned.replace(/[?:.]+$/, '');
  }

  const cut = cleaned.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 45 ? cut.slice(0, lastSpace) : cut).replace(/[?:.,;]+$/, '');
}

function getActionVerb(level: CognitiveLevel, q: Question): string {
  const lower = stripQuestionFormatting(q.pertanyaan).toLowerCase();
  if (level === 'L3 (C4-C6)') {
    if (lower.includes('maksimum') || lower.includes('minimum') || lower.includes('model')) {
      return 'memodelkan masalah dan memecahkan nilai optimum';
    }
    if (lower.includes('manakah') || q.tipe === 'pilihan_ganda_kompleks') {
      return 'menganalisis dan menyeleksi pernyataan yang tepat';
    }
    return 'menganalisis permasalahan dan menarik kesimpulan';
  }
  if (level === 'L2 (C3)') {
    if (lower.includes('hitung') || lower.includes('berapakah') || q.rumusMath) {
      return 'menghitung dan menentukan hasil penyelesaian';
    }
    if (q.tipe === 'menjodohkan') {
      return 'menerapkan konsep dengan memasangkan premis dan jawaban';
    }
    return 'menentukan penerapan konsep secara tepat';
  }
  if (q.tipe === 'benar_salah') {
    return 'mengidentifikasi kebenaran pernyataan konseptual';
  }
  return 'mengidentifikasi dan menjelaskan konsep dasar';
}

export function buildIndikatorSoal(q: Question, bank: QuestionBank, level: CognitiveLevel): string {
  const materi = (q.materi || bank.materi || bank.subjectName).split(',')[0].trim();
  const snippet = extractCleanSnippet(q.pertanyaan, 80);
  const verb = getActionVerb(level, q);

  switch (q.tipe) {
    case 'pilihan_ganda':
      return `Disajikan soal/kasus mengenai ${materi} (${snippet}), peserta didik dapat ${verb} pada pilihan jawaban yang tersedia.`;
    case 'pilihan_ganda_kompleks':
      return `Disajikan beberapa pernyataan terkait ${materi} (${snippet}), peserta didik dapat ${verb} lebih dari satu jawaban benar.`;
    case 'benar_salah': {
      const count = q.trueFalseStatements?.length || 3;
      return `Disajikan ${count} pernyataan mengenai ${materi}, peserta didik dapat ${verb} (Benar atau Salah) pada masing-masing pernyataan dengan akurat.`;
    }
    case 'menjodohkan': {
      const count = q.matchingPairs?.length || 4;
      return `Disajikan ${count} pasangan premis dan jawaban tentang ${materi}, peserta didik dapat ${verb} secara tepat.`;
    }
    case 'isian_singkat':
      return `Disajikan permasalahan singkat terkait ${materi} (${snippet}), peserta didik dapat menghitung/menuliskan jawaban singkat yang tepat.`;
    case 'essay':
      return `Disajikan uraian kasus/kontekstual mengenai ${materi} (${snippet}), peserta didik dapat ${verb} secara runtut dan sistematis.`;
    default:
      return `Disajikan stimulus mengenai ${materi}, peserta didik dapat ${verb} dengan tepat.`;
  }
}

export function buildKompetensiDasar(q: Question, bank: QuestionBank, level: CognitiveLevel): string {
  if (q.kompetensi && q.kompetensi.trim().length > 0) {
    return q.kompetensi.trim();
  }
  const materi = (q.materi || bank.materi || bank.subjectName).split(',')[0].trim();
  if (level === 'L3 (C4-C6)') {
    return `Menganalisis dan memecahkan masalah kontekstual terkait ${materi} (${bank.subjectName} Kelas ${bank.tingkat})`;
  }
  if (level === 'L2 (C3)') {
    return `Menerapkan konsep dan kaidah ${materi} dalam penyelesaian soal ${bank.subjectName} Kelas ${bank.tingkat}`;
  }
  return `Memahami prinsip dan ketentuan dasar mengenai ${materi} pada mata pelajaran ${bank.subjectName} Kelas ${bank.tingkat}`;
}

export function generateKisiKisiFromBank(params: {
  bank: QuestionBank;
  questions: Question[];
  tahunPelajaran?: string;
  semester?: string;
  relatedExam?: Exam;
  existingKisi?: KisiKisi;
  forceRegenerate?: boolean;
  kurikulum?: KisiKisi['kurikulum'];
  jenisAsesmen?: string;
  alokasiWaktuMenit?: number;
}): KisiKisi {
  const {
    bank,
    questions,
    tahunPelajaran = '2025/2026',
    semester = 'Genap',
    relatedExam,
    existingKisi,
    forceRegenerate = false,
    kurikulum,
    jenisAsesmen,
    alokasiWaktuMenit
  } = params;

  const sortedQuestions = [...questions]
    .filter(q => q.bankId === bank.id)
    .sort((a, b) => a.nomorUrut - b.nomorUrut);

  const existingItemsMap = new Map<string, KisiKisiItem>();
  if (existingKisi && !forceRegenerate) {
    existingKisi.items.forEach(item => {
      existingItemsMap.set(item.questionId, item);
    });
  }

  const items: KisiKisiItem[] = sortedQuestions.map((q, idx) => {
    const existingItem = existingItemsMap.get(q.id);
    const nomorSoal = idx + 1;
    const bentukSoal = formatBentukSoal(q.tipe);

    if (existingItem && existingItem.isEditedManually && !forceRegenerate) {
      return {
        ...existingItem,
        nomorSoal,
        bentukSoal,
        tingkatKesulitan: q.tingkatKesulitan,
        bobot: q.bobot
      };
    }

    const levelKognitif = detectCognitiveLevel(q);
    const materiPokok = (q.materi && q.materi.trim()) || (bank.materi ? bank.materi.split(',')[0].trim() : bank.subjectName);
    const kompetensiDasar = buildKompetensiDasar(q, bank, levelKognitif);
    const indikatorSoal = buildIndikatorSoal(q, bank, levelKognitif);

    return {
      id: existingItem?.id || `kk-item-${q.id}`,
      questionId: q.id,
      nomorSoal,
      kompetensiDasar,
      materiPokok,
      indikatorSoal,
      levelKognitif,
      bentukSoal,
      tingkatKesulitan: q.tingkatKesulitan,
      bobot: q.bobot,
      isEditedManually: false
    };
  });

  const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);

  return {
    id: existingKisi?.id || `kk-${bank.id}`,
    bankId: bank.id,
    kodeKisi: existingKisi?.kodeKisi || `KK-${bank.kodeBank.replace(/^BNK-/, '')}`,
    judulKisi: existingKisi?.judulKisi || `Kisi-Kisi Soal ${bank.subjectName} Kelas ${bank.tingkat}`,
    subjectName: bank.subjectName,
    tingkat: bank.tingkat,
    jenjang: bank.jenjang,
    tahunPelajaran: existingKisi?.tahunPelajaran || tahunPelajaran,
    semester: existingKisi?.semester || semester,
    penyusun: existingKisi?.penyusun || bank.guruName,
    kurikulum: kurikulum || existingKisi?.kurikulum || 'Kurikulum Merdeka (KMA 450)',
    jenisAsesmen: jenisAsesmen || existingKisi?.jenisAsesmen || relatedExam?.jenisUjian || 'Asesmen Madrasah',
    alokasiWaktuMenit: alokasiWaktuMenit || existingKisi?.alokasiWaktuMenit || relatedExam?.durasiMenit || 90,
    items,
    autoGenerated: true,
    generatedAt: existingKisi?.generatedAt || nowStr,
    updatedAt: nowStr
  };
}
