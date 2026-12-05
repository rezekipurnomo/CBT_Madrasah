import React, { useState } from 'react';
import { useCBT } from '../context/CBTContext';
import {
  generateKartuPesertaPDF,
  generateBeritaAcaraPDF,
  generateDaftarHadirPDF,
  generateRekapNilaiPDF,
  generateRekapAllSubjectsPDF,
  generateStudentRaportPDF,
  type RaportSignatories
} from '../utils/pdfGenerator';
import {
  exportDaftarHadirToExcel,
  exportStudentAllSubjectsToExcel
} from '../utils/excelHelper';
import {
  computeStudentAttendanceMap,
  summarizeAttendance
} from '../utils/attendanceHelper';
import { buildStudentAllSubjectsRecap } from '../utils/studentRecapHelper';
import {
  Printer,
  CreditCard,
  FileCheck,
  ClipboardList,
  FileSpreadsheet,
  Download,
  Users,
  CheckCircle2,
  XCircle,
  Eye,
  Wifi,
  X,
  Search,
  Award,
  Save
} from 'lucide-react';

export const PrintCenter: React.FC = () => {
  const {
    students,
    users,
    classes,
    subjects,
    rooms,
    exams,
    examSessions,
    examResults,
    activityLogs,
    sessionConfigs,
    academicYears,
    semesters,
    madrasah,
    updateMadrasah,
    serverInfo,
    showToast
  } = useCBT();

  const activeAcademicYear = academicYears.find(ay => ay.statusAktif) || academicYears[0];
  const activeSemester = semesters.find(s => s.statusAktif) || semesters[0];

  // Filters for Kartu Peserta
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || 'cls-9a');

  // Filters for Berita Acara, Daftar Hadir & Rekapitulasi Nilai
  const [selectedExamId, setSelectedExamId] = useState<string>(exams[0]?.id || '');
  const [rekapClassFilter, setRekapClassFilter] = useState<string>('all');
  const [rekapPrintMode, setRekapPrintMode] = useState<'per_exam' | 'all_subjects'>('per_exam');
  const [allSubjClassFilter, setAllSubjClassFilter] = useState<string>('all');
  const [allSubjExamTypeFilter, setAllSubjExamTypeFilter] = useState<string>('all');
  const [raportClassFilter, setRaportClassFilter] = useState<string>('all');
  const [raportExamTypeFilter, setRaportExamTypeFilter] = useState<string>('all');
  const [raportTargetStudentId, setRaportTargetStudentId] = useState<string>('all');
  const [raportSignatories, setRaportSignatories] = useState<RaportSignatories>(() => ({
    proktorNama: madrasah.proktorNama || '',
    proktorNip: madrasah.proktorNip || '',
    teknisiNama: madrasah.teknisiNama || '',
    teknisiNip: madrasah.teknisiNip || '',
    pengawasNama: madrasah.pengawasNama || '',
    pengawasNip: madrasah.pengawasNip || '',
    kepalaNama: madrasah.kepalaMadrasah || '',
    kepalaNip: madrasah.nipKepalaMadrasah || '',
    kepalaJabatanLabel: 'Kepala Sekolah / Madrasah',
    tempatTanggalCetak: `${madrasah.kabupaten || 'Kota'}, ${new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })}`
  }));
  const [selectedRoomName, setSelectedRoomName] = useState<string>(rooms[0]?.nomorRuang || 'LAB-01');
  const [sesiUjian, setSesiUjian] = useState<number>(1);
  const [namaPengawas, setNamaPengawas] = useState<string>(rooms[0]?.pengawasUtama || 'Drs. H. Ahmad Fauzi, M.Pd');
  const [catatanKejadian] = useState<string>('Pelaksanaan ujian berjalan tertib, aman, dan lancar tanpa kendala teknis jaringan LAN.');

  // Dedicated Filters for Daftar Hadir & Absensi Peserta (Sesi, Kelas, Ruang)
  const [attendanceSesiFilter, setAttendanceSesiFilter] = useState<string>('all');
  const [attendanceClassFilter, setAttendanceClassFilter] = useState<string>('all');
  const [attendanceRoomFilter, setAttendanceRoomFilter] = useState<string>('all');

  // Attendance Preview Modal state
  const [showAttendancePreview, setShowAttendancePreview] = useState<boolean>(false);
  const [previewStatusFilter, setPreviewStatusFilter] = useState<'all' | 'hadir' | 'tidak_hadir'>('all');
  const [previewSearchQuery, setPreviewSearchQuery] = useState<string>('');

  const targetStudentsForCards = students.filter(
    s => s.classId === selectedClassId && s.status !== 'nonaktif'
  );
  const activeExam = exams.find(e => e.id === selectedExamId) || exams[0];
  const activeExamResults = examResults.filter(r => r.examId === activeExam?.id);

  // Automatic attendance map derived from student login history & exam sessions
  const attendanceMap = React.useMemo(() => {
    return computeStudentAttendanceMap({
      students,
      users,
      examSessions,
      activityLogs,
      examId: activeExam?.id
    });
  }, [students, users, examSessions, activityLogs, activeExam?.id]);

  // Preserve LAN server access URL display for student access
  const primaryLanUrl = React.useMemo(() => {
    if (serverInfo?.lanUrls && serverInfo.lanUrls.length > 0) {
      return serverInfo.lanUrls[0];
    }
    const hostIp = madrasah.serverIp || '192.168.1.10';
    const port = serverInfo?.port || madrasah.serverPort || 3000;
    return `http://${hostIp}:${port}`;
  }, [serverInfo, madrasah.serverIp, madrasah.serverPort]);

  const targetStudentsForRoom = React.useMemo(() => {
    const exactMatch = students.filter(
      s =>
        s.status !== 'nonaktif' &&
        (!s.ruangId || s.ruangId === selectedRoomName) &&
        Number(s.sesi || 1) === Number(sesiUjian)
    );
    if (exactMatch.length > 0) return exactMatch;
    return students.filter(
      s => s.status !== 'nonaktif' && (!s.ruangId || s.ruangId === selectedRoomName)
    );
  }, [students, selectedRoomName, sesiUjian]);

  const beritaAcaraAttendance = React.useMemo(
    () => summarizeAttendance(targetStudentsForRoom, attendanceMap),
    [targetStudentsForRoom, attendanceMap]
  );

  const attendanceClassOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    const add = (name?: string) => {
      const clean = (name || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    classes.forEach(c => add(c.namaKelas));
    students.forEach(s => add(s.namaKelas));
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'id'));
  }, [classes, students]);

  const filteredAttendanceStudents = React.useMemo(() => {
    return students
      .filter(s => {
        if (s.status === 'nonaktif') return false;
        if (attendanceSesiFilter !== 'all') {
          if (Number(s.sesi || 1) !== Number(attendanceSesiFilter)) return false;
        }
        if (attendanceClassFilter !== 'all') {
          if ((s.namaKelas || '').trim().toLowerCase() !== attendanceClassFilter.trim().toLowerCase()) {
            return false;
          }
        }
        if (attendanceRoomFilter !== 'all') {
          if ((s.ruangId || '').trim().toLowerCase() !== attendanceRoomFilter.trim().toLowerCase()) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const clsCmp = (a.namaKelas || '').localeCompare(b.namaKelas || '', 'id');
        if (clsCmp !== 0) return clsCmp;
        const sesiCmp = Number(a.sesi || 1) - Number(b.sesi || 1);
        if (sesiCmp !== 0) return sesiCmp;
        return (a.nomorPeserta || a.nama).localeCompare(b.nomorPeserta || b.nama, 'id');
      });
  }, [students, attendanceSesiFilter, attendanceClassFilter, attendanceRoomFilter]);

  const attendanceSummary = React.useMemo(
    () => summarizeAttendance(filteredAttendanceStudents, attendanceMap),
    [filteredAttendanceStudents, attendanceMap]
  );

  const excludedInactiveCount = React.useMemo(
    () => students.filter(s => s.status === 'nonaktif').length,
    [students]
  );

  const previewAttendanceStudents = React.useMemo(() => {
    const q = previewSearchQuery.trim().toLowerCase();
    return filteredAttendanceStudents.filter(st => {
      const info = attendanceMap[st.id];
      const isPresent = Boolean(info?.isPresent);
      if (previewStatusFilter === 'hadir' && !isPresent) return false;
      if (previewStatusFilter === 'tidak_hadir' && isPresent) return false;
      if (q) {
        const matchText = [
          st.nama,
          st.nisn,
          st.nomorPeserta,
          st.namaKelas,
          info?.lanIp || ''
        ]
          .join(' ')
          .toLowerCase();
        if (!matchText.includes(q)) return false;
      }
      return true;
    });
  }, [filteredAttendanceStudents, attendanceMap, previewStatusFilter, previewSearchQuery]);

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

  const availableAllSubjExamTypes = React.useMemo(() => {
    const set = new Set<string>();
    exams.forEach(e => {
      if (e.jenisUjian) set.add(e.jenisUjian);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [exams]);

  const effectiveAllSubjClass =
    allSubjClassFilter === 'all' ||
    attendanceClassOptions.some(c => c.toLowerCase() === allSubjClassFilter.trim().toLowerCase())
      ? allSubjClassFilter
      : 'all';

  const allSubjectsRecap = React.useMemo(() => {
    return buildStudentAllSubjectsRecap({
      students,
      subjects,
      exams,
      examResults,
      selectedClass: effectiveAllSubjClass,
      selectedExamType: allSubjExamTypeFilter,
      subjectScope: 'active_or_tested'
    });
  }, [students, subjects, exams, examResults, effectiveAllSubjClass, allSubjExamTypeFilter]);

  const effectiveRaportClass =
    raportClassFilter === 'all' ||
    attendanceClassOptions.some(c => c.toLowerCase() === raportClassFilter.trim().toLowerCase())
      ? raportClassFilter
      : 'all';

  const raportRecap = React.useMemo(() => {
    return buildStudentAllSubjectsRecap({
      students,
      subjects,
      exams,
      examResults,
      selectedClass: effectiveRaportClass,
      selectedExamType: raportExamTypeFilter,
      subjectScope: 'active_or_tested'
    });
  }, [students, subjects, exams, examResults, effectiveRaportClass, raportExamTypeFilter]);

  const targetRaportRows = React.useMemo(() => {
    if (raportTargetStudentId === 'all') return raportRecap.filteredRows;
    const match = raportRecap.filteredRows.find(r => r.studentId === raportTargetStudentId);
    return match ? [match] : raportRecap.filteredRows;
  }, [raportRecap.filteredRows, raportTargetStudentId]);

  const handlePrintKartu = () => {
    if (targetStudentsForCards.length === 0) {
      showToast('Tidak ada siswa berstatus aktif pada rombel kelas terpilih!', 'error');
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
      beritaAcaraAttendance.hadirCount,
      beritaAcaraAttendance.tidakHadirCount,
      madrasah,
      namaPengawas,
      catatanKejadian,
      resolvedTahunPelajaran,
      resolvedSemester
    );
    showToast('PDF Berita Acara Pelaksanaan Ujian berhasil digenerate!', 'success');
  };

  const resolveAttendanceLabels = () => {
    const sesiNum = attendanceSesiFilter === 'all' ? 'all' : Number(attendanceSesiFilter);
    const sesiCfg =
      sesiNum === 'all' ? undefined : sessionConfigs.find(c => c.nomorSesi === sesiNum);
    const sesiLabel =
      sesiNum === 'all'
        ? 'Semua Sesi'
        : sesiCfg
        ? `${sesiCfg.namaSesi} (${sesiCfg.jamMulai}-${sesiCfg.jamSelesai})`
        : `Sesi ${sesiNum}`;
    const classLabel =
      attendanceClassFilter === 'all' ? 'Semua Kelas' : `Kelas ${attendanceClassFilter}`;
    const roomObj =
      attendanceRoomFilter === 'all'
        ? undefined
        : rooms.find(r => r.nomorRuang === attendanceRoomFilter);
    const roomLabel =
      attendanceRoomFilter === 'all'
        ? 'Semua Ruang'
        : roomObj
        ? `${roomObj.namaRuang} (${roomObj.nomorRuang})`
        : attendanceRoomFilter;
    const resolvedTahunPelajaran =
      activeAcademicYear?.tahunPelajaran ||
      (activeExam
        ? academicYears.find(ay => ay.id === activeExam.academicYearId)?.tahunPelajaran
        : undefined) ||
      '-';
    const resolvedSemester = activeSemester?.semester || activeExam?.semester || '-';
    return {
      sesiNum,
      sesiLabel,
      classLabel,
      roomObj,
      roomLabel,
      resolvedTahunPelajaran,
      resolvedSemester
    };
  };

  const handlePrintDaftarHadir = () => {
    if (!activeExam) {
      showToast('Belum ada jadwal ujian yang tersedia untuk dicetak.', 'warning');
      return;
    }
    if (filteredAttendanceStudents.length === 0) {
      showToast('Tidak ada peserta aktif yang sesuai dengan filter Sesi dan Kelas terpilih.', 'warning');
      return;
    }
    const {
      sesiNum,
      sesiLabel,
      classLabel,
      roomObj,
      roomLabel,
      resolvedTahunPelajaran,
      resolvedSemester
    } = resolveAttendanceLabels();

    generateDaftarHadirPDF(
      activeExam,
      roomObj,
      sesiNum as number | 'all',
      filteredAttendanceStudents,
      madrasah,
      namaPengawas,
      {
        classLabel,
        sesiLabel,
        roomLabel,
        tahunPelajaran: resolvedTahunPelajaran,
        semester: resolvedSemester,
        attendanceMap
      }
    );
    showToast(
      `PDF Daftar Hadir (${attendanceSummary.hadirCount} Hadir, ${attendanceSummary.tidakHadirCount} Tidak Hadir) berhasil digenerate!`,
      'success'
    );
  };

  const handleExportDaftarHadirExcel = () => {
    if (!activeExam) {
      showToast('Belum ada jadwal ujian yang tersedia untuk diekspor.', 'warning');
      return;
    }
    if (filteredAttendanceStudents.length === 0) {
      showToast('Tidak ada peserta aktif yang sesuai dengan filter Sesi dan Kelas terpilih.', 'warning');
      return;
    }
    const {
      sesiLabel,
      classLabel,
      roomLabel,
      resolvedTahunPelajaran,
      resolvedSemester
    } = resolveAttendanceLabels();

    exportDaftarHadirToExcel({
      exam: activeExam,
      students: filteredAttendanceStudents,
      madrasah,
      sesiLabel,
      classLabel,
      roomLabel,
      pengawasName: namaPengawas,
      tahunPelajaran: resolvedTahunPelajaran,
      semester: resolvedSemester,
      attendanceMap
    });
    showToast(
      `File Excel Daftar Hadir (${attendanceSummary.hadirCount} Hadir, ${attendanceSummary.tidakHadirCount} Tidak Hadir) berhasil diunduh!`,
      'success'
    );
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

  const handlePrintRekapAllSubjectsPDF = () => {
    const classLabel =
      effectiveAllSubjClass === 'all' ? 'Seluruh Kelas' : `Kelas ${effectiveAllSubjClass}`;
    const examTypeLabel =
      allSubjExamTypeFilter === 'all' ? 'Semua Jenis Ujian' : allSubjExamTypeFilter;
    if (allSubjectsRecap.filteredRows.length === 0) {
      showToast(`Belum ada data siswa untuk ${classLabel}.`, 'warning');
      return;
    }
    generateRekapAllSubjectsPDF({
      recap: allSubjectsRecap,
      madrasah,
      classLabel,
      examTypeLabel
    });
    showToast(`PDF Rekap Nilai Semua Mapel (${classLabel}) berhasil digenerate!`, 'success');
  };

  const handleExportRekapAllSubjectsExcel = () => {
    const classLabel =
      effectiveAllSubjClass === 'all' ? 'Seluruh Kelas' : `Kelas ${effectiveAllSubjClass}`;
    const examTypeLabel =
      allSubjExamTypeFilter === 'all' ? 'Semua Jenis Ujian' : allSubjExamTypeFilter;
    if (allSubjectsRecap.filteredRows.length === 0) {
      showToast(`Belum ada data siswa untuk ${classLabel}.`, 'warning');
      return;
    }
    exportStudentAllSubjectsToExcel({
      recap: allSubjectsRecap,
      madrasah,
      classLabel,
      examTypeLabel
    });
    showToast(`File Excel Rekap Nilai Semua Mapel (${classLabel}) berhasil diunduh!`, 'success');
  };

  const handleSaveRaportSignatories = () => {
    updateMadrasah({
      proktorNama: raportSignatories.proktorNama || '',
      proktorNip: raportSignatories.proktorNip || '',
      teknisiNama: raportSignatories.teknisiNama || '',
      teknisiNip: raportSignatories.teknisiNip || '',
      pengawasNama: raportSignatories.pengawasNama || '',
      pengawasNip: raportSignatories.pengawasNip || '',
      kepalaMadrasah: raportSignatories.kepalaNama || madrasah.kepalaMadrasah,
      nipKepalaMadrasah: raportSignatories.kepalaNip || madrasah.nipKepalaMadrasah
    });
  };

  const handlePrintRaportSiswa = () => {
    const classLabel =
      effectiveRaportClass === 'all' ? 'Seluruh Kelas' : `Kelas ${effectiveRaportClass}`;
    if (targetRaportRows.length === 0) {
      showToast(`Belum ada data siswa untuk dicetak pada ${classLabel}.`, 'warning');
      return;
    }
    const examTypeLabel =
      raportExamTypeFilter === 'all' ? 'Semua Jenis Ujian' : raportExamTypeFilter;
    generateStudentRaportPDF({
      studentRows: targetRaportRows,
      subjectColumns: raportRecap.subjectColumns,
      madrasah,
      examTypeLabel,
      tahunPelajaran: activeAcademicYear?.tahunPelajaran || '-',
      semester: activeSemester?.semester || '-',
      studentsMeta: students,
      rooms,
      signatories: raportSignatories
    });
    showToast(
      targetRaportRows.length === 1
        ? `PDF Raport Nilai ${targetRaportRows[0].studentName} berhasil digenerate!`
        : `PDF Raport Nilai (${targetRaportRows.length} siswa • ${classLabel}) berhasil digenerate!`,
      'success'
    );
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
              Cetak instan kartu peserta ber-barcode, berita acara, daftar hadir otomatis berdasarkan riwayat login siswa, dan rekapitulasi nilai resmi.
            </p>
          </div>
        </div>

        {/* Preserved LAN Access IP Indicator for Student Access */}
        <div className="px-3.5 py-2 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] flex items-center gap-2.5 shrink-0">
          <Wifi className="w-4 h-4 text-[var(--cbt-accent-text)] shrink-0" />
          <div className="text-[11px] leading-tight">
            <div className="font-semibold text-[var(--cbt-text-secondary)]">Akses Siswa LAN</div>
            <div className="font-mono font-bold text-[var(--cbt-text-primary)]">{primaryLanUrl}</div>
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
              Cetak kartu peserta resmi bagi siswa berstatus aktif lengkap dengan nomor peserta, NISN, username login CBT, dan barcode Kepala Madrasah.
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
                    {c.namaKelas}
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
            <span>Generate PDF Kartu ({targetStudentsForCards.length} Siswa Aktif)</span>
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
              Dokumen berita acara pertanggungjawaban proktor dan pengawas ruang dengan jumlah hadir/tidak hadir otomatis dari riwayat login peserta.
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
            <span>
              Generate PDF Berita Acara ({beritaAcaraAttendance.hadirCount} Hadir / {beritaAcaraAttendance.tidakHadirCount} Absen)
            </span>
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
                Absensi Riwayat Login
              </span>
            </div>

            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">Daftar Hadir & Absensi Peserta</h2>
            <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
              Status Hadir & Tidak Hadir peserta didik aktif terisi otomatis berdasarkan riwayat login siswa lengkap dengan waktu login dan IP LAN.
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
                <label className="block font-semibold text-[var(--cbt-amber-text)] mb-1">Filter Sesi</label>
                <select
                  value={attendanceSesiFilter}
                  onChange={e => setAttendanceSesiFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-medium"
                >
                  <option value="all">Semua Sesi</option>
                  {[1, 2, 3, 4].map(sNum => {
                    const cfg = sessionConfigs.find(c => c.nomorSesi === sNum);
                    return (
                      <option key={sNum} value={String(sNum)}>
                        {cfg ? `${cfg.namaSesi} (${cfg.jamMulai}-${cfg.jamSelesai})` : `Sesi ${sNum}`}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[var(--cbt-amber-text)] mb-1">Filter Kelas</label>
                <select
                  value={attendanceClassFilter}
                  onChange={e => setAttendanceClassFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-medium"
                >
                  <option value="all">Semua Kelas</option>
                  {attendanceClassOptions.map(clsName => (
                    <option key={clsName} value={clsName}>
                      Kelas {clsName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Ruang Ujian</label>
                <select
                  value={attendanceRoomFilter}
                  onChange={e => setAttendanceRoomFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
                >
                  <option value="all">Semua Ruang</option>
                  {rooms.map(r => (
                    <option key={r.id} value={r.nomorRuang}>
                      {r.namaRuang} ({r.nomorRuang})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Automatic Attendance Live Summary */}
            <div className="p-2.5 rounded-xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] space-y-2">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="px-2 py-1.5 rounded-lg bg-[var(--cbt-bg-card)] border border-[var(--cbt-border)]">
                  <div className="text-[10px] text-[var(--cbt-text-muted)] font-medium flex items-center justify-center gap-1">
                    <Users className="w-3 h-3" />
                    <span>Peserta Aktif</span>
                  </div>
                  <div className="text-sm font-extrabold font-mono text-[var(--cbt-text-primary)]">
                    {attendanceSummary.total}
                  </div>
                </div>
                <div className="px-2 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold flex items-center justify-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Hadir</span>
                  </div>
                  <div className="text-sm font-extrabold font-mono text-emerald-700 dark:text-emerald-300">
                    {attendanceSummary.hadirCount}
                  </div>
                </div>
                <div className="px-2 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30">
                  <div className="text-[10px] text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-center gap-1">
                    <XCircle className="w-3 h-3" />
                    <span>Tidak Hadir</span>
                  </div>
                  <div className="text-sm font-extrabold font-mono text-rose-700 dark:text-rose-300">
                    {attendanceSummary.tidakHadirCount}
                  </div>
                </div>
              </div>

              {excludedInactiveCount > 0 && (
                <div className="text-[10px] text-center text-[var(--cbt-text-muted)]">
                  {excludedInactiveCount} siswa berstatus nonaktif dikecualikan dari daftar hadir ujian.
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowAttendancePreview(true)}
                className="w-full py-1.5 px-3 rounded-lg bg-[var(--cbt-bg-card)] hover:bg-[var(--cbt-accent-soft)] border border-[var(--cbt-border-strong)] text-[11px] font-bold text-[var(--cbt-text-primary)] flex items-center justify-center gap-1.5 transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-[var(--cbt-amber-text)]" />
                <span>Lihat Detail Absensi & Riwayat Login ({attendanceSummary.total} Peserta)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              onClick={handlePrintDaftarHadir}
              className="w-full py-2.5 px-3 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Generate PDF</span>
            </button>

            <button
              onClick={handleExportDaftarHadirExcel}
              className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Generate Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Card 4: Rekapitulasi Nilai Resmi */}
        <div className="bg-[var(--cbt-bg-card)] p-6 rounded-3xl border border-[var(--cbt-border)] shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="p-2.5 rounded-2xl bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <div className="inline-flex bg-[var(--cbt-bg-subtle)] p-0.5 rounded-xl border border-[var(--cbt-border)] text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setRekapPrintMode('per_exam')}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    rekapPrintMode === 'per_exam'
                      ? 'bg-[var(--cbt-bg-card)] text-[var(--cbt-accent-text)] shadow-xs'
                      : 'text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
                  }`}
                >
                  Per Ujian
                </button>
                <button
                  type="button"
                  onClick={() => setRekapPrintMode('all_subjects')}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    rekapPrintMode === 'all_subjects'
                      ? 'bg-[var(--cbt-bg-card)] text-[var(--cbt-accent-text)] shadow-xs'
                      : 'text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
                  }`}
                >
                  Semua Mapel
                </button>
              </div>
            </div>

            <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">
              {rekapPrintMode === 'all_subjects'
                ? 'Rekapitulasi Nilai Per Siswa (Semua Mapel)'
                : 'Rekapitulasi Nilai Resmi Madrasah'}
            </h2>
            <p className="text-xs text-[var(--cbt-text-secondary)] leading-relaxed">
              {rekapPrintMode === 'all_subjects'
                ? 'Rekap lintas seluruh mata pelajaran per peserta didik lengkap dengan peringkat, rata-rata kolektif, dan status ketuntasan KKM.'
                : 'Laporan daftar nilai lengkap seluruh rombel peserta ujian, status KKM, dan tanda tangan Kepala Madrasah & Guru Pengampu.'}
            </p>

            {rekapPrintMode === 'per_exam' ? (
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
                    <option value="all">Seluruh Kelas</option>
                    {rekapClassOptions.map(className => (
                      <option key={className} value={className}>
                        Kelas {className}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                <div>
                  <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Jenis Ujian</label>
                  <select
                    value={allSubjExamTypeFilter}
                    onChange={e => setAllSubjExamTypeFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
                  >
                    <option value="all">Semua Jenis Ujian</option>
                    {availableAllSubjExamTypes.map(typeName => (
                      <option key={typeName} value={typeName}>
                        {typeName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Cakupan Kelas</label>
                  <select
                    value={effectiveAllSubjClass}
                    onChange={e => setAllSubjClassFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
                  >
                    <option value="all">Seluruh Kelas</option>
                    {attendanceClassOptions.map(className => (
                      <option key={className} value={className}>
                        Kelas {className}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {rekapPrintMode === 'per_exam' ? (
            <button
              onClick={handlePrintRekapNilai}
              className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>
                Generate PDF Rekap Nilai ({filteredRekapResults.length} Siswa •{' '}
                {effectiveRekapClass === 'all' ? 'Seluruh Kelas' : effectiveRekapClass})
              </span>
            </button>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handlePrintRekapAllSubjectsPDF}
                className="w-full py-2.5 px-3 bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>PDF ({allSubjectsRecap.filteredRows.length} Siswa)</span>
              </button>
              <button
                type="button"
                onClick={handleExportRekapAllSubjectsExcel}
                className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Excel ({allSubjectsRecap.subjectColumns.length} Mapel)</span>
              </button>
            </div>
          )}
        </div>

        {/* Card 5: Raport Nilai Siswa (Ditandatangani Proktor, Teknisi, Pengawas & Kepala Sekolah/Madrasah) */}
        <div className="md:col-span-2 bg-[var(--cbt-bg-card)] p-6 rounded-3xl border border-[var(--cbt-border)] shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--cbt-border)]">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">
                    Cetak Raport Nilai Siswa Resmi
                  </h2>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cbt-accent-text)] bg-[var(--cbt-accent-soft)] border border-[var(--cbt-accent-border)] px-2 py-0.5 rounded">
                    4 Tanda Tangan Resmi
                  </span>
                </div>
                <p className="text-xs text-[var(--cbt-text-secondary)] mt-0.5">
                  Cetak raport nilai per siswa (satuan atau seluruh kelas) yang ditandatangani oleh Proktor, Teknisi, Pengawas, serta diketahui Kepala Sekolah / Madrasah.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveRaportSignatories}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-bold transition-colors shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
              <span>Simpan Default Penandatangan</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Jenis Ujian</label>
              <select
                value={raportExamTypeFilter}
                onChange={e => setRaportExamTypeFilter(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
              >
                <option value="all">Semua Jenis Ujian</option>
                {availableAllSubjExamTypes.map(typeName => (
                  <option key={typeName} value={typeName}>
                    {typeName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Cakupan Kelas</label>
              <select
                value={effectiveRaportClass}
                onChange={e => {
                  setRaportClassFilter(e.target.value);
                  setRaportTargetStudentId('all');
                }}
                className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
              >
                <option value="all">Seluruh Kelas</option>
                {attendanceClassOptions.map(className => (
                  <option key={className} value={className}>
                    Kelas {className}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Target Cetak Siswa</label>
              <select
                value={
                  raportTargetStudentId === 'all' ||
                  raportRecap.filteredRows.some(r => r.studentId === raportTargetStudentId)
                    ? raportTargetStudentId
                    : 'all'
                }
                onChange={e => setRaportTargetStudentId(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
              >
                <option value="all">Semua Siswa Terpilih ({raportRecap.filteredRows.length} Siswa)</option>
                {raportRecap.filteredRows.map(row => (
                  <option key={row.studentId} value={row.studentId}>
                    {row.studentName} ({row.namaKelas})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs p-4 rounded-2xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)]">
            <div className="space-y-1.5">
              <div className="font-bold text-[var(--cbt-text-primary)]">1. Proktor</div>
              <input
                type="text"
                placeholder="Nama Proktor"
                value={raportSignatories.proktorNama || ''}
                onChange={e => setRaportSignatories(prev => ({ ...prev, proktorNama: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg"
              />
              <input
                type="text"
                placeholder="NIP / ID (Opsional)"
                value={raportSignatories.proktorNip || ''}
                onChange={e => setRaportSignatories(prev => ({ ...prev, proktorNip: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-[var(--cbt-text-primary)]">2. Teknisi</div>
              <input
                type="text"
                placeholder="Nama Teknisi"
                value={raportSignatories.teknisiNama || ''}
                onChange={e => setRaportSignatories(prev => ({ ...prev, teknisiNama: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg"
              />
              <input
                type="text"
                placeholder="NIP / ID (Opsional)"
                value={raportSignatories.teknisiNip || ''}
                onChange={e => setRaportSignatories(prev => ({ ...prev, teknisiNip: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-[var(--cbt-text-primary)]">3. Pengawas</div>
              <input
                type="text"
                placeholder="Kosong = Pengawas Ruang"
                value={raportSignatories.pengawasNama || ''}
                onChange={e => setRaportSignatories(prev => ({ ...prev, pengawasNama: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg"
              />
              <input
                type="text"
                placeholder="NIP (Opsional)"
                value={raportSignatories.pengawasNip || ''}
                onChange={e => setRaportSignatories(prev => ({ ...prev, pengawasNip: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-[var(--cbt-text-primary)]">4. Mengetahui Kepala</div>
              <input
                type="text"
                placeholder="Nama Kepala Sekolah/Madrasah"
                value={raportSignatories.kepalaNama || ''}
                onChange={e => setRaportSignatories(prev => ({ ...prev, kepalaNama: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg"
              />
              <input
                type="text"
                placeholder="NIP Kepala"
                value={raportSignatories.kepalaNip || ''}
                onChange={e => setRaportSignatories(prev => ({ ...prev, kepalaNip: e.target.value }))}
                className="w-full px-2.5 py-1.5 bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs">
            <div>
              <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Label Jabatan Kepala</label>
              <input
                type="text"
                value={raportSignatories.kepalaJabatanLabel || 'Kepala Sekolah / Madrasah'}
                onChange={e => setRaportSignatories(prev => ({ ...prev, kepalaJabatanLabel: e.target.value }))}
                className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">Tempat &amp; Tanggal Cetak</label>
              <input
                type="text"
                value={raportSignatories.tempatTanggalCetak || ''}
                onChange={e => setRaportSignatories(prev => ({ ...prev, tempatTanggalCetak: e.target.value }))}
                className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl"
              />
            </div>
            <button
              type="button"
              onClick={handlePrintRaportSiswa}
              className="w-full py-2.5 px-4 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                Cetak PDF Raport Nilai ({targetRaportRows.length} Siswa • {raportRecap.subjectColumns.length} Mapel)
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal Preview Daftar Hadir & Absensi Otomatis */}
      {showAttendancePreview && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--cbt-bg-card)] border border-[var(--cbt-border)] rounded-2xl shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-[var(--cbt-border)] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[var(--cbt-text-primary)]">
                  Preview Daftar Hadir & Absensi Peserta (Berdasarkan Riwayat Login)
                </h3>
                <p className="text-xs text-[var(--cbt-text-secondary)]">
                  Ujian: <span className="font-semibold">{activeExam?.namaUjian || '-'}</span> • Akses LAN:{' '}
                  <span className="font-mono font-semibold text-[var(--cbt-accent-text)]">{primaryLanUrl}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAttendancePreview(false)}
                className="p-2 rounded-xl hover:bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)]"
                aria-label="Tutup preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter & Summary Bar */}
            <div className="px-5 py-3 bg-[var(--cbt-bg-subtle)] border-b border-[var(--cbt-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewStatusFilter('all')}
                  className={`px-3 py-1.5 rounded-lg font-bold border transition-colors ${
                    previewStatusFilter === 'all'
                      ? 'bg-[var(--cbt-accent)] text-white border-[var(--cbt-accent)]'
                      : 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-secondary)] border-[var(--cbt-border)]'
                  }`}
                >
                  Semua ({attendanceSummary.total})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewStatusFilter('hadir')}
                  className={`px-3 py-1.5 rounded-lg font-bold border transition-colors ${
                    previewStatusFilter === 'hadir'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  Hadir ({attendanceSummary.hadirCount})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewStatusFilter('tidak_hadir')}
                  className={`px-3 py-1.5 rounded-lg font-bold border transition-colors ${
                    previewStatusFilter === 'tidak_hadir'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                  }`}
                >
                  Tidak Hadir ({attendanceSummary.tidakHadirCount})
                </button>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={previewSearchQuery}
                  onChange={e => setPreviewSearchQuery(e.target.value)}
                  placeholder="Cari nama, NISN, atau IP LAN..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--cbt-bg-card)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-lg focus:outline-none focus:border-[var(--cbt-accent)]"
                />
              </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] font-bold border-b border-[var(--cbt-border)]">
                  <tr>
                    <th className="p-3">No</th>
                    <th className="p-3">No. Peserta / NISN</th>
                    <th className="p-3">Nama Peserta</th>
                    <th className="p-3">Kelas & Sesi</th>
                    <th className="p-3 text-center">Status Kehadiran</th>
                    <th className="p-3 text-center">Riwayat Login</th>
                    <th className="p-3">IP Siswa (LAN)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cbt-border)]">
                  {previewAttendanceStudents.length > 0 ? (
                    previewAttendanceStudents.map((st, idx) => {
                      const info = attendanceMap[st.id];
                      const isPresent = Boolean(info?.isPresent);
                      return (
                        <tr key={st.id} className="hover:bg-[var(--cbt-bg-subtle)]">
                          <td className="p-3 font-mono text-[var(--cbt-text-muted)]">{idx + 1}</td>
                          <td className="p-3">
                            <div className="font-mono font-semibold text-[var(--cbt-text-primary)]">{st.nomorPeserta || '-'}</div>
                            <div className="font-mono text-[11px] text-[var(--cbt-text-muted)]">{st.nisn || '-'}</div>
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-[var(--cbt-text-primary)]">{st.nama}</div>
                            <div className="text-[11px] text-[var(--cbt-text-muted)]">{info?.activityLabel || 'Belum Login'}</div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-[var(--cbt-text-primary)]">{st.namaKelas || '-'}</div>
                            <div className="text-[11px] text-[var(--cbt-text-muted)]">
                              Sesi {st.sesi || 1} • {st.ruangId || '-'}
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            {isPresent ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Hadir
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                                <XCircle className="w-3.5 h-3.5" />
                                Tidak Hadir
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-center font-mono text-[var(--cbt-text-primary)]">
                            {info?.loginDateTime || '-'}
                          </td>
                          <td className="p-3 font-mono text-[var(--cbt-text-secondary)]">
                            {info?.lanIp || '-'}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-[var(--cbt-text-muted)]">
                        Tidak ada peserta yang sesuai dengan filter ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 border-t border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[var(--cbt-text-secondary)]">
                Menampilkan <span className="font-bold text-[var(--cbt-text-primary)]">{previewAttendanceStudents.length}</span> dari{' '}
                <span className="font-bold text-[var(--cbt-text-primary)]">{attendanceSummary.total}</span> peserta aktif terdaftar
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintDaftarHadir}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Generate PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportDaftarHadirExcel}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Generate Excel (.xlsx)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
