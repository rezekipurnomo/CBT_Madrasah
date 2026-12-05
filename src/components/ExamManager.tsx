import React, { useState } from 'react';
import { useCBT } from '../context/CBTContext';
import { Exam, ExamType } from '../types';
import {
  CalendarCheck,
  Plus,
  KeyRound,
  RefreshCw,
  Edit,
  Trash2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Play,
  Pause,
  Archive,
  Users,
  Settings2,
  Sparkles,
  Search,
  Filter,
  X
} from 'lucide-react';

const computeEndTime = (startTime: string, durationMinutes: number): string => {
  const match = /^(\d{1,2}):(\d{2})$/.exec((startTime || '').trim());
  if (!match) return startTime || '08:30';
  const startHour = parseInt(match[1], 10);
  const startMinute = parseInt(match[2], 10);
  const safeDuration = Number.isFinite(durationMinutes) && durationMinutes > 0 ? Math.round(durationMinutes) : 60;
  const totalMinutes = (startHour * 60 + startMinute + safeDuration) % (24 * 60);
  const endHour = Math.floor(totalMinutes / 60);
  const endMinute = totalMinutes % 60;
  return `${String(endHour).padStart(2, '0')}:${String(endMinute).padStart(2, '0')}`;
};

export const ExamManager: React.FC = () => {
  const {
    exams,
    questionBanks,
    questions,
    classes,
    subjects,
    academicYears,
    semesters,
    currentUser,
    addExam,
    updateExam,
    deleteExam,
    toggleExamStatus,
    regenerateExamToken,
    showToast
  } = useCBT();

  const [showModal, setShowModal] = useState<boolean>(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [pendingDeleteExam, setPendingDeleteExam] = useState<Exam | null>(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterJenis, setFilterJenis] = useState<string>('all');
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [filterClassId, setFilterClassId] = useState<string>('all');

  // Form states
  const [namaUjian, setNamaUjian] = useState<string>('');
  const [kodeUjian, setKodeUjian] = useState<string>('');
  const [bankId, setBankId] = useState<string>(questionBanks[0]?.id || '');
  const [jenisUjian, setJenisUjian] = useState<ExamType>('Asesmen Madrasah');
  const [targetClassIds, setTargetClassIds] = useState<string[]>([classes[0]?.id || 'cls-9a']);
  const [tanggalMulai, setTanggalMulai] = useState<string>(new Date().toISOString().split('T')[0]);
  const [jamMulai, setJamMulai] = useState<string>('07:30');
  const [tanggalSelesai, setTanggalSelesai] = useState<string>(new Date().toISOString().split('T')[0]);
  const [jamSelesai, setJamSelesai] = useState<string>('08:30');
  const [durasiMenit, setDurasiMenit] = useState<number>(60);
  const [useAllBankQuestions, setUseAllBankQuestions] = useState<boolean>(true);
  const [jumlahSoal, setJumlahSoal] = useState<number>(50);
  const [nilaiMinimum, setNilaiMinimum] = useState<number>(75);
  const [acakSoal, setAcakSoal] = useState<boolean>(true);
  const [acakJawaban, setAcakJawaban] = useState<boolean>(true);
  const [izinkanKembali, setIzinkanKembali] = useState<boolean>(true);
  const [tampilkanHasil, setTampilkanHasil] = useState<boolean>(true);
  const [useToken, setUseToken] = useState<boolean>(true);
  const [statusUjian, setStatusUjian] = useState<Exam['status']>('aktif');

  const getBankQuestionCount = (targetBankId: string) =>
    questions.filter(q => q.bankId === targetBankId).length;

  const selectedBankQuestionCount = getBankQuestionCount(bankId);

  const openModal = (exam?: Exam) => {
    if (exam) {
      const bankCount = getBankQuestionCount(exam.bankId);
      const isAllMode = !exam.jumlahSoal || exam.jumlahSoal <= 0;
      setEditingExam(exam);
      setNamaUjian(exam.namaUjian);
      setKodeUjian(exam.kodeUjian);
      setBankId(exam.bankId);
      setJenisUjian(exam.jenisUjian);
      setTargetClassIds(exam.targetClassIds);
      setTanggalMulai(exam.tanggalMulai);
      setJamMulai(exam.jamMulai);
      setTanggalSelesai(exam.tanggalSelesai);
      setJamSelesai(computeEndTime(exam.jamMulai, exam.durasiMenit));
      setDurasiMenit(exam.durasiMenit);
      setUseAllBankQuestions(isAllMode);
      setJumlahSoal(isAllMode ? (bankCount > 0 ? bankCount : 50) : exam.jumlahSoal);
      setNilaiMinimum(exam.nilaiMinimum);
      setAcakSoal(exam.acakSoal);
      setAcakJawaban(exam.acakJawaban);
      setIzinkanKembali(exam.izinkanKembali);
      setTampilkanHasil(exam.tampilkanHasil);
      setUseToken(exam.useToken);
      setStatusUjian(exam.status);
    } else {
      const firstActiveBank =
        questionBanks.find(b => {
          const matchedSubj = subjects.find(
            s =>
              s.id === b.subjectId ||
              s.namaMataPelajaran.trim().toLowerCase() === (b.subjectName || '').trim().toLowerCase()
          );
          return !matchedSubj || matchedSubj.status !== 'nonaktif';
        }) || questionBanks[0];
      const initialBankId = firstActiveBank?.id || '';
      const bankCount = getBankQuestionCount(initialBankId);
      setEditingExam(null);
      setNamaUjian('');
      setKodeUjian(`EXAM-${Date.now().toString().slice(-4)}`);
      setBankId(initialBankId);
      setJenisUjian('Asesmen Madrasah');
      setTargetClassIds(classes.map(c => c.id));
      setTanggalMulai(new Date().toISOString().split('T')[0]);
      setJamMulai('07:30');
      setTanggalSelesai(new Date().toISOString().split('T')[0]);
      setJamSelesai(computeEndTime('07:30', 60));
      setDurasiMenit(60);
      setUseAllBankQuestions(true);
      setJumlahSoal(bankCount > 0 ? bankCount : 50);
      setNilaiMinimum(75);
      setAcakSoal(true);
      setAcakJawaban(true);
      setIzinkanKembali(true);
      setTampilkanHasil(true);
      setUseToken(true);
      setStatusUjian('aktif');
    }
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaUjian.trim()) {
      showToast('Nama ujian harus diisi!', 'error');
      return;
    }
    const bank = questionBanks.find(b => b.id === bankId);
    const linkedSubj = subjects.find(
      s =>
        (bank && s.id === bank.subjectId) ||
        s.namaMataPelajaran.trim().toLowerCase() ===
          (bank?.subjectName || '').trim().toLowerCase()
    );
    if (statusUjian === 'aktif' && linkedSubj?.status === 'nonaktif') {
      showToast(
        `Mata pelajaran "${linkedSubj.namaMataPelajaran}" sedang NONAKTIF. Aktifkan mapel di Data Master atau pilih status Terjadwal terlebih dahulu.`,
        'error'
      );
      return;
    }
    const bankCount = getBankQuestionCount(bankId);
    const selectedClassObjs = classes.filter(c => targetClassIds.includes(c.id));
    const targetNames = selectedClassObjs.map(c => c.namaKelas);
    const resolvedJumlahSoal = useAllBankQuestions
      ? 0
      : Math.max(1, Number(jumlahSoal) || bankCount || 1);

    const examData: Exam = {
      id: editingExam ? editingExam.id : 'exam-' + Date.now(),
      bankId,
      namaUjian,
      kodeUjian,
      subjectName: bank?.subjectName || 'Mata Pelajaran',
      jenisUjian,
      academicYearId: academicYears.find(a => a.statusAktif)?.id || 'ay-2025-2026',
      semester: semesters.find(s => s.statusAktif)?.semester || 'Genap',
      targetClassIds,
      targetClassNames: targetNames,
      tanggalMulai,
      jamMulai,
      tanggalSelesai,
      jamSelesai: computeEndTime(jamMulai, Number(durasiMenit) || 60),
      durasiMenit: Number(durasiMenit) || 60,
      jumlahSoal: resolvedJumlahSoal,
      nilaiMinimum: Number(nilaiMinimum) || 75,
      acakSoal,
      acakJawaban,
      izinkanKembali,
      tampilkanHasil,
      tampilkanPembahasan: false,
      useToken,
      token: editingExam?.token || 'CBT-2026-01',
      status: statusUjian,
      createdBy: currentUser?.name || 'Proktor Ujian'
    };

    if (editingExam) {
      updateExam(examData);
    } else {
      addExam(examData);
    }

    setShowModal(false);
  };

  const mismatchedExams = exams.filter(ex => {
    const bankCount = getBankQuestionCount(ex.bankId);
    return bankCount > 0 && ex.jumlahSoal > 0 && ex.jumlahSoal < bankCount;
  });

  const handleSyncAllExamsToBankCount = () => {
    mismatchedExams.forEach(ex => {
      updateExam({ ...ex, jumlahSoal: 0 });
    });
    showToast(`${mismatchedExams.length} jadwal ujian disinkronkan untuk menampilkan seluruh soal di Bank Soal.`, 'success');
  };

  const toggleClassSelect = (clsId: string) => {
    if (targetClassIds.includes(clsId)) {
      setTargetClassIds(prev => prev.filter(id => id !== clsId));
    } else {
      setTargetClassIds(prev => [...prev, clsId]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl shadow-xs border border-[var(--cbt-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] rounded-2xl">
            <CalendarCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--cbt-text-primary)] tracking-tight">Jadwal & Token Ujian CBT</h1>
            <p className="text-xs text-[var(--cbt-text-secondary)]">
              Konfigurasi jadwal, token dinamis, rombel peserta, durasi, dan aturan pengerjaan ujian.
            </p>
          </div>
        </div>

        <button
          onClick={() => openModal()}
          className="flex items-center space-x-1.5 px-4 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Jadwal Ujian</span>
        </button>
      </div>

      {/* Banner if existing schedules limit questions below Bank Soal count */}
      {mismatchedExams.length > 0 && (
        <div className="bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start space-x-3 text-xs text-[var(--cbt-amber-text)]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">
                {mismatchedExams.length} jadwal ujian membatasi jumlah soal lebih sedikit dari isi Bank Soal
              </span>
              <span className="opacity-90">
                Sesuaikan agar siswa menerima seluruh butir soal yang sudah diinput di masing-masing Bank Soal.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSyncAllExamsToBankCount}
            className="px-3.5 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs whitespace-nowrap shrink-0"
          >
            Sesuaikan Semua ke Isi Bank Soal
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      {(() => {
        const availableJenis = Array.from(
          new Set<string>(exams.map(e => (e.jenisUjian || '').trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b, 'id'));

        const availableSubjects = Array.from(
          new Set<string>(exams.map(e => (e.subjectName || '').trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b, 'id'));

        const q = searchQuery.trim().toLowerCase();
        const filteredExams = exams.filter(exam => {
          if (filterStatus !== 'all') {
            if (filterStatus === 'selesai') {
              if (exam.status !== 'selesai' && exam.status !== 'arsip') return false;
            } else if (exam.status !== filterStatus) {
              return false;
            }
          }
          if (filterJenis !== 'all' && exam.jenisUjian !== filterJenis) return false;
          if (filterSubject !== 'all' && exam.subjectName !== filterSubject) return false;
          if (filterClassId !== 'all') {
            const hasTargets = Array.isArray(exam.targetClassIds) && exam.targetClassIds.length > 0;
            if (hasTargets && !exam.targetClassIds.includes(filterClassId)) return false;
          }
          if (q) {
            const classText = (exam.targetClassNames || []).join(' ').toLowerCase();
            const matchesQuery =
              exam.namaUjian.toLowerCase().includes(q) ||
              exam.kodeUjian.toLowerCase().includes(q) ||
              exam.subjectName.toLowerCase().includes(q) ||
              exam.jenisUjian.toLowerCase().includes(q) ||
              (exam.token || '').toLowerCase().includes(q) ||
              (exam.createdBy || '').toLowerCase().includes(q) ||
              (exam.tanggalMulai || '').toLowerCase().includes(q) ||
              classText.includes(q);
            if (!matchesQuery) return false;
          }
          return true;
        });

        const hasActiveFilters =
          searchQuery.trim().length > 0 ||
          filterStatus !== 'all' ||
          filterJenis !== 'all' ||
          filterSubject !== 'all' ||
          filterClassId !== 'all';

        const resetFilters = () => {
          setSearchQuery('');
          setFilterStatus('all');
          setFilterJenis('all');
          setFilterSubject('all');
          setFilterClassId('all');
        };

        return (
          <>
            <div className="bg-[var(--cbt-bg-card)] p-4 rounded-2xl shadow-xs border border-[var(--cbt-border)] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
                <div className="relative sm:col-span-2 lg:col-span-4 min-w-0">
                  <Search className="w-4 h-4 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Cari nama ujian, kode, mapel, token..."
                    aria-label="Cari Jadwal dan Token Ujian"
                    className="w-full h-9 pl-9 pr-8 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:outline-none focus:border-[var(--cbt-accent)]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
                      title="Bersihkan pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="sm:col-span-2 lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2 min-w-0">
                  <select
                    value={filterStatus}
                    onChange={e => setFilterStatus(e.target.value)}
                    aria-label="Filter Status Ujian"
                    className="w-full min-w-0 h-9 px-2.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:outline-none focus:border-[var(--cbt-accent)]"
                  >
                    <option value="all">Semua Status</option>
                    <option value="aktif">Sedang Aktif</option>
                    <option value="draft">Terjadwal / Draft</option>
                    <option value="selesai">Selesai / Diarsipkan</option>
                  </select>

                  <select
                    value={filterJenis}
                    onChange={e => setFilterJenis(e.target.value)}
                    aria-label="Filter Jenis Ujian"
                    className="w-full min-w-0 h-9 px-2.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:outline-none focus:border-[var(--cbt-accent)]"
                  >
                    <option value="all">Semua Jenis</option>
                    {availableJenis.map(jenis => (
                      <option key={jenis} value={jenis}>
                        {jenis}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filterSubject}
                    onChange={e => setFilterSubject(e.target.value)}
                    aria-label="Filter Mata Pelajaran"
                    className="w-full min-w-0 h-9 px-2.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:outline-none focus:border-[var(--cbt-accent)]"
                  >
                    <option value="all">Semua Mapel</option>
                    {availableSubjects.map(subj => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filterClassId}
                    onChange={e => setFilterClassId(e.target.value)}
                    aria-label="Filter Kelas Peserta"
                    className="w-full min-w-0 h-9 px-2.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:outline-none focus:border-[var(--cbt-accent)]"
                  >
                    <option value="all">Semua Kelas</option>
                    {classes.map(cls => (
                      <option key={cls.id} value={cls.id}>
                        {cls.namaKelas}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--cbt-text-muted)]">
                <div className="flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
                  <span>
                    Menampilkan <strong className="text-[var(--cbt-text-primary)]">{filteredExams.length}</strong> dari{' '}
                    <strong className="text-[var(--cbt-text-primary)]">{exams.length}</strong> jadwal ujian
                  </span>
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cbt-accent-text)] hover:underline"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reset Pencarian &amp; Filter</span>
                  </button>
                )}
              </div>
            </div>

            {/* Exams Grid Cards */}
            {filteredExams.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filteredExams.map(exam => {
          const isAktif = exam.status === 'aktif';
          const linkedBank = questionBanks.find(b => b.id === exam.bankId);
          const linkedSubj = subjects.find(
            s =>
              (linkedBank && s.id === linkedBank.subjectId) ||
              s.namaMataPelajaran.trim().toLowerCase() === (exam.subjectName || '').trim().toLowerCase()
          );
          const isSubjectInactive = linkedSubj?.status === 'nonaktif';
          const bankCount = getBankQuestionCount(exam.bankId);
          const usesAll = !exam.jumlahSoal || exam.jumlahSoal <= 0;
          const isPartial = bankCount > 0 && !usesAll && exam.jumlahSoal < bankCount;
          const activeQuestionLabel = usesAll
            ? `Semua (${bankCount} Butir)`
            : bankCount > 0
            ? `${Math.min(exam.jumlahSoal, bankCount)} dari ${bankCount} Butir`
            : `${exam.jumlahSoal} Butir`;
          return (
            <div
              key={exam.id}
              className={`bg-[var(--cbt-bg-card)] rounded-2xl p-5 border transition-all shadow-xs flex flex-col justify-between ${
                isAktif
                  ? 'border-[var(--cbt-accent-border)] ring-1 ring-[var(--cbt-accent-border)]'
                  : 'border-[var(--cbt-border)]'
              }`}
            >
              {/* Card Header */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold text-[var(--cbt-text-secondary)] bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] px-2.5 py-1 rounded-md">
                    {exam.kodeUjian}
                  </span>
                  <div className="flex items-center space-x-1.5">
                    {isSubjectInactive && (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">
                        Mapel Nonaktif
                      </span>
                    )}
                    {isAktif ? (
                      <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-[var(--cbt-accent)] animate-pulse" />
                        Sedang Aktif
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-muted)] border border-[var(--cbt-border-strong)] capitalize">
                        {exam.status}
                      </span>
                    )}

                    <button
                      onClick={() => openModal(exam)}
                      className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
                      title="Edit Ujian"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setPendingDeleteExam(exam)}
                      className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-rose-text)]"
                      title="Hapus Ujian"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <h2 className="text-base font-bold text-[var(--cbt-text-primary)] mt-2 leading-snug">
                  {exam.namaUjian}
                </h2>
                <div className="text-xs text-[var(--cbt-accent-text)] font-semibold mt-0.5">
                  {exam.subjectName} • {exam.jenisUjian}
                </div>

                {/* Meta details grid */}
                <div className="grid grid-cols-2 gap-2 mt-4 p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl text-xs text-[var(--cbt-text-secondary)]">
                  <div>
                    <span className="text-[10px] text-[var(--cbt-text-muted)] block">Jadwal Pelaksanaan</span>
                    <span className="font-semibold text-[var(--cbt-text-primary)]">
                      {exam.tanggalMulai} ({exam.jamMulai} - {computeEndTime(exam.jamMulai, exam.durasiMenit)})
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[var(--cbt-text-muted)] block">Durasi, Soal & KKM</span>
                    <span className="font-semibold text-[var(--cbt-text-primary)]">
                      {exam.durasiMenit} Menit | {activeQuestionLabel} | KKM {exam.nilaiMinimum}
                    </span>
                    {isPartial && (
                      <button
                        type="button"
                        onClick={() => updateExam({ ...exam, jumlahSoal: 0 })}
                        className="mt-1 inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] text-[var(--cbt-amber-text)] text-[10px] font-bold hover:opacity-90"
                      >
                        Pakai Semua ({bankCount} Soal)
                      </button>
                    )}
                  </div>
                  <div className="col-span-2">
                    <span className="text-[10px] text-[var(--cbt-text-muted)] block">Rombel Kelas Peserta</span>
                    <span className="font-semibold text-[var(--cbt-accent-text)]">
                      {exam.targetClassNames && exam.targetClassNames.length > 0
                        ? exam.targetClassNames.join(', ')
                        : 'Semua Kelas'}
                    </span>
                  </div>
                </div>

                {/* Token Box */}
                {exam.useToken && (
                  <div className="mt-3 p-3 bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] rounded-xl flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <KeyRound className="w-4 h-4 text-[var(--cbt-accent-text)]" />
                      <div>
                        <div className="text-[10px] uppercase font-bold text-[var(--cbt-text-secondary)]">Token Ujian Aktif:</div>
                        <div className="font-mono text-base font-extrabold text-[var(--cbt-accent-text)] tracking-wider">
                          {exam.token}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => regenerateExamToken(exam.id)}
                      className="p-2 text-[var(--cbt-accent-text)] hover:bg-[var(--cbt-bg-card)] border border-transparent hover:border-[var(--cbt-accent-border)] rounded-xl transition-colors flex items-center gap-1 text-xs font-semibold"
                      title="Generate Ulang Token Baru"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Rilis Token Baru</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Status Action Buttons */}
              <div className="pt-4 mt-4 border-t border-[var(--cbt-border)] flex items-center justify-between">
                <div className="text-[11px] text-[var(--cbt-text-muted)]">
                  Dibuat oleh: <span className="font-semibold text-[var(--cbt-text-body)]">{exam.createdBy}</span>
                </div>
                <div className="flex items-center space-x-1.5">
                  {isAktif ? (
                    <button
                      onClick={() => toggleExamStatus(exam.id, 'draft')}
                      className="px-3 py-1.5 bg-[var(--cbt-amber-bg)] hover:opacity-90 text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)] text-xs font-bold rounded-xl transition-colors flex items-center gap-1"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Jeda Ujian</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        if (isSubjectInactive) {
                          showToast(
                            `Mata pelajaran "${exam.subjectName}" sedang NONAKTIF. Aktifkan mapel di Data Master sebelum membuka ujian.`,
                            'error'
                          );
                          return;
                        }
                        toggleExamStatus(exam.id, 'aktif');
                      }}
                      className="px-3 py-1.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1 shadow-xs"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Aktifkan Ujian</span>
                    </button>
                  )}
                  <button
                    onClick={() => toggleExamStatus(exam.id, 'selesai')}
                    className="px-3 py-1.5 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-secondary)] border border-[var(--cbt-border-strong)] text-xs font-semibold rounded-xl"
                  >
                    Arsipkan
                  </button>
                </div>
              </div>
            </div>
          );
        })}
              </div>
            ) : (
              <div className="bg-[var(--cbt-bg-card)] rounded-2xl p-10 border border-[var(--cbt-border)] text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] flex items-center justify-center text-[var(--cbt-text-muted)]">
                  <CalendarCheck className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-[var(--cbt-text-primary)]">
                    {exams.length === 0
                      ? 'Belum Ada Jadwal Ujian'
                      : 'Jadwal & Token Ujian Tidak Ditemukan'}
                  </h3>
                  <p className="text-xs text-[var(--cbt-text-secondary)] max-w-md mx-auto">
                    {exams.length === 0
                      ? 'Klik tombol "Buat Jadwal Ujian" di kanan atas untuk menambahkan jadwal dan token ujian baru.'
                      : 'Tidak ada jadwal ujian yang sesuai dengan kata kunci pencarian atau filter yang dipilih.'}
                  </p>
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-border-strong)] text-xs font-bold text-[var(--cbt-text-primary)] transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reset Pencarian &amp; Filter</span>
                  </button>
                )}
              </div>
            )}
          </>
        );
      })()}

      {/* Modal: Create/Edit Exam */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSave}
            className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-[var(--cbt-border-strong)] max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-150 text-[var(--cbt-text-body)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--cbt-border)]">
              <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">
                {editingExam ? 'Edit Konfigurasi Ujian' : 'Buat Jadwal Ujian Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Nama Ujian</label>
                <input
                  type="text"
                  required
                  value={namaUjian}
                  onChange={e => setNamaUjian(e.target.value)}
                  placeholder="Contoh: Asesmen Madrasah 2026 - Matematika IX"
                  className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Bank Soal Sumber</label>
                  <select
                    value={bankId}
                    onChange={e => {
                      const nextBankId = e.target.value;
                      setBankId(nextBankId);
                      const nextCount = getBankQuestionCount(nextBankId);
                      if (useAllBankQuestions && nextCount > 0) {
                        setJumlahSoal(nextCount);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  >
                    {questionBanks.map(b => {
                      const matchedSubj = subjects.find(
                        s =>
                          s.id === b.subjectId ||
                          s.namaMataPelajaran.trim().toLowerCase() === (b.subjectName || '').trim().toLowerCase()
                      );
                      const isInactiveSubj = matchedSubj?.status === 'nonaktif';
                      return (
                        <option key={b.id} value={b.id}>
                          {b.kodeBank} - {b.namaBank} ({getBankQuestionCount(b.id)} soal)
                          {isInactiveSubj ? ' [Mapel Nonaktif]' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Jenis Ujian</label>
                  <select
                    value={jenisUjian}
                    onChange={e => setJenisUjian(e.target.value as ExamType)}
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  >
                    <option value="Asesmen Madrasah">Asesmen Madrasah</option>
                    <option value="Penilaian Akhir Semester">Penilaian Akhir Semester (PAS)</option>
                    <option value="Penilaian Akhir Tahun">Penilaian Akhir Tahun (PAT)</option>
                    <option value="Penilaian Tengah Semester">Penilaian Tengah Semester (PTS)</option>
                    <option value="Ulangan Harian">Ulangan Harian</option>
                    <option value="Try Out">Try Out</option>
                  </select>
                </div>
              </div>

              {/* Rombel Peserta Checklist */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)]">
                    Target Kelas Peserta Ujian:
                  </label>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setTargetClassIds(classes.map(c => c.id))}
                      className="text-[11px] font-semibold text-[var(--cbt-accent-text)] hover:underline"
                    >
                      Pilih Semua
                    </button>
                    <span className="text-[var(--cbt-border-strong)]">|</span>
                    <button
                      type="button"
                      onClick={() => setTargetClassIds([])}
                      className="text-[11px] font-semibold text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]"
                    >
                      Semua Kelas (Tanpa Filter)
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] rounded-xl max-h-32 overflow-y-auto">
                  {classes.map(cls => {
                    const isChecked = targetClassIds.includes(cls.id);
                    return (
                      <label
                        key={cls.id}
                        className={`flex items-center space-x-2 p-2 rounded-lg text-xs cursor-pointer border ${
                          isChecked
                            ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent-border)] font-bold text-[var(--cbt-accent-text)]'
                            : 'bg-[var(--cbt-bg-card)] border-[var(--cbt-border)] text-[var(--cbt-text-secondary)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleClassSelect(cls.id)}
                          className="w-3.5 h-3.5 accent-[var(--cbt-accent)] rounded"
                        />
                        <span>{cls.namaKelas}</span>
                      </label>
                    );
                  })}
                </div>
                {targetClassIds.length === 0 && (
                  <p className="text-[11px] text-[var(--cbt-accent-text)] mt-1">
                    Tidak ada rombel spesifik dipilih — jadwal ini akan tampil untuk seluruh siswa dari semua kelas.
                  </p>
                )}
              </div>

              {/* Status Publikasi Ujian */}
              <div>
                <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">
                  Status Publikasi Jadwal
                </label>
                <select
                  value={statusUjian}
                  onChange={e => setStatusUjian(e.target.value as Exam['status'])}
                  className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                >
                  <option value="aktif">Aktif (Tampil & Bisa Dikerjakan Siswa)</option>
                  <option value="draft">Terjadwal / Akan Datang (Tampil di Daftar Siswa, Belum Dibuka)</option>
                  <option value="selesai">Selesai / Ditutup</option>
                </select>
              </div>

              {/* Date & Times */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Tanggal Mulai</label>
                  <input
                    type="date"
                    value={tanggalMulai}
                    onChange={e => setTanggalMulai(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Jam Mulai</label>
                  <input
                    type="time"
                    value={jamMulai}
                    onChange={e => {
                      const nextStart = e.target.value;
                      setJamMulai(nextStart);
                      setJamSelesai(computeEndTime(nextStart, durasiMenit));
                    }}
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Durasi (Menit)</label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={durasiMenit}
                    onChange={e => {
                      const nextDur = Number(e.target.value);
                      setDurasiMenit(nextDur);
                      setJamSelesai(computeEndTime(jamMulai, nextDur));
                    }}
                    className="w-full px-3 py-2 text-xs font-bold bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl"
                  />
                  <span className="block text-[10px] text-[var(--cbt-accent-text)] font-mono mt-1">
                    Selesai otomatis: {jamSelesai} WIB
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Nilai KKM</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={nilaiMinimum}
                    onChange={e => setNilaiMinimum(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-bold bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl"
                  />
                </div>
              </div>

              {/* Jumlah Soal Tampil Config */}
              <div className="p-3.5 rounded-xl border border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <label className="flex items-center space-x-2 text-xs font-semibold text-[var(--cbt-text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useAllBankQuestions}
                      onChange={e => {
                        const checked = e.target.checked;
                        setUseAllBankQuestions(checked);
                        if (checked && selectedBankQuestionCount > 0) {
                          setJumlahSoal(selectedBankQuestionCount);
                        }
                      }}
                      className="w-4 h-4 accent-[var(--cbt-accent)] rounded"
                    />
                    <span>Ikuti semua soal di Bank Soal (otomatis ikut jumlah terbaru)</span>
                  </label>
                  <span className="text-[11px] font-mono font-bold text-[var(--cbt-accent-text)]">
                    Tersedia di Bank: {selectedBankQuestionCount} soal
                  </span>
                </div>

                {!useAllBankQuestions && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <div className="flex items-center space-x-2">
                      <label className="text-xs font-semibold text-[var(--cbt-text-secondary)]">
                        Jumlah Soal Tampil:
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(500, selectedBankQuestionCount)}
                        value={jumlahSoal}
                        onChange={e => setJumlahSoal(Math.max(1, Number(e.target.value) || 1))}
                        className="w-24 px-3 py-1.5 text-xs font-bold bg-[var(--cbt-bg-card)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-lg"
                      />
                    </div>
                    {selectedBankQuestionCount > 0 && jumlahSoal !== selectedBankQuestionCount && (
                      <button
                        type="button"
                        onClick={() => setJumlahSoal(selectedBankQuestionCount)}
                        className="text-[11px] font-semibold text-[var(--cbt-accent-text)] hover:underline"
                      >
                        Samakan dengan Bank ({selectedBankQuestionCount} soal)
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Switches */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={acakSoal}
                    onChange={e => setAcakSoal(e.target.checked)}
                    className="w-4 h-4 accent-[var(--cbt-accent)] rounded"
                  />
                  <span className="text-[var(--cbt-text-body)]">Acak Urutan Soal Siswa</span>
                </label>

                <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={acakJawaban}
                    onChange={e => setAcakJawaban(e.target.checked)}
                    className="w-4 h-4 accent-[var(--cbt-accent)] rounded"
                  />
                  <span className="text-[var(--cbt-text-body)]">Acak Opsi Pilihan Jawaban</span>
                </label>

                <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={useToken}
                    onChange={e => setUseToken(e.target.checked)}
                    className="w-4 h-4 accent-[var(--cbt-accent)] rounded"
                  />
                  <span className="text-[var(--cbt-text-body)]">Wajibkan Token Ujian</span>
                </label>

                <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={tampilkanHasil}
                    onChange={e => setTampilkanHasil(e.target.checked)}
                    className="w-4 h-4 accent-[var(--cbt-accent)] rounded"
                  />
                  <span className="text-[var(--cbt-text-body)]">Tampilkan Nilai ke Siswa Usai Ujian</span>
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--cbt-border)] flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs transition-all"
              >
                Simpan Jadwal Ujian
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Konfirmasi Hapus Ujian */}
      {pendingDeleteExam && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-sm w-full p-6 border border-[var(--cbt-border-strong)] space-y-4 text-[var(--cbt-text-body)]">
            <div className="flex items-start space-x-3">
              <div className="p-2.5 rounded-xl bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[var(--cbt-text-primary)]">
                  Hapus Jadwal Ujian?
                </h3>
                <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
                  Jadwal <span className="font-semibold text-[var(--cbt-text-primary)]">{pendingDeleteExam.namaUjian}</span> akan dihapus dari daftar ujian.
                </p>
              </div>
            </div>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingDeleteExam(null)}
                className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-border)] rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteExam(pendingDeleteExam.id);
                  setPendingDeleteExam(null);
                }}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-xs"
              >
                Hapus Jadwal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
