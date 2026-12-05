import React, { useState, useRef } from 'react';
import { useCBT } from '../context/CBTContext';
import {
  QuestionBank,
  Question,
  QuestionType,
  QuestionOption,
  MatchingPair,
  TrueFalseStatement,
  Subject,
  MediaLibraryItem
} from '../types';
import {
  exportQuestionsToExcel,
  downloadQuestionTemplate,
  parseExcelFile
} from '../utils/excelHelper';
import {
  BookOpen,
  Plus,
  Edit,
  Trash2,
  Copy,
  FileSpreadsheet,
  Download,
  Upload,
  Eye,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  Layers,
  Search,
  Filter,
  PlusCircle,
  X,
  ListChecks,
  Image as ImageIcon,
  ZoomIn,
  Loader2,
  FolderOpen,
  Bold,
  Italic,
  Underline
} from 'lucide-react';
import {
  processQuestionImageFile,
  processQuestionImageFileWithMeta,
  sanitizeImageSrc,
  extractInlineImageTokens
} from '../utils/imageUploadHelper';
import { ImageZoomModal } from './ImageZoomModal';
import { QuestionContentRenderer, FormattedQuestionText } from './QuestionContentRenderer';
import { MediaLibraryModal, type MediaSelectMode } from './MediaLibraryModal';
import {
  FormatMarkerType,
  toggleInlineFormatOnText,
  stripQuestionFormatting,
  hasInlineTextFormatting
} from '../utils/questionFormatHelper';

interface QuestionBankManagerProps {
  onNavigateToKisiKisi?: (bankId: string) => void;
}

