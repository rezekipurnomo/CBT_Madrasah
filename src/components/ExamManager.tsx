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
    classes,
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
  const [jumlahSoal, setJumlahSoal] = useState<number>(10);
  const [nilaiMinimum, setNilaiMinimum] = useState<number>(75);
  const [acakSoal, setAcakSoal] = useState<boolean>(true);
  const [acakJawaban, setAcakJawaban] = useState<boolean>(true);
  const [izinkanKembali, setIzinkanKembali] = useState<boolean>(true);
  const [tampilkanHasil, setTampilkanHasil] = useState<boolean>(true);
  const [useToken, setUseToken] = useState<boolean>(true);
  const [statusUjian, setStatusUjian] = useState<Exam['status']>('aktif');

  const openModal = (exam?: Exam) => {
    if (exam) {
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
      setJumlahSoal(exam.jumlahSoal);
      setNilaiMinimum(exam.nilaiMinimum);
      setAcakSoal(exam.acakSoal);
      setAcakJawaban(exam.acakJawaban);
      setIzinkanKembali(exam.izinkanKembali);
      setTampilkanHasil(exam.tampilkanHasil);
      setUseToken(exam.useToken);
      setStatusUjian(exam.status);
    } else {
      setEditingExam(null);
      setNamaUjian('');
      setKodeUjian(`EXAM-${Date.now().toString().slice(-4)}`);
      setBankId(questionBanks[0]?.id || '');
      setJenisUjian('Asesmen Madrasah');
      setTargetClassIds(classes.map(c => c.id));
      setTanggalMulai(new Date().toISOString().split('T')[0]);
      setJamMulai('07:30');
      setTanggalSelesai(new Date().toISOString().split('T')[0]);
      setJamSelesai(computeEndTime('07:30', 60));
      setDurasiMenit(60);
      setJumlahSoal(10);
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
    const selectedClassObjs = classes.filter(c => targetClassIds.includes(c.id));
    const targetNames = selectedClassObjs.map(c => c.namaKelas);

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
      jumlahSoal: Number(jumlahSoal) || 10,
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

      {/* Exams Grid Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {exams.map(exam => {
          const isAktif = exam.status === 'aktif';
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
                    <span className="text-[10px] text-[var(--cbt-text-muted)] block">Durasi & KKM</span>
                    <span className="font-semibold text-[var(--cbt-text-primary)]">
                      {exam.durasiMenit} Menit | KKM: {exam.nilaiMinimum}
                    </span>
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
                      onClick={() => toggleExamStatus(exam.id, 'aktif')}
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
                    onChange={e => setBankId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] text-[var(--cbt-text-primary)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
                  >
                    {questionBanks.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.kodeBank} - {b.namaBank}
                      </option>
                    ))}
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
