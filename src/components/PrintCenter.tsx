import React, { useState } from 'react';
import { useCBT } from '../context/CBTContext';
import {
  generateKartuPesertaPDF,
  generateBeritaAcaraPDF,
  generateDaftarHadirPDF,
  generateRekapNilaiPDF
} from '../utils/pdfGenerator';
import {
  Printer,
  CreditCard,
  FileCheck,
  ClipboardList,
  FileSpreadsheet,
  Download,
  Calendar,
  Users,
  CheckCircle2,
  Sparkles
} from 'lucide-react';

export const PrintCenter: React.FC = () => {
  const {
    students,
    classes,
    rooms,
    exams,
    examResults,
    sessionConfigs,
    academicYears,
    semesters,
    madrasah,
    showToast
  } = useCBT();

  const activeAcademicYear = academicYears.find(ay => ay.statusAktif) || academicYears[0];
  const activeSemester = semesters.find(s => s.statusAktif) || semesters[0];

  // Filters for Kartu Peserta
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || 'cls-9a');

  // Filters for Berita Acara & Daftar Hadir
  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id || '');
  const [rekapClassFilter, setRekapClassFilter] = useState<string>('all');
  const [selectedRoomName, setSelectedRoomName] = useState<string>(rooms[0]?.nomorRuang || 'LAB-01');
  const [sesiUjian, setSesiUjian] = useState<number>(1);
  const [namaPengawas, setNamaPengawas] = useState<string>(rooms[0]?.pengawasUtama || 'Drs. H. Ahmad Fauzi, M.Pd');
  const [catatanKejadian, setCatatanKejadian] = useState<string>('Pelaksanaan ujian berjalan tertib, aman, dan lancar tanpa kendala teknis jaringan LAN.');

  const targetStudentsForCards = students.filter(s => s.classId === selectedClassId);
  const activeExam = exams.find(e => e.id === selectedExamId) || exams[0];
  const targetStudentsForRoom = students.filter(s => s.ruangId === selectedRoomName || !s.ruangId);
  const activeExamResults = examResults.filter(r => r.examId === activeExam?.id);

  const rekapClassOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    const add = (name?: string) => {
      const clean = (name || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    if (Array.isArray(activeExam?.targetClassNames) && activeExam.targetClassNames.length > 0) {
      activeExam.targetClassNames.forEach(add);
    } else {
      classes.forEach(c => add(c.namaKelas));
    }
    activeExamResults.forEach(r => add(r.namaKelas));
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [classes, activeExam, activeExamResults]);

  const effectiveRekapClass =
    rekapClassFilter === 'all' ||
    rekapClassOptions.some(c => c.toLowerCase() === rekapClassFilter.trim().toLowerCase())
      ? rekapClassFilter
      : 'all';

  const filteredRekapResults =
    effectiveRekapClass === 'all'
      ? activeExamResults
      : activeExamResults.filter(
          r => (r.namaKelas || '').trim().toLowerCase() === effectiveRekapClass.trim().toLowerCase()
        );

  const handlePrintKartu = () => {
    if (targetStudentsForCards.length === 0) {
      showToast('Tidak ada siswa pada rombel kelas terpilih!', 'error');
      return;
    }
    const currentClass = classes.find(c => c.id === selectedClassId);
    generateKartuPesertaPDF(targetStudentsForCards, madrasah, currentClass?.namaKelas || 'Kelas IX-A');
    showToast('PDF Kartu Peserta Ujian berhasil digenerate!', 'success');
  };

  const handlePrintBeritaAcara = () => {
    if (!activeExam) {
      showToast('Belum ada jadwal ujian yang tersedia untuk dicetak.', 'warning');
      return;
    }
    const roomObj = rooms.find(r => r.nomorRuang === selectedRoomName) || rooms[0];
    const resolvedTahunPelajaran =
      activeAcademicYear?.tahunPelajaran ||
      academicYears.find(ay => ay.id === activeExam.academicYearId)?.tahunPelajaran ||
      '-';
    const resolvedSemester = activeSemester?.semester || activeExam.semester || '-';
    generateBeritaAcaraPDF(
      activeExam,
      roomObj,
      sesiUjian,
      targetStudentsForRoom.length,
      0,
      madrasah,
      namaPengawas,
      catatanKejadian,
      resolvedTahunPelajaran,
      resolvedSemester
    );
    showToast('PDF Berita Acara Pelaksanaan Ujian berhasil digenerate!', 'success');
  };

  const handlePrintDaftarHadir = () => {
    if (!activeExam) return;
    const roomObj = rooms.find(r => r.nomorRuang === selectedRoomName) || rooms[0];
    generateDaftarHadirPDF(
      activeExam,
      roomObj,
      sesiUjian,
      targetStudentsForRoom,
      madrasah,
      namaPengawas
    );
    showToast('PDF Daftar Hadir Peserta Ujian berhasil digenerate!', 'success');
  };

  const handlePrintRekapNilai = () => {
    if (!activeExam) return;
    const classLabel = effectiveRekapClass === 'all' ? 'Seluruh Kelas' : effectiveRekapClass;
    if (filteredRekapResults.length === 0) {
      showToast(`Belum ada hasil nilai siswa untuk ${classLabel}.`, 'warning');
      return;
    }
    generateRekapNilaiPDF(activeExam, filteredRekapResults, madrasah, classLabel);
    showToast(`PDF Rekapitulasi Nilai (${classLabel}) berhasil digenerate!`, 'success');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl shadow-xs border border-[var(--cbt-border)] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] rounded-2xl">
            <Printer className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--cbt-text-primary)] tracking-tight">Pusat Cetak Dokumen & Administrasi CBT</h1>
            <p className="text-xs text-[var(--cbt-text-secondary)]">
              Cetak instan kartu peserta ber-barcode, berita acara, daftar hadir pengawas, dan rekapitulasi nilai resmi.
            </p>
          </div>
        </div>
      </div>

      {/* Grid of 4 Administrative Document Types */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Kartu Peserta Ujian */}
        <div className="bg-[var(--cbt-bg-card)] p-6 rounded-3xl border border-[var(--cbt-border)] shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-2xl bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
                <CreditCard className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cbt-accent-text)] bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded">
                Kartu Peserta
              </span>
            </div>

            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Kartu Peserta Ujian CBT</h2>
            <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
              Cetak kartu peserta resmi lengkap dengan nomor peserta, NISN, username login CBT, dan barcode tanda tangan Kepala Madrasah.
            </p>

            <div className="pt-2">
              <label className="block text-xs font-semibold text-[var(--cbt-text-secondary)] mb-1">Pilih Rombel Kelas</label>
              <select
                value={selectedClassId}
                onChange={e => setSelectedClassId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl focus:border-[var(--cbt-accent)] focus:outline-none"
              >
                {classes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.namaKelas} ({students.filter(s => s.classId === c.id).length} Siswa)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handlePrintKartu}
            className="w-full py-2.5 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-2"
          >
            <Download className="w-4 h-4" />
            <span>Generate PDF Kartu ({targetStudentsForCards.length} Siswa)</span>
          </button>
        </div>

        {/* Card 2: Berita Acara Ujian */}
        <div className="bg-[var(--cbt-bg-card)] p-6 rounded-3xl border border-[var(--cbt-border)] shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-2xl bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)]">
                <FileCheck className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cbt-blue-text)] bg-[var(--cbt-blue-bg)] border border-[var(--cbt-blue-border)] px-2 py-0.5 rounded">
                Berita Acara
              </span>
            </div>

            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Berita Acara Pelaksanaan Ujian</h2>
            <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
              Dokumen berita acara pertanggungjawaban proktor dan pengawas ruang mengenai jumlah hadir dan catatan jalannya asesmen.
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div>
                <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Mata Ujian</label>
                <select
                  value={selectedExamId}
                  onChange={e => setSelectedExamId(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
                >
                  {exams.map(e => (
                    <option key={e.id} value={e.id}>
                      {e.namaUjian}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Ruang Ujian</label>
                <select
                  value={selectedRoomName}
                  onChange={e => setSelectedRoomName(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
                >
                  {rooms.map(r => (
                    <option key={r.id} value={r.nomorRuang}>
                      {r.namaRuang} ({r.nomorRuang})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[var(--cbt-blue-text)] mb-1">Sesi Pelaksanaan</label>
                <select
                  value={sesiUjian}
                  onChange={e => setSesiUjian(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-medium"
                >
                  {[1, 2, 3, 4].map(sNum => {
                    const cfg = sessionConfigs.find(c => c.nomorSesi === sNum);
                    return (
                      <option key={sNum} value={sNum}>
                        {cfg ? `${cfg.namaSesi} (${cfg.jamMulai}-${cfg.jamSelesai})` : `Sesi ${sNum}`}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Nama Pengawas</label>
                <input
                  type="text"
                  value={namaPengawas}
                  onChange={e => setNamaPengawas(e.target.value)}
                  className="w-full px-3 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
                />
              </div>
            </div>
          </div>

          <button
            onClick={handlePrintBeritaAcara}
            className="w-full py-2.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-2"
          >
            <Download className="w-4 h-4" />
            <span>Generate PDF Berita Acara</span>
          </button>
        </div>

        {/* Card 3: Daftar Hadir Peserta */}
        <div className="bg-[var(--cbt-bg-card)] p-6 rounded-3xl border border-[var(--cbt-border)] shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-2xl bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]">
                <ClipboardList className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cbt-amber-text)] bg-[var(--cbt-amber-bg)] border border-[var(--cbt-amber-border)] px-2 py-0.5 rounded">
                Daftar Hadir
              </span>
            </div>

            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Daftar Hadir & Absensi Peserta</h2>
            <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
              Format lembar presensi resmi per ruang dengan kolom tanda tangan peserta ujian dan pengawas.
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div>
                <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Mata Ujian</label>
                <select
                  value={selectedExamId}
                  onChange={e => setSelectedExamId(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
                >
                  {exams.map(e => (
                    <option key={e.id} value={e.id}>
                      {e.namaUjian}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[var(--cbt-amber-text)] mb-1">Sesi Pelaksanaan</label>
                <select
                  value={sesiUjian}
                  onChange={e => setSesiUjian(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-medium"
                >
                  {[1, 2, 3, 4].map(sNum => {
                    const cfg = sessionConfigs.find(c => c.nomorSesi === sNum);
                    return (
                      <option key={sNum} value={sNum}>
                        {cfg ? `${cfg.namaSesi} (${cfg.jamMulai}-${cfg.jamSelesai})` : `Sesi ${sNum}`}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          <button
            onClick={handlePrintDaftarHadir}
            className="w-full py-2.5 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-2"
          >
            <Download className="w-4 h-4" />
            <span>Generate PDF Daftar Hadir</span>
          </button>
        </div>

        {/* Card 4: Rekapitulasi Nilai Resmi */}
        <div className="bg-[var(--cbt-bg-card)] p-6 rounded-3xl border border-[var(--cbt-border)] shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-2xl bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cbt-accent-text)] bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded">
                Rekap Nilai
              </span>
            </div>

            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Rekapitulasi Nilai Resmi Madrasah</h2>
            <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
              Laporan daftar nilai lengkap seluruh rombel peserta ujian, status KKM, dan tanda tangan Kepala Madrasah & Guru Pengampu.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
              <div>
                <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Pilih Ujian</label>
                <select
                  value={selectedExamId}
                  onChange={e => {
                    setSelectedExamId(e.target.value);
                    setRekapClassFilter('all');
                  }}
                  className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
                >
                  {exams.map(e => (
                    <option key={e.id} value={e.id}>
                      {e.namaUjian} ({e.subjectName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Cakupan Kelas</label>
                <select
                  value={effectiveRekapClass}
                  onChange={e => setRekapClassFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
                >
                  <option value="all">Seluruh Kelas ({activeExamResults.length} Siswa)</option>
                  {rekapClassOptions.map(className => {
                    const count = activeExamResults.filter(
                      r => (r.namaKelas || '').trim().toLowerCase() === className.trim().toLowerCase()
                    ).length;
                    return (
                      <option key={className} value={className}>
                        Kelas {className} ({count} Siswa)
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          <button
            onClick={handlePrintRekapNilai}
            className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-2"
          >
            <Download className="w-4 h-4" />
            <span>
              Generate PDF Rekap Nilai ({filteredRekapResults.length} Siswa •{' '}
              {effectiveRekapClass === 'all' ? 'Seluruh Kelas' : effectiveRekapClass})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