export const QuestionBankManager: React.FC<QuestionBankManagerProps> = ({ onNavigateToKisiKisi }) => {
  const {
    questionBanks,
    questions,
    kisiKisiList,
    subjects,
    classes,
    academicYears,
    semesters,
    currentUser,
    addQuestionBank,
    updateQuestionBank,
    deleteQuestionBank,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    duplicateQuestion,
    importQuestionsList,
    mediaLibrary,
    addMediaLibraryItems,
    updateMediaLibraryItem,
    deleteMediaLibraryItem,
    generateKisiKisiForBank,
    showToast
  } = useCBT();

  const [selectedBankId, setSelectedBankId] = useState<string>(() => {
    const saved = localStorage.getItem('CBT_MADRASAH_SELECTED_QBANK_ID');
    return (saved && questionBanks.some(b => b.id === saved)) ? saved : (questionBanks[0]?.id || '');
  });

  React.useEffect(() => {
    if (selectedBankId) {
      localStorage.setItem('CBT_MADRASAH_SELECTED_QBANK_ID', selectedBankId);
    }
  }, [selectedBankId]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [bankSearchQuery, setBankSearchQuery] = useState<string>('');
  const [bankCategoryFilter, setBankCategoryFilter] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');

  // Modals state
  const [showBankModal, setShowBankModal] = useState<boolean>(false);
  const [editingBank, setEditingBank] = useState<QuestionBank | null>(null);

  const [showQuestionModal, setShowQuestionModal] = useState<boolean>(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [previewQuestion, setPreviewQuestion] = useState<Question | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    type: 'bank' | 'question';
    id: string;
    label: string;
  } | null>(null);

  // Bank Form State
  const [bankKode, setBankKode] = useState<string>('');
  const [bankNama, setBankNama] = useState<string>('');
  const [bankSubjectId, setBankSubjectId] = useState<string>(
    subjects.find(s => s.status !== 'nonaktif')?.id || subjects[0]?.id || ''
  );
  const [bankTingkat, setBankTingkat] = useState<string>('9');
  const [bankMateri, setBankMateri] = useState<string>('');

  // Question Form State
  const [qTipe, setQTipe] = useState<QuestionType>('pilihan_ganda');
  const [qPertanyaan, setQPertanyaan] = useState<string>('');
  const [qRumusMath, setQRumusMath] = useState<string>('');
  const [qBobot, setQBobot] = useState<number>(10);
  const [qDifficulty, setQDifficulty] = useState<'Mudah' | 'Sedang' | 'Sukar'>('Sedang');
  const [qMateri, setQMateri] = useState<string>('');
  const [qKompetensi, setQKompetensi] = useState<string>('');
  const [qMediaUrl, setQMediaUrl] = useState<string>('');
  const [isUploadingStemImage, setIsUploadingStemImage] = useState<boolean>(false);
  const [isUploadingInlineImage, setIsUploadingInlineImage] = useState<boolean>(false);
  const [stemImageError, setStemImageError] = useState<boolean>(false);
  const [uploadingOptionId, setUploadingOptionId] = useState<string | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [lightboxCaption, setLightboxCaption] = useState<string | undefined>(undefined);
  const [isDraftPreview, setIsDraftPreview] = useState<boolean>(false);
  const [mediaPickerState, setMediaPickerState] = useState<{
    isOpen: boolean;
    mode: MediaSelectMode;
    optionId?: string;
  }>({ isOpen: false, mode: 'manage' });
  const questionTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Options state for PG / PG Kompleks
  const [qOptions, setQOptions] = useState<QuestionOption[]>([
    { id: 'A', text: '', isCorrect: true },
    { id: 'B', text: '', isCorrect: false },
    { id: 'C', text: '', isCorrect: false },
    { id: 'D', text: '', isCorrect: false }
  ]);

  const createStatementId = () =>
    `stmt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const createDefaultTFStatements = (): TrueFalseStatement[] => [
    { id: createStatementId(), statement: '', correctValue: true },
    { id: createStatementId(), statement: '', correctValue: false }
  ];

  // True/False state
  const [qTFStatements, setQTFStatements] = useState<TrueFalseStatement[]>(() =>
    createDefaultTFStatements()
  );

  const createMatchingPairId = () =>
    `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const createDefaultMatchingPairs = (): MatchingPair[] => [
    { id: createMatchingPairId(), premise: '', match: '' },
    { id: createMatchingPairId(), premise: '', match: '' }
  ];

  // Matching Pairs
  const [qMatchingPairs, setQMatchingPairs] = useState<MatchingPair[]>(() =>
    createDefaultMatchingPairs()
  );
  const [qMatchingMode, setQMatchingMode] = useState<'pairs' | 'options'>('pairs');

  // Short Answer & Essay
  const [qShortAnswers, setQShortAnswers] = useState<string>('');
  const [qRubrikEssay, setQRubrikEssay] = useState<string>('');

  const activeBank = questionBanks.find(b => b.id === selectedBankId) || questionBanks[0];
  const bankQuestions = questions.filter(q => q.bankId === activeBank?.id);

  const filteredQuestions = bankQuestions.filter(q => {
    if (filterType !== 'all' && q.tipe !== filterType) return false;
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      return (
        stripQuestionFormatting(q.pertanyaan).toLowerCase().includes(query) ||
        (q.materi && q.materi.toLowerCase().includes(query)) ||
        (q.kompetensi && q.kompetensi.toLowerCase().includes(query))
      );
    }
    return true;
  });

  // Open Bank Modal
  const openBankModal = (bank?: QuestionBank) => {
    if (bank) {
      setEditingBank(bank);
      setBankKode(bank.kodeBank);
      setBankNama(bank.namaBank);
      setBankSubjectId(bank.subjectId);
      setBankTingkat(bank.tingkat);
      setBankMateri(bank.materi);
    } else {
      setEditingBank(null);
      setBankKode(`BNK-${Date.now().toString().slice(-4)}`);
      setBankNama('');
      setBankSubjectId(subjects.find(s => s.status !== 'nonaktif')?.id || subjects[0]?.id || '');
      setBankTingkat('9');
      setBankMateri('');
    }
    setShowBankModal(true);
  };

  const handleSaveBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankNama.trim()) {
      showToast('Nama bank soal tidak boleh kosong!', 'error');
      return;
    }
    const subj = subjects.find(s => s.id === bankSubjectId);
    const bankObj: QuestionBank = {
      id: editingBank ? editingBank.id : 'bank-' + Date.now(),
      kodeBank: bankKode,
      namaBank: bankNama,
      subjectId: bankSubjectId,
      subjectName: subj?.namaMataPelajaran || 'Mata Pelajaran',
      tingkat: bankTingkat,
      jenjang: 'MTs',
      academicYearId: academicYears[0]?.id || 'ta-2025',
      semesterId: semesters[0]?.id || 'sem-genap',
      guruId: currentUser?.id || 'usr-teacher-1',
      guruName: currentUser?.name || 'Guru Mapel',
      totalSoal: editingBank ? editingBank.totalSoal : 0,
      totalBobot: editingBank ? editingBank.totalBobot : 100,
      materi: bankMateri,
      createdAt: editingBank ? editingBank.createdAt : new Date().toISOString().split('T')[0],
      updatedAt: new Date().toISOString().split('T')[0]
    };

    if (editingBank) {
      updateQuestionBank(bankObj);
    } else {
      addQuestionBank(bankObj);
      setSelectedBankId(bankObj.id);
    }
    setShowBankModal(false);
  };

  // Open Question Modal
  const openQuestionModal = (q?: Question) => {
    const defaultOpts: QuestionOption[] = [
      { id: 'A', text: '', isCorrect: true },
      { id: 'B', text: '', isCorrect: false },
      { id: 'C', text: '', isCorrect: false },
      { id: 'D', text: '', isCorrect: false }
    ];
    const defaultMatching = createDefaultMatchingPairs();

    if (q) {
      setEditingQuestion(q);
      setQTipe(q.tipe);
      setQPertanyaan(q.pertanyaan);
      setQRumusMath(q.rumusMath || '');
      setQBobot(q.bobot);
      setQDifficulty(q.tingkatKesulitan);
      setQMateri(q.materi || '');
      setQKompetensi(q.kompetensi || '');
      setQMediaUrl(q.mediaUrl || '');
      setStemImageError(false);

      setQOptions(
        q.options && q.options.length > 0 ? q.options.map(o => ({ ...o })) : defaultOpts
      );
      if (q.trueFalseStatements && q.trueFalseStatements.length > 0) {
        const seenIds = new Set<string>();
        setQTFStatements(
          q.trueFalseStatements.map(s => {
            const nextId = s.id && !seenIds.has(s.id) ? s.id : createStatementId();
            seenIds.add(nextId);
            return {
              id: nextId,
              statement: s.statement || '',
              correctValue: s.correctValue === true || String(s.correctValue).toLowerCase() === 'true'
            };
          })
        );
      } else {
        setQTFStatements(createDefaultTFStatements());
      }
      if (q.matchingPairs && q.matchingPairs.length > 0) {
        const seenMatchIds = new Set<string>();
        setQMatchingPairs(
          q.matchingPairs.map(p => {
            const nextId = p.id && !seenMatchIds.has(p.id) ? p.id : createMatchingPairId();
            seenMatchIds.add(nextId);
            return {
              id: nextId,
              premise: p.premise || '',
              match: p.match || ''
            };
          })
        );
        setQMatchingMode('pairs');
      } else if (q.tipe === 'menjodohkan' && q.options && q.options.length > 0) {
        setQMatchingPairs(defaultMatching);
        setQMatchingMode('options');
      } else {
        setQMatchingPairs(defaultMatching);
        setQMatchingMode('pairs');
      }
      setQShortAnswers(q.kunciJawabanSingkat ? q.kunciJawabanSingkat.join(', ') : '');
      setQRubrikEssay(q.rubrikEssay || '');
    } else {
      setEditingQuestion(null);
      setQTipe('pilihan_ganda');
      setQPertanyaan('');
      setQRumusMath('');
      setQBobot(10);
      setQDifficulty('Sedang');
      setQMateri(activeBank?.materi || '');
      setQKompetensi('');
      setQMediaUrl('');
      setStemImageError(false);

      setQOptions(defaultOpts);
      setQTFStatements(createDefaultTFStatements());
      setQMatchingPairs(defaultMatching);
      setQMatchingMode('pairs');
      setQShortAnswers('');
      setQRubrikEssay('');
    }
    setShowQuestionModal(true);
  };

  const openZoom = (url: string, caption?: string) => {
    setLightboxImageUrl(url);
    setLightboxCaption(caption);
  };

  const applyTextFormat = (format: FormatMarkerType) => {
    const textarea = questionTextareaRef.current;
    const start = textarea?.selectionStart ?? qPertanyaan.length;
    const end = textarea?.selectionEnd ?? qPertanyaan.length;
    const result = toggleInlineFormatOnText(qPertanyaan, start, end, format);
    setQPertanyaan(result.nextText);
    window.requestAnimationFrame(() => {
      if (questionTextareaRef.current) {
        questionTextareaRef.current.focus();
        questionTextareaRef.current.setSelectionRange(result.selectionStart, result.selectionEnd);
      }
    });
  };

  const handleQuestionTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const key = e.key.toLowerCase();
    if (key === 'b') {
      e.preventDefault();
      applyTextFormat('bold');
    } else if (key === 'i') {
      e.preventDefault();
      applyTextFormat('italic');
    } else if (key === 'u') {
      e.preventDefault();
      applyTextFormat('underline');
    }
  };

  const insertTokenAtCursor = (item: MediaLibraryItem) => {
    const cleanName = item.name.replace(/[\]|]/g, ' ').trim() || 'Gambar';
    const token = `[GAMBAR:${item.id}|${cleanName}]`;
    const textarea = questionTextareaRef.current;

    if (textarea) {
      const start = textarea.selectionStart ?? qPertanyaan.length;
      const end = textarea.selectionEnd ?? qPertanyaan.length;
      const prefix = start > 0 && qPertanyaan[start - 1] !== '\n' ? '\n' : '';
      const suffix = end < qPertanyaan.length && qPertanyaan[end] !== '\n' ? '\n' : '';
      const insertion = `${prefix}${token}${suffix}`;
      const nextText = qPertanyaan.slice(0, start) + insertion + qPertanyaan.slice(end);
      setQPertanyaan(nextText);
      window.requestAnimationFrame(() => {
        if (questionTextareaRef.current) {
          const nextPos = start + insertion.length;
          questionTextareaRef.current.focus();
          questionTextareaRef.current.setSelectionRange(nextPos, nextPos);
        }
      });
    } else {
      setQPertanyaan(prev => (prev.trim() ? `${prev.trimEnd()}\n${token}` : token));
    }
  };

  const handleQuickUploadAndInsertText = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingInlineImage(true);
    try {
      const meta = await processQuestionImageFileWithMeta(file, { maxDimension: 1200, quality: 0.84 });
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Gambar Soal';
      const newItem: MediaLibraryItem = {
        id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: baseName,
        category: 'Umum',
        dataUrl: meta.dataUrl,
        width: meta.width,
        height: meta.height,
        sizeBytes: meta.sizeBytes,
        uploadedBy: currentUser?.name || 'Guru',
        createdAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
      };
      addMediaLibraryItems([newItem]);
      insertTokenAtCursor(newItem);
      showToast('Gambar diunggah ke Pustaka Gambar dan disisipkan ke editor teks!', 'success');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menyisipkan gambar ke teks soal.';
      showToast(message, 'error');
    } finally {
      setIsUploadingInlineImage(false);
    }
  };

  const handleMediaLibrarySelect = (item: MediaLibraryItem) => {
    if (mediaPickerState.mode === 'insert-text') {
      insertTokenAtCursor(item);
      showToast(`Gambar "${item.name}" disisipkan ke teks soal.`, 'success');
    } else if (mediaPickerState.mode === 'stem') {
      setQMediaUrl(item.dataUrl);
      setStemImageError(false);
      showToast(`Gambar "${item.name}" dipilih sebagai Gambar Utama Soal.`, 'success');
    } else if (mediaPickerState.mode === 'option' && mediaPickerState.optionId) {
      const targetOptId = mediaPickerState.optionId;
      setQOptions(prev => prev.map(o => (o.id === targetOptId ? { ...o, image: item.dataUrl } : o)));
      showToast(`Gambar "${item.name}" dipilih untuk Opsi ${targetOptId}.`, 'success');
    }
    setMediaPickerState({ isOpen: false, mode: 'manage' });
  };

  const buildDraftQuestionForPreview = (): Question => {
    const safeMediaUrl = qMediaUrl.trim() ? sanitizeImageSrc(qMediaUrl.trim()) : undefined;
    return {
      id: editingQuestion ? editingQuestion.id : 'draft-preview',
      bankId: activeBank?.id || '',
      nomorUrut: editingQuestion ? editingQuestion.nomorUrut : bankQuestions.length + 1,
      tipe: qTipe,
      pertanyaan: qPertanyaan.trim() || '(Teks pertanyaan belum diisi)',
      rumusMath: qRumusMath.trim() || undefined,
      bobot: Number.isFinite(Number(qBobot)) && Number(qBobot) >= 0 ? Math.round(Number(qBobot) * 100) / 100 : 10,
      tingkatKesulitan: qDifficulty,
      materi: qMateri.trim() || undefined,
      kompetensi: qKompetensi.trim() || undefined,
      mediaType: safeMediaUrl ? 'image' : undefined,
      mediaUrl: safeMediaUrl,
      options:
        qTipe === 'pilihan_ganda' ||
        qTipe === 'pilihan_ganda_kompleks' ||
        (qTipe === 'menjodohkan' && qMatchingMode === 'options')
          ? qOptions
              .filter(o => o.text.trim().length > 0 || Boolean(sanitizeImageSrc(o.image)))
              .map(o => ({ ...o, text: o.text.trim(), image: sanitizeImageSrc(o.image) }))
          : undefined,
      trueFalseStatements:
        qTipe === 'benar_salah'
          ? qTFStatements.filter(s => s.statement.trim().length > 0)
          : undefined,
      matchingPairs:
        qTipe === 'menjodohkan' && qMatchingMode === 'pairs'
          ? qMatchingPairs
              .filter(p => p.premise.trim().length > 0 || p.match.trim().length > 0)
              .map(p => ({ ...p, premise: p.premise.trim(), match: p.match.trim() }))
          : undefined,
      kunciJawabanSingkat:
        qTipe === 'isian_singkat'
          ? qShortAnswers.split(',').map(s => s.trim()).filter(Boolean)
          : undefined,
      rubrikEssay: qTipe === 'essay' ? qRubrikEssay : undefined
    };
  };

  const openDraftPreview = () => {
    setIsDraftPreview(true);
    setPreviewQuestion(buildDraftQuestionForPreview());
  };

  const handleStemImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingStemImage(true);
    try {
      const dataUrl = await processQuestionImageFile(file, { maxDimension: 1200, quality: 0.84 });
      setQMediaUrl(dataUrl);
      setStemImageError(false);
      showToast('Gambar soal berhasil diunggah dan dikompresi!', 'success');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal mengunggah gambar soal.';
      showToast(message, 'error');
    } finally {
      setIsUploadingStemImage(false);
    }
  };

  const handleOptionImageUpload = async (optionId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingOptionId(optionId);
    try {
      const dataUrl = await processQuestionImageFile(file, { maxDimension: 600, quality: 0.82 });
      setQOptions(prev => prev.map(o => (o.id === optionId ? { ...o, image: dataUrl } : o)));
      showToast(`Gambar opsi ${optionId} berhasil ditambahkan!`, 'success');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : `Gagal mengunggah gambar opsi ${optionId}.`;
      showToast(message, 'error');
    } finally {
      setUploadingOptionId(null);
    }
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qPertanyaan.trim()) {
      showToast('Teks pertanyaan tidak boleh kosong!', 'error');
      return;
    }
    if (!activeBank) {
      showToast('Pilih bank soal terlebih dahulu!', 'error');
      return;
    }

    const rawMediaUrl = qMediaUrl.trim();
    const safeMediaUrl = rawMediaUrl ? sanitizeImageSrc(rawMediaUrl) : undefined;
    if (rawMediaUrl && !safeMediaUrl) {
      showToast('URL atau format gambar soal tidak valid. Gunakan unggah berkas atau URL http/https.', 'error');
      return;
    }

    const nextNomor = editingQuestion ? editingQuestion.nomorUrut : bankQuestions.length + 1;

    let finalOptions: QuestionOption[] | undefined = undefined;
    let finalTF: TrueFalseStatement[] | undefined = undefined;
    let finalMatching: MatchingPair[] | undefined = undefined;
    let finalShort: string[] | undefined = undefined;
    let finalEssayRubrik: string | undefined = undefined;

    if (qTipe === 'pilihan_ganda' || qTipe === 'pilihan_ganda_kompleks') {
      finalOptions = qOptions
        .filter(o => o.text.trim().length > 0 || Boolean(sanitizeImageSrc(o.image)))
        .map(o => ({
          ...o,
          text: o.text.trim(),
          image: sanitizeImageSrc(o.image)
        }));
      if (finalOptions.length < 2) {
        showToast('Minimal masukkan 2 pilihan jawaban (teks atau gambar) untuk soal pilihan ganda!', 'error');
        return;
      }
    } else if (qTipe === 'benar_salah') {
      const seenIds = new Set<string>();
      finalTF = qTFStatements
        .filter(s => s.statement.trim().length > 0)
        .map(s => {
          const cleanId = s.id && !seenIds.has(s.id) ? s.id : createStatementId();
          seenIds.add(cleanId);
          return {
            id: cleanId,
            statement: s.statement.trim(),
            correctValue: Boolean(s.correctValue)
          };
        });
      if (finalTF.length < 1) {
        showToast('Minimal masukkan 1 pernyataan untuk soal Benar / Salah!', 'error');
        return;
      }
    } else if (qTipe === 'menjodohkan') {
      if (qMatchingMode === 'options') {
        finalOptions = qOptions
          .filter(o => o.text.trim().length > 0 || Boolean(sanitizeImageSrc(o.image)))
          .map(o => ({
            ...o,
            text: o.text.trim(),
            image: sanitizeImageSrc(o.image)
          }));
        if (finalOptions.length < 2) {
          showToast('Minimal masukkan 2 opsi pasangan jawaban untuk soal Menjodohkan!', 'error');
          return;
        }
        if (!finalOptions.some(o => o.isCorrect)) {
          showToast('Tentukan minimal 1 kunci jawaban yang benar!', 'error');
          return;
        }
      } else {
        const hasPartialRow = qMatchingPairs.some(
          p =>
            (p.premise.trim().length > 0 && p.match.trim().length === 0) ||
            (p.premise.trim().length === 0 && p.match.trim().length > 0)
        );
        if (hasPartialRow) {
          showToast('Lengkapi kedua kolom (Premis dan Pasangan Jawaban) pada setiap baris yang diisi!', 'error');
          return;
        }
        const seenMatchIds = new Set<string>();
        finalMatching = qMatchingPairs
          .filter(p => p.premise.trim().length > 0 && p.match.trim().length > 0)
          .map(p => {
            const cleanId = p.id && !seenMatchIds.has(p.id) ? p.id : createMatchingPairId();
            seenMatchIds.add(cleanId);
            return {
              id: cleanId,
              premise: p.premise.trim(),
              match: p.match.trim()
            };
          });
        if (finalMatching.length < 2) {
          showToast('Minimal masukkan 2 pasangan (Premis & Pasangan Jawaban) untuk soal Menjodohkan!', 'error');
          return;
        }
      }
    } else if (qTipe === 'isian_singkat') {
      finalShort = qShortAnswers.split(',').map(s => s.trim()).filter(s => s.length > 0);
    } else if (qTipe === 'essay') {
      finalEssayRubrik = qRubrikEssay;
    }

    const questionObj: Question = {
      id: editingQuestion ? editingQuestion.id : `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      bankId: activeBank.id,
      nomorUrut: nextNomor,
      tipe: qTipe,
      pertanyaan: qPertanyaan,
      rumusMath: qRumusMath.trim() || undefined,
      bobot: Number.isFinite(Number(qBobot)) && Number(qBobot) >= 0 ? Math.round(Number(qBobot) * 100) / 100 : 10,
      tingkatKesulitan: qDifficulty,
      materi: qMateri.trim() || undefined,
      kompetensi: qKompetensi.trim() || undefined,
      mediaType: safeMediaUrl ? 'image' : undefined,
      mediaUrl: safeMediaUrl,
      options: finalOptions,
      trueFalseStatements: finalTF,
      matchingPairs: finalMatching,
      kunciJawabanSingkat: finalShort,
      rubrikEssay: finalEssayRubrik
    };

    if (editingQuestion) {
      updateQuestion(questionObj);
    } else {
      addQuestion(questionObj);
    }

    setShowQuestionModal(false);
  };

  // Import Excel handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeBank) return;
    try {
      const rows = await parseExcelFile(file);
      const getCol = (row: Record<string, any>, aliases: string[]): string => {
        const entries = Object.entries(row || {});
        for (const alias of aliases) {
          const normAlias = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
          const found = entries.find(
            ([k]) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === normAlias
          );
          if (found !== undefined && found[1] !== undefined && found[1] !== null) {
            const val = String(found[1]).trim();
            if (val !== '') return val;
          }
        }
        return '';
      };

      const letters = ['A', 'B', 'C', 'D', 'E'];
      const validRows = rows.filter((r: Record<string, any>) => {
        const qText = getCol(r, ['Pertanyaan', 'Soal', 'Butir Soal', 'Pertanyaan Soal']);
        const kunci = getCol(r, ['Kunci Jawaban', 'Kunci', 'Jawaban']);
        const hasOpt = letters.some(l => getCol(r, [`Opsi ${l}`, `Pilihan ${l}`, `Pernyataan ${l}`]) !== '');
        return qText !== '' || hasOpt || kunci !== '';
      });

      if (validRows.length === 0) {
        showToast('Tidak ditemukan baris soal yang valid pada file Excel/CSV!', 'warning');
        return;
      }

      const batchTs = Date.now();
      const imported: Question[] = validRows.map((r: Record<string, any>, idx: number) => {
        const rawTipe = getCol(r, ['Tipe Soal', 'Tipe', 'Jenis Soal']).toLowerCase();
        let tipe: QuestionType = 'pilihan_ganda';
        if (rawTipe === '2' || rawTipe.includes('kompleks')) tipe = 'pilihan_ganda_kompleks';
        else if (rawTipe === '3' || rawTipe.includes('benar') || rawTipe.includes('salah') || rawTipe.includes('true')) tipe = 'benar_salah';
        else if (rawTipe === '4' || rawTipe.includes('jodoh')) tipe = 'menjodohkan';
        else if (rawTipe === '5' || rawTipe.includes('singkat') || rawTipe.includes('isian')) tipe = 'isian_singkat';
        else if (rawTipe === '6' || rawTipe.includes('essay') || rawTipe.includes('uraian')) tipe = 'essay';

        let options: QuestionOption[] | undefined = undefined;
        let trueFalseStatements: TrueFalseStatement[] | undefined = undefined;
        let matchingPairs: MatchingPair[] | undefined = undefined;
        let kunciJawabanSingkat: string[] | undefined = undefined;

        const kunciRaw = getCol(r, ['Kunci Jawaban', 'Kunci', 'Jawaban']);

        if (tipe === 'benar_salah') {
          const stmtTexts = letters
            .map((letter, sIdx) => ({
              letter,
              text: getCol(r, [`Opsi ${letter}`, `Pernyataan ${sIdx + 1}`, `Pernyataan ${letter}`])
            }))
            .filter(item => item.text.length > 0);

          const rawKunciTokens = kunciRaw
            .split(/[,;|]/)
            .map(t => t.trim().toUpperCase())
            .filter(Boolean);

          const usesLetterKeys =
            rawKunciTokens.length > 0 &&
            rawKunciTokens.every(tok => letters.includes(tok));

          trueFalseStatements = stmtTexts.map((item, sIdx) => {
            let correctValue = false;
            if (usesLetterKeys) {
              correctValue = rawKunciTokens.includes(item.letter);
            } else {
              const tok = rawKunciTokens[sIdx] || '';
              correctValue =
                tok === 'B' ||
                tok === 'BENAR' ||
                tok === 'TRUE' ||
                tok === 'T' ||
                tok === 'YA' ||
                tok === '1';
            }
            return {
              id: `stmt-${batchTs}-${idx}-${sIdx + 1}`,
              statement: item.text,
              correctValue
            };
          });
        } else if (tipe === 'menjodohkan') {
          const parsedPairs: MatchingPair[] = [];
          const splitFirstSep = (text: string): [string, string] | null => {
            const m = text.match(/^(.*?)\s*(?:::|=>|->|\||=)\s*(.+)$/);
            if (!m) return null;
            const left = m[1].trim();
            const right = m[2].trim();
            return left && right ? [left, right] : null;
          };

          letters.forEach((letter, pIdx) => {
            const cell = getCol(r, [`Opsi ${letter}`, `Pasangan ${pIdx + 1}`, `Premis ${pIdx + 1}`]);
            if (!cell) return;
            const split = splitFirstSep(cell);
            if (split) {
              parsedPairs.push({
                id: `m-${batchTs}-${idx}-${pIdx + 1}`,
                premise: split[0],
                match: split[1]
              });
            }
          });

          if (parsedPairs.length > 0) {
            matchingPairs = parsedPairs;
          } else {
            const plainCells = letters
              .map((letter, pIdx) => ({
                letter,
                text: getCol(r, [`Opsi ${letter}`, `Pasangan ${pIdx + 1}`, `Premis ${pIdx + 1}`])
              }))
              .filter(item => item.text.length > 0);

            if (plainCells.length > 0 && kunciRaw) {
              const keyParts = kunciRaw
                .split(/[|;,]/)
                .map(s => s.trim())
                .filter(Boolean);
              const usesLetterKey = keyParts.every(k => letters.includes(k.toUpperCase()));
              if (usesLetterKey) {
                const upperKeys = keyParts.map(k => k.toUpperCase());
                options = plainCells.map(item => ({
                  id: item.letter,
                  text: item.text,
                  isCorrect: upperKeys.includes(item.letter)
                }));
              } else {
                const pairKeyMap = new Map<number, string>();
                keyParts.forEach((part, kIdx) => {
                  const kv = part.match(/^([A-Ea-e]|\d+)\s*(?:::|=>|->|=)\s*(.+)$/);
                  if (kv) {
                    const rawIdx = kv[1].toUpperCase();
                    const numIdx = letters.includes(rawIdx)
                      ? letters.indexOf(rawIdx)
                      : Number(rawIdx) - 1;
                    if (numIdx >= 0) pairKeyMap.set(numIdx, kv[2].trim());
                  } else {
                    pairKeyMap.set(kIdx, part);
                  }
                });
                const mappedPairs: MatchingPair[] = plainCells
                  .map((item, pIdx) => ({
                    id: `m-${batchTs}-${idx}-${pIdx + 1}`,
                    premise: item.text,
                    match: pairKeyMap.get(pIdx) || ''
                  }))
                  .filter(p => p.premise && p.match);
                if (mappedPairs.length > 0) {
                  matchingPairs = mappedPairs;
                }
              }
            }
          }
        } else if (tipe === 'isian_singkat') {
          const rawShort = kunciRaw
            .split(/[|,]/)
            .map(s => s.trim())
            .filter(Boolean);
          if (rawShort.length > 0) kunciJawabanSingkat = rawShort;
        } else if (tipe !== 'essay') {
          const parsedOpts: QuestionOption[] = [];
          const rawKunci = (kunciRaw || 'A')
            .toUpperCase()
            .split(/[,;|]/)
            .map(s => s.trim());
          letters.forEach(letter => {
            const optText = getCol(r, [`Opsi ${letter}`, `Pilihan ${letter}`]);
            if (optText !== '') {
              parsedOpts.push({
                id: letter,
                text: optText,
                isCorrect: rawKunci.includes(letter)
              });
            }
          });
          if (parsedOpts.length > 0) options = parsedOpts;
        }

        const rawDiff = getCol(r, ['Tingkat Kesulitan', 'Kesulitan']);
        const tingkatKesulitan: 'Mudah' | 'Sedang' | 'Sukar' =
          rawDiff.toLowerCase().includes('mudah')
            ? 'Mudah'
            : rawDiff.toLowerCase().includes('sukar') || rawDiff.toLowerCase().includes('sulit')
            ? 'Sukar'
            : 'Sedang';

        return {
          id: `q-imp-${batchTs}-${idx}`,
          bankId: activeBank.id,
          nomorUrut: bankQuestions.length + idx + 1,
          tipe,
          pertanyaan: getCol(r, ['Pertanyaan', 'Soal', 'Butir Soal', 'Pertanyaan Soal']) || 'Pertanyaan Baru',
          rumusMath: getCol(r, ['Rumus / LaTeX', 'Rumus', 'LaTeX']) || undefined,
          bobot: Number(getCol(r, ['Bobot', 'Skor', 'Poin'])) || 10,
          tingkatKesulitan,
          materi: getCol(r, ['Materi', 'Topik']) || activeBank.materi,
          kompetensi: getCol(r, ['Kompetensi', 'KD', 'Capaian Pembelajaran']) || '',
          options,
          trueFalseStatements,
          matchingPairs,
          kunciJawabanSingkat
        };
      });

      importQuestionsList(imported);
    } catch (err) {
      showToast('Gagal mengurai file Excel soal. Periksa format kolom!', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl shadow-sm border border-[var(--cbt-border)] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] rounded-2xl">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--cbt-text-primary)] tracking-tight">Manajemen Bank Soal</h1>
            <p className="text-xs text-[var(--cbt-text-secondary)]">
              Buat dan kelola bank soal lengkap dengan 6 tipe soal, rumus matematika, dan impor Excel.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMediaPickerState({ isOpen: true, mode: 'manage' })}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-body)] border border-[var(--cbt-border-strong)] text-xs font-bold rounded-xl transition-all shadow-xs"
          >
            <FolderOpen className="w-4 h-4 text-[var(--cbt-accent-text)]" />
            <span>Pustaka Gambar ({mediaLibrary.length})</span>
          </button>

          <button
            onClick={() => openBankModal()}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-body)] border border-[var(--cbt-border-strong)] text-xs font-bold rounded-xl transition-all shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Bank Soal</span>
          </button>

          {activeBank && (
            <button
              onClick={() => openQuestionModal()}
              className="flex items-center space-x-1.5 px-4 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl transition-all shadow-sm active:scale-95"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Tambah Butir Soal</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Grid: Bank Selector Left, Questions List Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Bank Soal List (4 Cols) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl shadow-sm border border-[var(--cbt-border)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <span className="text-xs font-bold text-[var(--cbt-text-primary)] uppercase tracking-wider">
                Daftar Bank Soal ({questionBanks.length})
              </span>
              <button
                onClick={() => openBankModal()}
                className="text-xs font-semibold text-[var(--cbt-accent-text)] hover:underline"
              >
                + Tambah
              </button>
            </div>

            {(() => {
              const subjectMap = new Map<string, Subject>(subjects.map(s => [s.id, s]));
              const kelompokOptions = Array.from(
                new Set<string>(
                  questionBanks
                    .map(b => subjectMap.get(b.subjectId)?.kelompok)
                    .filter((k): k is 'Umum' | 'Agama' | 'Peminatan' | 'Muatan Lokal' => Boolean(k))
                )
              );
              const tingkatOptions = Array.from(
                new Set<string>(questionBanks.map(b => String(b.tingkat || '').trim()).filter(Boolean))
              ).sort((a, b) => Number(a) - Number(b));
              const subjectNameOptions = Array.from(
                new Set<string>(questionBanks.map(b => (b.subjectName || '').trim()).filter(Boolean))
              ).sort((a, b) => a.localeCompare(b, 'id'));

              const q = bankSearchQuery.trim().toLowerCase();
              const filteredBanks = questionBanks.filter(b => {
                if (bankCategoryFilter !== 'all') {
                  if (bankCategoryFilter.startsWith('kelompok:')) {
                    const targetKel = bankCategoryFilter.slice('kelompok:'.length);
                    const bankKel = subjectMap.get(b.subjectId)?.kelompok;
                    if (bankKel !== targetKel) return false;
                  } else if (bankCategoryFilter.startsWith('tingkat:')) {
                    const targetTingkat = bankCategoryFilter.slice('tingkat:'.length);
                    if (String(b.tingkat || '').trim() !== targetTingkat) return false;
                  } else if (bankCategoryFilter.startsWith('mapel:')) {
                    const targetMapel = bankCategoryFilter.slice('mapel:'.length);
                    if ((b.subjectName || '').trim() !== targetMapel) return false;
                  }
                }
                if (!q) return true;
                return (
                  b.namaBank.toLowerCase().includes(q) ||
                  b.kodeBank.toLowerCase().includes(q) ||
                  b.subjectName.toLowerCase().includes(q) ||
                  String(b.tingkat).toLowerCase().includes(q) ||
                  (b.materi || '').toLowerCase().includes(q)
                );
              });

              return (
                <>
                  <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center lg:items-stretch xl:items-center gap-2 mt-3">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={bankSearchQuery}
                        onChange={e => setBankSearchQuery(e.target.value)}
                        placeholder="Cari bank soal, kode, atau mapel..."
                        className="w-full pl-8 pr-8 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:outline-none focus:border-[var(--cbt-accent)]"
                        aria-label="Cari Bank Soal"
                      />
                      {bankSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setBankSearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
                          title="Bersihkan pencarian"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <select
                      value={bankCategoryFilter}
                      onChange={e => setBankCategoryFilter(e.target.value)}
                      className="xl:w-40 sm:w-44 px-2.5 py-2 text-xs font-semibold bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:outline-none focus:border-[var(--cbt-accent)] shrink-0"
                      aria-label="Filter Kategori Bank Soal"
                    >
                      <option value="all">Semua Kategori</option>
                      {kelompokOptions.length > 0 && (
                        <optgroup label="Kelompok Mapel">
                          {kelompokOptions.map(k => (
                            <option key={`kelompok:${k}`} value={`kelompok:${k}`}>
                              {k}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {tingkatOptions.length > 0 && (
                        <optgroup label="Tingkat Kelas">
                          {tingkatOptions.map(t => (
                            <option key={`tingkat:${t}`} value={`tingkat:${t}`}>
                              Kelas {t}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {subjectNameOptions.length > 0 && (
                        <optgroup label="Mata Pelajaran">
                          {subjectNameOptions.map(m => (
                            <option key={`mapel:${m}`} value={`mapel:${m}`}>
                              {m}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <div className="space-y-2 mt-3 overflow-y-auto max-h-[520px]">
                    {filteredBanks.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[var(--cbt-text-muted)] bg-[var(--cbt-bg-subtle)] rounded-xl border border-[var(--cbt-border)] space-y-2">
                        <div>
                          {q || bankCategoryFilter !== 'all'
                            ? 'Tidak ada bank soal yang cocok dengan filter atau kata kunci pencarian.'
                            : 'Belum ada bank soal.'}
                        </div>
                        {(q || bankCategoryFilter !== 'all') && (
                          <button
                            type="button"
                            onClick={() => {
                              setBankSearchQuery('');
                              setBankCategoryFilter('all');
                            }}
                            className="text-[11px] font-semibold text-[var(--cbt-accent-text)] hover:underline cursor-pointer"
                          >
                            Reset Filter
                          </button>
                        )}
                      </div>
                    ) : (
                      filteredBanks.map(b => {
                        const isSelected = b.id === activeBank?.id;
                        const totalQ = questions.filter(qItem => qItem.bankId === b.id).length;
                        return (
                          <div
                            key={b.id}
                            onClick={() => setSelectedBankId(b.id)}
                            className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent)] shadow-xs text-[var(--cbt-text-primary)]'
                                : 'bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] border-[var(--cbt-border)] text-[var(--cbt-text-body)]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[10px] font-bold text-[var(--cbt-accent-text)] bg-[var(--cbt-bg-card)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded-md">
                                {b.kodeBank}
                              </span>
                              <div className="flex items-center space-x-1">
                                <button
                                  onClick={e => {
                                    e.stopPropagation();
                                    openBankModal(b);
                                  }}
                                  className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
                                  title="Edit Bank Soal"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setPendingDelete({
                                      type: 'bank',
                                      id: b.id,
                                      label: `Hapus bank soal "${b.namaBank}" beserta seluruh soal di dalamnya?`
                                    });
                                  }}
                                  className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-rose-text)] cursor-pointer"
                                  title="Hapus Bank Soal"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <h3 className="text-xs font-bold text-[var(--cbt-text-primary)] mt-1.5 line-clamp-2">
                              {b.namaBank}
                            </h3>

                            <div className="text-[11px] text-[var(--cbt-text-muted)] mt-1 flex items-center justify-between">
                              <span>{b.subjectName} (Kls {b.tingkat})</span>
                              <span className="font-bold text-[var(--cbt-text-secondary)] font-mono">{totalQ} Butir Soal</span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>

        {/* Right: Questions Explorer in Active Bank (8 Cols) */}
        <div className="lg:col-span-8 space-y-4">
          {activeBank ? (
            <>
              {/* Active Bank Header Card */}
              <div className="bg-[var(--cbt-bg-card)] p-4 sm:p-5 rounded-2xl shadow-sm border border-[var(--cbt-border)]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[var(--cbt-border)] gap-2">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-[var(--cbt-accent-text)] uppercase bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded">
                      {activeBank.kodeBank}
                    </span>
                    <h2 className="text-base font-bold text-[var(--cbt-text-primary)] mt-1">
                      {activeBank.namaBank}
                    </h2>
                    <p className="text-xs text-[var(--cbt-text-secondary)]">
                      Mapel: {activeBank.subjectName} | Guru: {activeBank.guruName} | Materi: {activeBank.materi}
                    </p>
                  </div>

                  {/* Excel & Kisi-Kisi Tools for this Bank */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        if (bankQuestions.length === 0) {
                          showToast('Tambahkan minimal 1 butir soal sebelum melihat kisi-kisi.', 'warning');
                          return;
                        }
                        generateKisiKisiForBank(activeBank.id, { forceRegenerate: false });
                        if (onNavigateToKisiKisi) {
                          onNavigateToKisiKisi(activeBank.id);
                        }
                      }}
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-[var(--cbt-accent-soft)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0"
                      title="Selesai membuat soal & buka Kisi-Kisi Soal otomatis"
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      <span>Selesai & Lihat Kisi-Kisi</span>
                    </button>

                    <button
                      onClick={() => exportQuestionsToExcel(bankQuestions, activeBank.namaBank)}
                      className="flex items-center space-x-1 px-3 py-1.5 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-body)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-lg transition-colors"
                      title="Export Butir Soal ke Excel"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export</span>
                    </button>

                    <label className="flex items-center space-x-1 px-3 py-1.5 bg-[var(--cbt-accent-soft)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-accent-text)] text-xs font-semibold rounded-lg cursor-pointer transition-colors border border-[var(--cbt-accent-border)]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import Excel</span>
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        className="hidden"
                        onChange={handleFileUpload}
                      />
                    </label>

                    <button
                      onClick={downloadQuestionTemplate}
                      className="p-1.5 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
                      title="Download Template Excel Soal"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[var(--cbt-accent-text)]" />
                    </button>
                  </div>
                </div>

                {/* Auto Kisi-Kisi Sync Info Strip */}
                {bankQuestions.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-[var(--cbt-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center space-x-2 text-[var(--cbt-text-secondary)]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--cbt-accent-text)] shrink-0" />
                      <span>
                        Kisi-kisi soal otomatis tersinkron ({kisiKisiList.find(k => k.bankId === activeBank.id)?.items.length || bankQuestions.length} indikator dari {bankQuestions.length} soal)
                      </span>
                    </div>
                    {onNavigateToKisiKisi && (
                      <button
                        onClick={() => {
                          generateKisiKisiForBank(activeBank.id, { silent: true });
                          onNavigateToKisiKisi(activeBank.id);
                        }}
                        className="text-[var(--cbt-accent-text)] hover:underline font-semibold text-left sm:text-right whitespace-nowrap shrink-0"
                      >
                        Buka Menu Kisi-Kisi Soal →
                      </button>
                    )}
                  </div>
                )}

                {/* Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mt-3">
                  <div className="sm:col-span-8 relative">
                    <Search className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Cari butir pertanyaan atau materi..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-lg text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:border-[var(--cbt-accent)] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      value={filterType}
                      onChange={e => setFilterType(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-lg text-[var(--cbt-text-primary)] focus:border-[var(--cbt-accent)] focus:outline-none"
                    >
                      <option value="all">Semua Tipe Soal</option>
                      <option value="pilihan_ganda">Pilihan Ganda</option>
                      <option value="pilihan_ganda_kompleks">PG Kompleks</option>
                      <option value="benar_salah">Benar / Salah</option>
                      <option value="menjodohkan">Menjodohkan</option>
                      <option value="isian_singkat">Isian Singkat</option>
                      <option value="essay">Essay / Uraian</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Questions List */}
              <div className="space-y-3">
                {filteredQuestions.length > 0 ? (
                  filteredQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="bg-[var(--cbt-bg-card)] p-4 sm:p-5 rounded-2xl shadow-sm border border-[var(--cbt-border)] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center flex-wrap gap-2">
                          <span className="px-2.5 py-0.5 bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] font-bold text-xs rounded-md">
                            Soal #{idx + 1}
                          </span>
                          <span className="text-[11px] font-semibold text-[var(--cbt-text-secondary)] bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] px-2 py-0.5 rounded uppercase">
                            {q.tipe.replace(/_/g, ' ')}
                          </span>
                          <span className="text-[11px] font-medium text-[var(--cbt-text-muted)]">
                            Bobot: {q.bobot} Poin
                          </span>
                          <span className="text-[11px] font-semibold text-[var(--cbt-amber-text)] bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] px-2 py-0.5 rounded">
                            {q.tingkatKesulitan}
                          </span>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center space-x-1">
                          <button
                            onClick={() => setPreviewQuestion(q)}
                            className="p-1.5 text-[var(--cbt-text-muted)] hover:bg-[var(--cbt-bg-elevated)] hover:text-[var(--cbt-accent-text)] rounded-lg transition-colors"
                            title="Preview Tampilan Siswa"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => duplicateQuestion(q.id)}
                            className="p-1.5 text-[var(--cbt-text-muted)] hover:bg-[var(--cbt-bg-elevated)] hover:text-[var(--cbt-blue-text)] rounded-lg transition-colors"
                            title="Duplikasi Soal"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openQuestionModal(q)}
                            className="p-1.5 text-[var(--cbt-text-muted)] hover:bg-[var(--cbt-bg-elevated)] hover:text-[var(--cbt-amber-text)] rounded-lg transition-colors"
                            title="Edit Soal"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                type: 'question',
                                id: q.id,
                                label: `Hapus butir soal #${q.nomorUrut} ini dari bank soal?`
                              })
                            }
                            className="p-1.5 text-[var(--cbt-text-muted)] hover:bg-[var(--cbt-bg-elevated)] hover:text-[var(--cbt-rose-text)] rounded-lg transition-colors cursor-pointer"
                            title="Hapus Soal"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Question Text with Inline Pustaka Images */}
                      <QuestionContentRenderer
                        text={q.pertanyaan}
                        mediaLibrary={mediaLibrary}
                        className="text-xs sm:text-sm text-[var(--cbt-text-primary)] font-medium"
                        onZoomImage={openZoom}
                        imageMaxHeightClass="max-h-48"
                      />

                      {/* Question Image if present */}
                      {(() => {
                        const safeStemImg = (!q.mediaType || q.mediaType === 'image') ? sanitizeImageSrc(q.mediaUrl) : undefined;
                        if (!safeStemImg) return null;
                        return (
                          <div className="relative inline-block max-w-sm rounded-xl overflow-hidden border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-subtle)] group">
                            <img
                              src={safeStemImg}
                              alt={`Gambar soal #${q.nomorUrut}`}
                              referrerPolicy="no-referrer"
                              onClick={() => openZoom(safeStemImg, `Gambar Soal #${q.nomorUrut}`)}
                              className="max-h-48 w-auto max-w-full object-contain cursor-zoom-in"
                            />
                            <button
                              type="button"
                              onClick={() => openZoom(safeStemImg, `Gambar Soal #${q.nomorUrut}`)}
                              className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Perbesar Gambar"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })()}

                      {/* Math LaTeX box if present */}
                      {q.rumusMath && (
                        <div className="p-2.5 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-lg font-mono text-xs text-[var(--cbt-accent-text)] font-semibold">
                          LaTeX: {q.rumusMath}
                        </div>
                      )}

                      {/* Options Summary for PG */}
                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          {q.options.map(opt => {
                            const safeOptImg = sanitizeImageSrc(opt.image);
                            return (
                              <div
                                key={opt.id}
                                className={`p-2 rounded-lg text-xs border flex items-start space-x-2 ${
                                  opt.isCorrect
                                    ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent)] font-bold text-[var(--cbt-accent-text)]'
                                    : 'bg-[var(--cbt-bg-subtle)] border-[var(--cbt-border)] text-[var(--cbt-text-body)]'
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 rounded-full border flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5 ${
                                    opt.isCorrect
                                      ? 'bg-[var(--cbt-accent)] text-white border-[var(--cbt-accent)]'
                                      : 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-secondary)] border-[var(--cbt-border-strong)]'
                                  }`}
                                >
                                  {opt.id}
                                </span>
                                <div className="min-w-0 flex-1 space-y-1">
                                  {opt.text && (
                                    <div className="truncate">
                                      <FormattedQuestionText text={opt.text} />
                                    </div>
                                  )}
                                  {safeOptImg && (
                                    <img
                                      src={safeOptImg}
                                      alt={`Gambar opsi ${opt.id}`}
                                      referrerPolicy="no-referrer"
                                      onClick={() => openZoom(safeOptImg, `Opsi ${opt.id}`)}
                                      className="h-14 w-auto max-w-full object-contain rounded-md border border-[var(--cbt-border)] bg-[var(--cbt-bg-card)] cursor-zoom-in"
                                    />
                                  )}
                                  {!opt.text && !safeOptImg && <span className="text-[var(--cbt-text-muted)] italic">(Kosong)</span>}
                                </div>
                                {opt.isCorrect && <span className="ml-auto text-[var(--cbt-accent-text)] text-[10px] shrink-0">✓ Kunci</span>}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Statements Summary for Benar / Salah */}
                      {q.tipe === 'benar_salah' && (
                        q.trueFalseStatements && q.trueFalseStatements.length > 0 ? (
                          <div className="border border-[var(--cbt-border)] rounded-xl overflow-hidden text-xs">
                            <div className="divide-y divide-[var(--cbt-border)]">
                              {q.trueFalseStatements.map((stmt, sIdx) => (
                                <div
                                  key={`${q.id}-${stmt.id}-${sIdx}`}
                                  className="px-3 py-2 bg-[var(--cbt-bg-subtle)] flex items-center justify-between gap-3"
                                >
                                  <div className="flex items-start gap-2 min-w-0">
                                    <span className="font-mono font-bold text-[var(--cbt-text-muted)] shrink-0">
                                      {sIdx + 1}.
                                    </span>
                                    <span className="text-[var(--cbt-text-body)] break-words">
                                      <FormattedQuestionText text={stmt.statement} />
                                    </span>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-md font-bold text-[10px] shrink-0 border ${
                                      stmt.correctValue
                                        ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                                        : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                                    }`}
                                  >
                                    Kunci: {stmt.correctValue ? 'BENAR' : 'SALAH'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-xl bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-[11px] font-semibold text-[var(--cbt-amber-text)]">
                            Belum ada daftar pernyataan. Klik Edit untuk menambahkan pernyataan Benar/Salah.
                          </div>
                        )
                      )}

                      {/* Matching Pairs Summary for Menjodohkan */}
                      {q.tipe === 'menjodohkan' && (
                        q.matchingPairs && q.matchingPairs.length > 0 ? (
                          <div className="border border-[var(--cbt-border)] rounded-xl overflow-hidden text-xs">
                            <div className="divide-y divide-[var(--cbt-border)]">
                              {q.matchingPairs.map((pair, pIdx) => (
                                <div
                                  key={`${q.id}-${pair.id}-${pIdx}`}
                                  className="px-3 py-2 bg-[var(--cbt-bg-subtle)] grid grid-cols-1 sm:grid-cols-12 items-center gap-2"
                                >
                                  <div className="sm:col-span-6 flex items-start gap-2 min-w-0">
                                    <span className="font-mono font-bold text-[var(--cbt-text-muted)] shrink-0">
                                      {pIdx + 1}.
                                    </span>
                                    <span className="text-[var(--cbt-text-body)] break-words">
                                      <FormattedQuestionText text={pair.premise} />
                                    </span>
                                  </div>
                                  <div className="sm:col-span-6 sm:text-right">
                                    <span className="inline-block px-2 py-0.5 rounded-md font-bold text-[11px] bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] break-words">
                                      → <FormattedQuestionText text={pair.match} />
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : q.options && q.options.length > 0 ? null : (
                          <div className="p-2.5 rounded-xl bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-[11px] font-semibold text-[var(--cbt-amber-text)]">
                            Belum ada pasangan menjodohkan. Klik Edit untuk menambahkan pasangan premis &amp; jawaban.
                          </div>
                        )
                      )}
                    </div>
                  ))
                ) : (
                  <div className="bg-[var(--cbt-bg-card)] p-12 rounded-2xl border border-[var(--cbt-border)] text-center text-[var(--cbt-text-muted)]">
                    Belum ada butir soal pada bank ini. Klik "Tambah Butir Soal" atau gunakan "Import Excel".
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-[var(--cbt-bg-card)] p-12 rounded-2xl border border-[var(--cbt-border)] text-center text-[var(--cbt-text-muted)]">
              Pilih bank soal di kolom kiri atau buat bank soal baru.
            </div>
          )}
        </div>
      </div>

      {/* Modal: Create/Edit Bank Soal */}
      {showBankModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveBank}
            className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-[var(--cbt-border-strong)] animate-in fade-in zoom-in-95 duration-150 space-y-4 text-[var(--cbt-text-body)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">
                {editingBank ? 'Edit Bank Soal' : 'Buat Bank Soal Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowBankModal(false)}
                className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Kode Bank Soal</label>
                <input
                  type="text"
                  required
                  value={bankKode}
                  onChange={e => setBankKode(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl font-mono focus:border-[var(--cbt-accent)] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Tingkat Kelas</label>
                <select
                  value={bankTingkat}
                  onChange={e => setBankTingkat(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                >
                  <option value="7">Kelas VII (7) MTs</option>
                  <option value="8">Kelas VIII (8) MTs</option>
                  <option value="9">Kelas IX (9) MTs</option>
                  <option value="10">Kelas X (10) MA</option>
                  <option value="11">Kelas XI (11) MA</option>
                  <option value="12">Kelas XII (12) MA</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Nama Bank Soal</label>
              <input
                type="text"
                required
                value={bankNama}
                onChange={e => setBankNama(e.target.value)}
                placeholder="Contoh: Bank Soal Asesmen Madrasah Matematika 2026"
                className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Mata Pelajaran</label>
              <select
                value={bankSubjectId}
                onChange={e => setBankSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              >
                {subjects
                  .filter(s => s.status !== 'nonaktif' || s.id === bankSubjectId)
                  .map(s => (
                    <option key={s.id} value={s.id}>
                      {s.kode} - {s.namaMataPelajaran} ({s.kelompok})
                      {s.status === 'nonaktif' ? ' [Nonaktif]' : ''}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Cakupan Materi / KD</label>
              <textarea
                rows={3}
                value={bankMateri}
                onChange={e => setBankMateri(e.target.value)}
                placeholder="Tuliskan ringkasan materi atau KD..."
                className="w-full p-3 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              />
            </div>

            <div className="pt-3 border-t border-[var(--cbt-border)] flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowBankModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-md transition-all"
              >
                Simpan Bank Soal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Create/Edit Question with 6 Types */}
      {showQuestionModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveQuestion}
            className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-3xl w-full p-6 border border-[var(--cbt-border-strong)] max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-150 text-[var(--cbt-text-body)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">
                {editingQuestion ? 'Edit Butir Soal' : 'Tambah Butir Soal Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowQuestionModal(false)}
                className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {/* Type, Bobot, Difficulty */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Tipe Soal</label>
                  <select
                    value={qTipe}
                    onChange={e => {
                      const nextTipe = e.target.value as QuestionType;
                      setQTipe(nextTipe);
                      if (nextTipe === 'benar_salah' && qTFStatements.length === 0) {
                        setQTFStatements(createDefaultTFStatements());
                      }
                      if (nextTipe === 'menjodohkan') {
                        if (qMatchingPairs.length === 0) {
                          setQMatchingPairs(createDefaultMatchingPairs());
                        }
                        if (!editingQuestion || editingQuestion.tipe !== 'menjodohkan') {
                          setQMatchingMode('pairs');
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  >
                    <option value="pilihan_ganda">1. Pilihan Ganda (Tunggal)</option>
                    <option value="pilihan_ganda_kompleks">2. PG Kompleks (Multi Checkbox)</option>
                    <option value="benar_salah">3. Benar / Salah (Pernyataan)</option>
                    <option value="menjodohkan">4. Menjodohkan (Matching Pairs)</option>
                    <option value="isian_singkat">5. Isian Singkat</option>
                    <option value="essay">6. Essay / Uraian</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Bobot Poin</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step="any"
                    value={qBobot}
                    onChange={e => {
                      const v = Number(e.target.value);
                      setQBobot(e.target.value === '' ? 0 : Number.isFinite(v) && v >= 0 ? v : 0);
                    }}
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl font-bold font-mono focus:border-[var(--cbt-accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Tingkat Kesulitan</label>
                  <select
                    value={qDifficulty}
                    onChange={e => setQDifficulty(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  >
                    <option value="Mudah">Mudah</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Sukar">Sukar</option>
                  </select>
                </div>
              </div>

              {/* Question Text with Formatting & Inline Image Insertion Toolbar */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)]">
                    Teks Pertanyaan
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div
                      className="inline-flex items-center rounded-lg border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-subtle)] p-0.5"
                      role="group"
                      aria-label="Pemformatan Teks Soal"
                    >
                      <button
                        type="button"
                        onClick={() => applyTextFormat('bold')}
                        title="Tebal / Bold (Ctrl+B)"
                        aria-label="Bold"
                        className="p-1.5 rounded-md text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)] hover:text-[var(--cbt-accent-text)] transition-colors"
                      >
                        <Bold className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => applyTextFormat('italic')}
                        title="Miring / Italic (Ctrl+I)"
                        aria-label="Italic"
                        className="p-1.5 rounded-md text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)] hover:text-[var(--cbt-accent-text)] transition-colors"
                      >
                        <Italic className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => applyTextFormat('underline')}
                        title="Garis Bawah / Underline (Ctrl+U)"
                        aria-label="Underline"
                        className="p-1.5 rounded-md text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)] hover:text-[var(--cbt-accent-text)] transition-colors"
                      >
                        <Underline className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMediaPickerState({ isOpen: true, mode: 'insert-text' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-border-strong)] text-[11px] font-bold text-[var(--cbt-accent-text)] transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Sisipkan dari Pustaka</span>
                    </button>
                    <label
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                        isUploadingInlineImage
                          ? 'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] border-[var(--cbt-border)] cursor-wait'
                          : 'bg-[var(--cbt-accent-soft)] hover:bg-[var(--cbt-accent)] hover:text-white text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                      }`}
                    >
                      {isUploadingInlineImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5" />
                      )}
                      <span>Upload &amp; Sisipkan di Teks</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        disabled={isUploadingInlineImage}
                        onChange={handleQuickUploadAndInsertText}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <textarea
                  ref={questionTextareaRef}
                  rows={4}
                  required
                  value={qPertanyaan}
                  onChange={e => setQPertanyaan(e.target.value)}
                  onKeyDown={handleQuestionTextareaKeyDown}
                  placeholder="Ketik butir soal di sini... Blok teks lalu klik B / I / U (atau Ctrl+B / Ctrl+I / Ctrl+U) untuk memformat teks, atau sisipkan gambar."
                  className="w-full p-3 text-xs sm:text-sm bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                />
                {hasInlineTextFormatting(qPertanyaan) && (
                  <div className="p-3 rounded-xl bg-[var(--cbt-bg-subtle)]/70 border border-[var(--cbt-border)] space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--cbt-text-muted)]">
                      Pratinjau Teks Terformat:
                    </div>
                    <QuestionContentRenderer
                      text={qPertanyaan}
                      mediaLibrary={mediaLibrary}
                      className="text-xs sm:text-sm text-[var(--cbt-text-primary)]"
                      onZoomImage={url => openZoom(url, 'Pratinjau Gambar Soal')}
                      imageMaxHeightClass="max-h-40"
                    />
                  </div>
                )}
                {(() => {
                  const embeddedTokens = extractInlineImageTokens(qPertanyaan);
                  if (embeddedTokens.length === 0) return null;
                  return (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {embeddedTokens.map((tok, idx) => {
                        const found = mediaLibrary.find(m => m.id === tok.id);
                        const safeSrc = sanitizeImageSrc(found?.dataUrl);
                        return (
                          <div
                            key={`${tok.id}-${idx}`}
                            className="inline-flex items-center gap-2 px-2 py-1 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] text-[11px]"
                          >
                            {safeSrc && (
                              <img
                                src={safeSrc}
                                alt={tok.caption || found?.name}
                                onClick={() => openZoom(safeSrc, tok.caption || found?.name)}
                                className="w-7 h-7 object-contain rounded border border-[var(--cbt-border)] bg-[var(--cbt-bg-card)] cursor-zoom-in"
                              />
                            )}
                            <span className="font-semibold text-[var(--cbt-text-primary)] max-w-[140px] truncate">
                              {tok.caption || found?.name || tok.id}
                            </span>
                            <button
                              type="button"
                              onClick={() => setQPertanyaan(prev => prev.replace(tok.raw, '').replace(/\n{3,}/g, '\n\n').trim())}
                              className="text-[var(--cbt-text-muted)] hover:text-[var(--cbt-rose-text)]"
                              title="Hapus gambar ini dari teks"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Formula LaTeX */}
              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Rumus / Formula LaTeX (Opsional)</label>
                <input
                  type="text"
                  value={qRumusMath}
                  onChange={e => setQRumusMath(e.target.value)}
                  placeholder="Contoh: \sqrt{a^2 + b^2}"
                  className="w-full px-3 py-2 text-xs font-mono bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-accent-text)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                />
              </div>

              {/* Gambar Soal (Upload Langsung, Pustaka, atau URL) */}
              <div className="p-3.5 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[var(--cbt-text-primary)] flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[var(--cbt-accent-text)]" />
                    <span>Gambar Utama Soal (Opsional)</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMediaPickerState({ isOpen: true, mode: 'stem' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-accent-text)] border border-[var(--cbt-border-strong)] transition-all"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Pilih dari Pustaka</span>
                    </button>
                    <label
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        isUploadingStemImage
                          ? 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-muted)] border-[var(--cbt-border)] cursor-wait'
                          : 'bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white border-transparent shadow-xs'
                      }`}
                    >
                      {isUploadingStemImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{qMediaUrl ? 'Ganti Gambar' : 'Upload dari Perangkat'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        disabled={isUploadingStemImage}
                        onChange={handleStemImageUpload}
                        className="hidden"
                      />
                    </label>
                    {qMediaUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setQMediaUrl('');
                          setStemImageError(false);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[var(--cbt-rose-text)] bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] hover:opacity-90"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>

                {qMediaUrl.startsWith('data:image/') ? (
                  <div className="px-3 py-2 rounded-xl bg-[var(--cbt-bg-card)] border border-[var(--cbt-border)] text-[11px] font-medium text-[var(--cbt-accent-text)] flex items-center justify-between gap-2">
                    <span>Gambar diunggah dari perangkat (otomatis dioptimalkan untuk mode luring).</span>
                  </div>
                ) : (
                  <input
                    type="text"
                    value={qMediaUrl}
                    onChange={e => {
                      setQMediaUrl(e.target.value);
                      setStemImageError(false);
                    }}
                    placeholder="Atau tempel URL gambar (https://...)"
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  />
                )}

                {(() => {
                  const previewSrc = sanitizeImageSrc(qMediaUrl);
                  if (!qMediaUrl.trim()) return null;
                  if (!previewSrc) {
                    return (
                      <div className="p-2.5 rounded-xl bg-[var(--cbt-rose-bg)] border border-[var(--cbt-rose-border)] text-[11px] font-semibold text-[var(--cbt-rose-text)]">
                        URL gambar tidak valid. Pastikan memakai URL http/https atau unggah file gambar PNG/JPG/WEBP/GIF.
                      </div>
                    );
                  }
                  return (
                    <div className="pt-1">
                      {stemImageError ? (
                        <div className="p-2.5 rounded-xl bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-[11px] font-semibold text-[var(--cbt-amber-text)]">
                          Gambar tidak dapat dimuat dari tautan tersebut. Coba unggah langsung dari perangkat.
                        </div>
                      ) : (
                        <div className="relative inline-block rounded-xl overflow-hidden border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-card)] p-1.5 group">
                          <img
                            src={previewSrc}
                            alt="Preview gambar soal"
                            referrerPolicy="no-referrer"
                            onError={() => setStemImageError(true)}
                            onClick={() => openZoom(previewSrc, 'Preview Gambar Utama Soal')}
                            className="max-h-52 w-auto max-w-full object-contain rounded-lg cursor-zoom-in"
                          />
                          <button
                            type="button"
                            onClick={() => openZoom(previewSrc, 'Preview Gambar Utama Soal')}
                            className="absolute bottom-2.5 right-2.5 p-1.5 rounded-lg bg-black/60 text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                            title="Zoom Gambar"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Materi & Kompetensi untuk Kisi-Kisi Otomatis */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">
                    Materi Pokok (Untuk Kisi-Kisi)
                  </label>
                  <input
                    type="text"
                    value={qMateri}
                    onChange={e => setQMateri(e.target.value)}
                    placeholder="Contoh: Teorema Pythagoras (Otomatis jika kosong)"
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">
                    Kompetensi / CP (Opsional, auto-generate jika kosong)
                  </label>
                  <input
                    type="text"
                    value={qKompetensi}
                    onChange={e => setQKompetensi(e.target.value)}
                    placeholder="Contoh: Penerapan Teorema Pythagoras pada bangun datar"
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  />
                </div>
              </div>

              {/* Dynamic Sub-forms based on Type */}

              {/* 1, 2, & Single-Option Menjodohkan */}
              {(qTipe === 'pilihan_ganda' ||
                qTipe === 'pilihan_ganda_kompleks' ||
                (qTipe === 'menjodohkan' && qMatchingMode === 'options')) && (
                <div className="p-4 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] space-y-3">
                  <div className="text-xs font-bold text-[var(--cbt-text-primary)] flex items-center justify-between gap-2">
                    <span>
                      {qTipe === 'menjodohkan'
                        ? 'Opsi Pasangan Jawaban (Mode Pilihan Tunggal)'
                        : 'Pilihan Opsi Jawaban'}
                    </span>
                    <span className="text-[11px] text-[var(--cbt-text-muted)]">Centang kunci &amp; opsional tambahkan gambar per opsi</span>
                  </div>

                  {qOptions.map((opt) => {
                    const safeOptImg = sanitizeImageSrc(opt.image);
                    const isUploadingThisOpt = uploadingOptionId === opt.id;
                    return (
                      <div key={opt.id} className="space-y-2">
                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (qTipe === 'pilihan_ganda' || qTipe === 'menjodohkan') {
                                setQOptions(prev => prev.map(o => ({ ...o, isCorrect: o.id === opt.id })));
                              } else {
                                setQOptions(prev => prev.map(o => (o.id === opt.id ? { ...o, isCorrect: !o.isCorrect } : o)));
                              }
                            }}
                            className={`w-8 h-8 rounded-lg font-bold text-xs shrink-0 flex items-center justify-center border transition-all ${
                              opt.isCorrect
                                ? 'bg-[var(--cbt-accent)] text-white border-[var(--cbt-accent)] shadow-xs'
                                : 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-secondary)] border-[var(--cbt-border-strong)]'
                            }`}
                            title="Klik untuk jadikan kunci jawaban"
                          >
                            {opt.id}
                          </button>
                          <input
                            type="text"
                            value={opt.text}
                            onChange={e => {
                              const val = e.target.value;
                              setQOptions(prev => prev.map(o => (o.id === opt.id ? { ...o, text: val } : o)));
                            }}
                            placeholder={`Teks Opsi ${opt.id} (opsional jika pakai gambar)...`}
                            className="flex-1 px-3 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setMediaPickerState({ isOpen: true, mode: 'option', optionId: opt.id })}
                            className="p-2 rounded-xl border text-xs font-semibold bg-[var(--cbt-bg-card)] text-[var(--cbt-accent-text)] border-[var(--cbt-border-strong)] hover:bg-[var(--cbt-bg-elevated)] shrink-0"
                            title={`Pilih gambar opsi ${opt.id} dari Pustaka Gambar`}
                          >
                            <FolderOpen className="w-4 h-4" />
                          </button>
                          <label
                            className={`p-2 rounded-xl border text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
                              safeOptImg
                                ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                                : 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-secondary)] border-[var(--cbt-border-strong)] hover:bg-[var(--cbt-bg-elevated)]'
                            }`}
                            title={safeOptImg ? `Ganti gambar opsi ${opt.id}` : `Upload gambar dari perangkat pada opsi ${opt.id}`}
                          >
                            {isUploadingThisOpt ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <ImageIcon className="w-4 h-4" />
                            )}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              disabled={isUploadingThisOpt}
                              onChange={e => handleOptionImageUpload(opt.id, e)}
                              className="hidden"
                            />
                          </label>
                        </div>

                        {safeOptImg && (
                          <div className="ml-10 flex items-start gap-2">
                            <div className="rounded-xl overflow-hidden border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-card)] p-1">
                              <img
                                src={safeOptImg}
                                alt={`Preview opsi ${opt.id}`}
                                referrerPolicy="no-referrer"
                                onClick={() => openZoom(safeOptImg, `Opsi ${opt.id}`)}
                                className="h-24 w-auto max-w-full object-contain rounded-lg cursor-zoom-in"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setQOptions(prev => prev.map(o => (o.id === opt.id ? { ...o, image: undefined } : o)))
                              }
                              className="p-1.5 rounded-lg text-[var(--cbt-rose-text)] hover:bg-[var(--cbt-rose-bg)] border border-transparent hover:border-[var(--cbt-rose-border)] transition-colors"
                              title={`Hapus gambar opsi ${opt.id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {qOptions.length < 5 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextLetter = String.fromCharCode(65 + qOptions.length);
                        setQOptions(prev => [...prev, { id: nextLetter, text: '', isCorrect: false }]);
                      }}
                      className="text-xs text-[var(--cbt-accent-text)] font-semibold hover:underline"
                    >
                      + Tambah Opsi {String.fromCharCode(65 + qOptions.length)}
                    </button>
                  )}
                </div>
              )}

              {/* 3: Benar / Salah */}
              {qTipe === 'benar_salah' && (
                <div className="p-4 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-[var(--cbt-text-primary)]">
                      Daftar Pernyataan (Benar / Salah)
                    </div>
                    <span className="text-[11px] text-[var(--cbt-text-muted)]">
                      Tentukan kunci Benar/Salah pada setiap pernyataan
                    </span>
                  </div>
                  {qTFStatements.map((stmt, idx) => (
                    <div key={stmt.id} className="flex items-center space-x-2">
                      <span className="w-6 text-center text-xs font-mono font-bold text-[var(--cbt-text-muted)] shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={stmt.statement}
                        onChange={e => {
                          const val = e.target.value;
                          setQTFStatements(prev => prev.map(s => (s.id === stmt.id ? { ...s, statement: val } : s)));
                        }}
                        placeholder={`Pernyataan ${idx + 1}...`}
                        className="flex-1 px-3 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                      />
                      <select
                        value={stmt.correctValue ? 'true' : 'false'}
                        onChange={e => {
                          const val = e.target.value === 'true';
                          setQTFStatements(prev => prev.map(s => (s.id === stmt.id ? { ...s, correctValue: val } : s)));
                        }}
                        className={`px-3 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] rounded-xl font-bold ${
                          stmt.correctValue ? 'text-[var(--cbt-accent-text)]' : 'text-[var(--cbt-rose-text)]'
                        }`}
                      >
                        <option value="true">Kunci: BENAR</option>
                        <option value="false">Kunci: SALAH</option>
                      </select>
                      {qTFStatements.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setQTFStatements(prev => prev.filter(s => s.id !== stmt.id))
                          }
                          className="p-2 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-rose-text)] hover:bg-[var(--cbt-rose-bg)] rounded-lg transition-colors shrink-0"
                          title="Hapus pernyataan ini"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setQTFStatements(prev => [
                        ...prev,
                        { id: createStatementId(), statement: '', correctValue: true }
                      ])
                    }
                    className="text-xs text-[var(--cbt-accent-text)] font-semibold hover:underline"
                  >
                    + Tambah Pernyataan
                  </button>
                </div>
              )}

              {/* 4: Menjodohkan */}
              {qTipe === 'menjodohkan' && (
                <div className="p-4 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[var(--cbt-text-primary)]">
                      Pasangan Menjodohkan (Premis &amp; Pasangan Jawaban)
                    </div>
                    <div className="inline-flex rounded-lg border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-card)] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setQMatchingMode('pairs')}
                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                          qMatchingMode === 'pairs'
                            ? 'bg-[var(--cbt-accent)] text-white'
                            : 'text-[var(--cbt-text-secondary)] hover:text-[var(--cbt-text-primary)]'
                        }`}
                      >
                        Multi-Pasangan
                      </button>
                      <button
                        type="button"
                        onClick={() => setQMatchingMode('options')}
                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                          qMatchingMode === 'options'
                            ? 'bg-[var(--cbt-accent)] text-white'
                            : 'text-[var(--cbt-text-secondary)] hover:text-[var(--cbt-text-primary)]'
                        }`}
                      >
                        Opsi Tunggal (A-E)
                      </button>
                    </div>
                  </div>

                  {qMatchingMode === 'pairs' ? (
                    <>
                      <div className="text-[11px] text-[var(--cbt-text-muted)]">
                        Masukkan minimal 2 pasangan premis dan jawaban. Pilihan jawaban di sisi kanan akan otomatis diacak saat ujian siswa.
                      </div>
                      {qMatchingPairs.map((pair, idx) => (
                        <div key={pair.id} className="flex items-center gap-2">
                          <span className="w-6 text-center text-xs font-mono font-bold text-[var(--cbt-text-muted)] shrink-0">
                            {idx + 1}.
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
                            <input
                              type="text"
                              value={pair.premise}
                              onChange={e => {
                                const val = e.target.value;
                                setQMatchingPairs(prev =>
                                  prev.map(p => (p.id === pair.id ? { ...p, premise: val } : p))
                                );
                              }}
                              placeholder={`Premis / Pernyataan #${idx + 1}`}
                              className="px-3 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                            />
                            <input
                              type="text"
                              value={pair.match}
                              onChange={e => {
                                const val = e.target.value;
                                setQMatchingPairs(prev =>
                                  prev.map(p => (p.id === pair.id ? { ...p, match: val } : p))
                                );
                              }}
                              placeholder={`Pasangan Jawaban #${idx + 1}`}
                              className="px-3 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                            />
                          </div>
                          {qMatchingPairs.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setQMatchingPairs(prev => prev.filter(p => p.id !== pair.id))
                              }
                              className="p-2 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-rose-text)] hover:bg-[var(--cbt-rose-bg)] rounded-lg transition-colors shrink-0"
                              title="Hapus baris pasangan ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setQMatchingPairs(prev => [
                            ...prev,
                            { id: createMatchingPairId(), premise: '', match: '' }
                          ])
                        }
                        className="text-xs text-[var(--cbt-accent-text)] font-semibold hover:underline"
                      >
                        + Tambah Baris Pasangan
                      </button>
                    </>
                  ) : (
                    <div className="text-[11px] text-[var(--cbt-text-muted)]">
                      Mode Opsi Tunggal menggunakan daftar Opsi A–E di atas (cocok untuk soal menjodohkan 1 premis dengan 1 kunci + pengecoh).
                    </div>
                  )}
                </div>
              )}

              {/* 5: Isian Singkat */}
              {qTipe === 'isian_singkat' && (
                <div className="p-4 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] space-y-2">
                  <label className="block text-xs font-bold text-[var(--cbt-text-primary)]">Kunci Jawaban Singkat (Sinonim/Alternatif)</label>
                  <input
                    type="text"
                    value={qShortAnswers}
                    onChange={e => setQShortAnswers(e.target.value)}
                    placeholder="Pisahkan dengan koma, contoh: 1/2, 0.5, 50%"
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  />
                </div>
              )}

              {/* 6: Essay */}
              {qTipe === 'essay' && (
                <div className="p-4 bg-[var(--cbt-bg-subtle)] rounded-2xl border border-[var(--cbt-border)] space-y-2">
                  <label className="block text-xs font-bold text-[var(--cbt-text-primary)]">Rubrik & Panduan Penilaian Guru</label>
                  <textarea
                    rows={3}
                    value={qRubrikEssay}
                    onChange={e => setQRubrikEssay(e.target.value)}
                    placeholder="Tuliskan kriteria pemberian skor (contoh: Langkah aljabar benar skor 10...)"
                    className="w-full p-3 text-xs bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--cbt-border)] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={openDraftPreview}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[var(--cbt-accent-text)] bg-[var(--cbt-accent-soft)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-accent-border)] rounded-xl transition-colors"
              >
                <Eye className="w-4 h-4" />
                <span>Pratinjau Soal &amp; Zoom Gambar</span>
              </button>

              <div className="flex items-center space-x-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setShowQuestionModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-md transition-all"
                >
                  Simpan Butir Soal
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Preview Question (supports both pre-save Draft Preview and Saved Preview with Zoom) */}
      {previewQuestion && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center z-[60] p-4">
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-[var(--cbt-border-strong)] animate-in fade-in zoom-in-95 duration-150 text-[var(--cbt-text-body)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-[var(--cbt-accent-text)]" />
                <h3 className="font-bold text-sm text-[var(--cbt-text-primary)]">
                  {isDraftPreview ? 'Pratinjau Soal Sebelum Disimpan' : 'Preview Tampilan Siswa'}
                </h3>
                {isDraftPreview && (
                  <span className="px-2 py-0.5 rounded-md bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-[var(--cbt-amber-text)] text-[10px] font-bold">
                    DRAF
                  </span>
                )}
              </div>
              <button
                onClick={() => {
                  setPreviewQuestion(null);
                  setIsDraftPreview(false);
                }}
                className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-3 max-h-[70vh] overflow-y-auto pr-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[var(--cbt-accent-text)] bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] px-2.5 py-1 rounded inline-block uppercase">
                  {previewQuestion.tipe.replace(/_/g, ' ')} • {previewQuestion.bobot} Poin
                </div>
                <span className="text-[11px] text-[var(--cbt-text-muted)] flex items-center gap-1">
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>Klik gambar apa saja untuk zoom</span>
                </span>
              </div>

              <QuestionContentRenderer
                text={previewQuestion.pertanyaan}
                mediaLibrary={mediaLibrary}
                className="text-sm font-medium text-[var(--cbt-text-primary)]"
                onZoomImage={openZoom}
                imageMaxHeightClass="max-h-64"
              />

              {(() => {
                const safePreviewImg =
                  !previewQuestion.mediaType || previewQuestion.mediaType === 'image'
                    ? sanitizeImageSrc(previewQuestion.mediaUrl)
                    : undefined;
                if (!safePreviewImg) return null;
                return (
                  <div className="relative rounded-xl overflow-hidden border border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-subtle)] inline-block max-w-full group">
                    <img
                      src={safePreviewImg}
                      alt="Gambar Soal"
                      referrerPolicy="no-referrer"
                      onClick={() => openZoom(safePreviewImg, 'Gambar Utama Soal')}
                      className="max-h-64 w-auto max-w-full object-contain cursor-zoom-in"
                    />
                    <button
                      type="button"
                      onClick={() => openZoom(safePreviewImg, 'Gambar Utama Soal')}
                      className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/65 text-white flex items-center gap-1 text-[10px] font-semibold"
                      title="Perbesar Gambar"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>Zoom</span>
                    </button>
                  </div>
                );
              })()}

              {previewQuestion.rumusMath && (
                <div className="p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl font-mono text-xs text-[var(--cbt-accent-text)]">
                  {previewQuestion.rumusMath}
                </div>
              )}

              {previewQuestion.options && (
                <div className="space-y-2 pt-2">
                  {previewQuestion.options.map(opt => {
                    const safeOptImg = sanitizeImageSrc(opt.image);
                    return (
                      <div
                        key={opt.id}
                        className={`p-3 rounded-xl border text-xs flex items-start space-x-2.5 ${
                          opt.isCorrect
                            ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent)] font-bold text-[var(--cbt-text-primary)]'
                            : 'bg-[var(--cbt-bg-subtle)] border-[var(--cbt-border)] text-[var(--cbt-text-body)]'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 ${
                            opt.isCorrect
                              ? 'bg-[var(--cbt-accent)] text-white border-[var(--cbt-accent)]'
                              : 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-secondary)] border-[var(--cbt-border-strong)]'
                          }`}
                        >
                          {opt.id}
                        </span>
                        <div className="flex-1 min-w-0 space-y-2">
                          {opt.text && (
                            <div>
                              <FormattedQuestionText text={opt.text} />
                            </div>
                          )}
                          {safeOptImg && (
                            <div className="relative inline-block group">
                              <img
                                src={safeOptImg}
                                alt={`Gambar opsi ${opt.id}`}
                                referrerPolicy="no-referrer"
                                onClick={() => openZoom(safeOptImg, `Opsi ${opt.id}`)}
                                className="max-h-36 w-auto max-w-full object-contain rounded-lg border border-[var(--cbt-border)] bg-[var(--cbt-bg-card)] cursor-zoom-in"
                              />
                              <button
                                type="button"
                                onClick={() => openZoom(safeOptImg, `Opsi ${opt.id}`)}
                                className="absolute bottom-1.5 right-1.5 p-1 rounded bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                                title="Perbesar Gambar"
                              >
                                <ZoomIn className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                        {opt.isCorrect && <span className="ml-auto text-[10px] text-[var(--cbt-accent-text)] font-bold shrink-0">KUNCI</span>}
                      </div>
                    );
                  })}
                </div>
              )}

              {previewQuestion.tipe === 'benar_salah' && (
                <div className="pt-2">
                  {previewQuestion.trueFalseStatements && previewQuestion.trueFalseStatements.length > 0 ? (
                    <div className="border border-[var(--cbt-border)] rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[var(--cbt-bg-shell)] text-[var(--cbt-text-secondary)] font-semibold border-b border-[var(--cbt-border)]">
                          <tr>
                            <th className="p-2.5 w-8 text-center">No</th>
                            <th className="p-2.5">Pernyataan</th>
                            <th className="p-2.5 w-20 text-center text-[var(--cbt-accent-text)]">BENAR</th>
                            <th className="p-2.5 w-20 text-center text-[var(--cbt-rose-text)]">SALAH</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--cbt-border)]">
                          {previewQuestion.trueFalseStatements.map((stmt, idx) => (
                            <tr key={`${previewQuestion.id}-${stmt.id}-${idx}`}>
                              <td className="p-2.5 text-center font-bold text-[var(--cbt-text-muted)]">
                                {idx + 1}
                              </td>
                              <td className="p-2.5 text-[var(--cbt-text-primary)]">
                                <FormattedQuestionText text={stmt.statement} />
                              </td>
                              <td className="p-2.5 text-center">
                                <span
                                  className={`inline-flex items-center justify-center w-5 h-5 rounded-full border text-[10px] font-bold ${
                                    stmt.correctValue
                                      ? 'bg-[var(--cbt-accent)] text-white border-[var(--cbt-accent)]'
                                      : 'border-[var(--cbt-border-strong)] text-transparent'
                                  }`}
                                >
                                  ✓
                                </span>
                              </td>
                              <td className="p-2.5 text-center">
                                <span
                                  className={`inline-flex items-center justify-center w-5 h-5 rounded-full border text-[10px] font-bold ${
                                    !stmt.correctValue
                                      ? 'bg-rose-600 text-white border-rose-600'
                                      : 'border-[var(--cbt-border-strong)] text-transparent'
                                  }`}
                                >
                                  ✓
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-xs text-[var(--cbt-amber-text)]">
                      Soal ini belum memiliki pernyataan Benar/Salah.
                    </div>
                  )}
                </div>
              )}

              {previewQuestion.tipe === 'menjodohkan' && (
                previewQuestion.matchingPairs && previewQuestion.matchingPairs.length > 0 ? (
                  <div className="pt-2 space-y-1.5">
                    {previewQuestion.matchingPairs.map((pair, idx) => (
                      <div key={`${pair.id}-${idx}`} className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)]">
                          {idx + 1}. {pair.premise ? <FormattedQuestionText text={pair.premise} /> : '-'}
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] font-semibold text-[var(--cbt-accent-text)]">
                          {pair.match ? <FormattedQuestionText text={pair.match} /> : '-'}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : previewQuestion.options && previewQuestion.options.length > 0 ? null : (
                  <div className="p-3 rounded-xl bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-xs text-[var(--cbt-amber-text)]">
                    Soal ini belum memiliki pasangan menjodohkan.
                  </div>
                )
              )}

              {previewQuestion.tipe === 'isian_singkat' && previewQuestion.kunciJawabanSingkat && (
                <div className="p-3 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] text-xs">
                  <span className="font-bold text-[var(--cbt-text-secondary)]">Kunci Jawaban: </span>
                  <span className="font-mono text-[var(--cbt-accent-text)]">
                    {previewQuestion.kunciJawabanSingkat.join(', ') || '-'}
                  </span>
                </div>
              )}

              {previewQuestion.tipe === 'essay' && previewQuestion.rubrikEssay && (
                <div className="p-3 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] text-xs">
                  <div className="font-bold text-[var(--cbt-text-secondary)] mb-1">Rubrik Penilaian:</div>
                  <div className="text-[var(--cbt-text-body)] whitespace-pre-line">{previewQuestion.rubrikEssay}</div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--cbt-border)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreviewQuestion(null);
                  setIsDraftPreview(false);
                }}
                className="px-4 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl hover:bg-[var(--cbt-bg-elevated)]"
              >
                {isDraftPreview ? 'Kembali Edit' : 'Tutup Preview'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Deleting Bank / Question */}
      {pendingDelete && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-md w-full p-6 border border-[var(--cbt-border-strong)] space-y-4 text-[var(--cbt-text-body)]">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">
                  {pendingDelete.type === 'bank' ? 'Hapus Bank Soal' : 'Hapus Butir Soal'}
                </h3>
                <p className="text-xs text-[var(--cbt-text-secondary)] mt-1 leading-relaxed">
                  {pendingDelete.label}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--cbt-border)]">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl border border-[var(--cbt-border)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingDelete;
                  setPendingDelete(null);
                  if (target.type === 'bank') {
                    deleteQuestionBank(target.id);
                  } else {
                    deleteQuestion(target.id);
                  }
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Pustaka Gambar (Media Library) Modal */}
      <MediaLibraryModal
        isOpen={mediaPickerState.isOpen}
        mode={mediaPickerState.mode}
        targetLabel={mediaPickerState.optionId ? `Opsi ${mediaPickerState.optionId}` : undefined}
        mediaLibrary={mediaLibrary}
        uploaderName={currentUser?.name || 'Guru'}
        onAddItems={addMediaLibraryItems}
        onUpdateItem={updateMediaLibraryItem}
        onDeleteItem={deleteMediaLibraryItem}
        onSelectItem={handleMediaLibrarySelect}
        onZoomImage={openZoom}
        onToast={showToast}
        onClose={() => setMediaPickerState({ isOpen: false, mode: 'manage' })}
      />

      {/* Interactive Image Zoom Modal */}
      <ImageZoomModal
        imageUrl={lightboxImageUrl}
        caption={lightboxCaption}
        onClose={() => {
          setLightboxImageUrl(null);
          setLightboxCaption(undefined);
        }}
      />
    </div>
  );
};
