import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  MadrasahProfile,
  Student,
  Exam,
  ExamResult,
  ExamRoom,
  ExamRoomLayout,
  RoomSeatAssignment,
  KisiKisi
} from '../types';
import type { StudentAttendanceInfo } from './attendanceHelper';
import type { StudentAllSubjectsRecap, StudentAllSubjectsRow } from './studentRecapHelper';

export function generateKartuPesertaPDF(
  students: Student[],
  madrasah: MadrasahProfile,
  classNameOrExam: string = 'Seluruh Rombel',
  token?: string
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const cardWidth = 88;
  const cardHeight = 58;
  const marginX = 12;
  const marginY = 12;
  const gapX = 10;
  const gapY = 10;

  let currentX = marginX;
  let currentY = marginY;
  let countOnPage = 0;

  students.forEach((student) => {
    if (countOnPage === 8) {
      doc.addPage();
      currentX = marginX;
      currentY = marginY;
      countOnPage = 0;
    }

    // Outer card border
    doc.setDrawColor(16, 185, 129); // Emerald
    doc.setLineWidth(0.6);
    doc.roundedRect(currentX, currentY, cardWidth, cardHeight, 2, 2);

    // Card Header Bar
    doc.setFillColor(6, 95, 70); // Dark emerald
    doc.rect(currentX + 0.3, currentY + 0.3, cardWidth - 0.6, 11, 'F');

    // Header Text
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('KARTU PESERTA UJIAN CBT MADRASAH', currentX + cardWidth / 2, currentY + 4.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.text(madrasah.namaMadrasah.toUpperCase(), currentX + cardWidth / 2, currentY + 8.5, { align: 'center' });

    // Photo Box Placeholder
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(241, 245, 249);
    doc.rect(currentX + 4, currentY + 14, 15, 20, 'FD');
    doc.setFontSize(5);
    doc.setTextColor(100, 116, 139);
    doc.text('FOTO 2x3', currentX + 11.5, currentY + 24.5, { align: 'center' });

    // Details text
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(6.5);
    const startTextX = currentX + 22;
    let textY = currentY + 16;

    const labelVal = [
      ['No. Peserta', `: ${student.nomorPeserta}`],
      ['NISN / NIS', `: ${student.nisn} / ${student.nis}`],
      ['Nama', `: ${student.nama.length > 20 ? student.nama.substring(0, 18) + '...' : student.nama}`],
      ['Kelas', `: ${student.namaKelas}`],
      ['Username', `: ${student.username}`],
      ['Password', `: ****** (Sesuai Akun)`]
    ];

    labelVal.forEach(([lbl, val]) => {
      doc.setFont('helvetica', 'bold');
      doc.text(lbl, startTextX, textY);
      doc.setFont('helvetica', 'normal');
      doc.text(val, startTextX + 16, textY);
      textY += 3.8;
    });

    // Info bar at bottom
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(187, 247, 208);
    doc.rect(currentX + 3, currentY + 41, cardWidth - 6, 8, 'FD');

    doc.setFontSize(6);
    doc.setTextColor(22, 101, 52);
    doc.setFont('helvetica', 'bold');
    doc.text(`Rombel: ${classNameOrExam} | Sesi: ${student.sesi || 1}`, currentX + 5, currentY + 44.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`Ruang: ${student.ruangId || 'LAB-01'} | Server: ${madrasah.serverIp}`, currentX + 5, currentY + 47.5);

    // Footer signature notice
    doc.setFontSize(5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Kepala Madrasah: ${madrasah.kepalaMadrasah}`, currentX + cardWidth - 4, currentY + 54, { align: 'right' });

    // Grid calculations (2 cols x 4 rows)
    countOnPage++;
    if (countOnPage % 2 === 1) {
      currentX += cardWidth + gapX;
    } else {
      currentX = marginX;
      currentY += cardHeight + gapY;
    }
  });

  doc.save(`Kartu_Peserta_CBT_${madrasah.namaMadrasah.replace(/\s+/g, '_')}.pdf`);
}

export function generateBeritaAcaraPDF(
  exam: Exam,
  room: ExamRoom | any,
  sesi: number = 1,
  hadirCount: number = 0,
  tidakHadirCount: number = 0,
  madrasah: MadrasahProfile,
  pengawasName?: string,
  catatanRuang: string = 'Pelaksanaan ujian berlangsung tertib, lancar, dan tanpa kendala teknis jaringan LAN.',
  tahunPelajaran?: string,
  semester?: string
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const resolvedTahunPelajaran = (tahunPelajaran || '').trim() || '-';
  const resolvedSemester = (semester || exam.semester || '').trim() || '-';

  // KOP SURAT MADRASAH
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('KEMENTERIAN AGAMA REPUBLIK INDONESIA', pageWidth / 2, 16, { align: 'center' });
  doc.setFontSize(13);
  doc.text(madrasah.namaMadrasah.toUpperCase(), pageWidth / 2, 22, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`${madrasah.alamat}, Desa ${madrasah.desa}, Kec. ${madrasah.kecamatan}, Kab. ${madrasah.kabupaten}`, pageWidth / 2, 27, { align: 'center' });
  doc.text(`Telp: ${madrasah.telepon} | Email: ${madrasah.email} | NPSN: ${madrasah.npsn} | NSM: ${madrasah.nsm}`, pageWidth / 2, 31, { align: 'center' });

  // Divider line
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.line(15, 34, pageWidth - 15, 34);
  doc.setLineWidth(0.2);
  doc.line(15, 35, pageWidth - 15, 35);

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('BERITA ACARA PELAKSANAAN UJIAN CBT', pageWidth / 2, 43, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Tahun Pelajaran ${resolvedTahunPelajaran} - Semester ${resolvedSemester}`, pageWidth / 2, 48, { align: 'center' });

  // Body introductory paragraph
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  const introText = `Pada hari ini, ${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, di ${madrasah.namaMadrasah}, telah dilaksanakan Ujian Berbasis Komputer (Computer Based Test) dengan rincian sebagai berikut:`;
  const splitIntro = doc.splitTextToSize(introText, pageWidth - 30);
  doc.text(splitIntro, 15, 56);

  // Exam Meta Table
  const totalPeserta = hadirCount + tidakHadirCount;
  const metaBody = [
    ['Nama Ujian / Kode', `: ${exam.namaUjian} (${exam.kodeUjian})`],
    ['Mata Pelajaran', `: ${exam.subjectName}`],
    ['Tingkat / Kelas', `: ${exam.targetClassNames.join(', ')}`],
    ['Hari, Tanggal', `: ${exam.tanggalMulai}`],
    ['Waktu / Durasi', `: ${exam.jamMulai} - ${exam.jamSelesai} (${exam.durasiMenit} Menit)`],
    ['Ruang / Sesi Ujian', `: ${room?.namaRuang || 'LAB-01'} (Sesi ${sesi})`],
    ['Jumlah Peserta Hadir', `: ${hadirCount} Siswa`],
    ['Jumlah Tidak Hadir', `: ${tidakHadirCount} Siswa`],
    ['Token Ujian Digunakan', `: ${exam.token || '-'}`]
  ];

  let currentY = 66;
  metaBody.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 20, currentY);
    doc.setFont('helvetica', 'normal');
    doc.text(value, 80, currentY);
    currentY += 5.5;
  });

  // Catatan Pelaksanaan
  currentY += 4;
  doc.setFont('helvetica', 'bold');
  doc.text('Catatan Selama Pelaksanaan Ujian:', 15, currentY);
  currentY += 5;
  doc.setFont('helvetica', 'normal');
  doc.rect(15, currentY, pageWidth - 30, 20);
  doc.text(doc.splitTextToSize(catatanRuang, pageWidth - 36), 18, currentY + 5);

  currentY += 26;
  const closingText = 'Demikian berita acara ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya.';
  doc.text(closingText, 15, currentY);

  // Signature section
  currentY += 12;
  const colLeft = 25;
  const colRight = pageWidth - 70;

  doc.text(`Mengetahui,`, colLeft, currentY);
  doc.text(`Kepala ${madrasah.namaMadrasah}`, colLeft, currentY + 5);

  doc.text(`${madrasah.kabupaten}, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, colRight, currentY);
  doc.text(`Pengawas / Proktor Ruang`, colRight, currentY + 5);

  currentY += 28;
  doc.setFont('helvetica', 'bold');
  doc.text(madrasah.kepalaMadrasah, colLeft, currentY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`NIP. ${madrasah.nipKepalaMadrasah}`, colLeft, currentY + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(pengawasName || room?.pengawasUtama || 'Pengawas Ruang', colRight, currentY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`NIP. 198205142008011012`, colRight, currentY + 4);

  doc.save(`Berita_Acara_CBT_${exam.kodeUjian}.pdf`);
}

export function generateDaftarHadirPDF(
  exam: Exam,
  room: ExamRoom | any,
  sesi: number | 'all' = 1,
  students: Student[],
  madrasah: MadrasahProfile,
  pengawasName?: string,
  options?: {
    classLabel?: string;
    sesiLabel?: string;
    roomLabel?: string;
    tahunPelajaran?: string;
    semester?: string;
    attendanceMap?: Record<string, StudentAttendanceInfo>;
  }
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const resolvedClassLabel = options?.classLabel || 'Semua Kelas';
  const resolvedSesiLabel =
    options?.sesiLabel || (sesi === 'all' ? 'Semua Sesi' : `Sesi ${sesi}`);
  const resolvedRoomLabel =
    options?.roomLabel || (room?.namaRuang ? `${room.namaRuang} (${room.nomorRuang || '-'})` : 'Semua Ruang');
  const attendanceMap = options?.attendanceMap || {};

  let hadirCount = 0;
  for (const st of students) {
    if (attendanceMap[st.id]?.isPresent) hadirCount += 1;
  }
  const tidakHadirCount = Math.max(0, students.length - hadirCount);

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('DAFTAR HADIR & ABSENSI PESERTA UJIAN CBT', pageWidth / 2, 15, { align: 'center' });
  doc.setFontSize(12);
  doc.text(madrasah.namaMadrasah.toUpperCase(), pageWidth / 2, 21, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const yearSemText =
    options?.tahunPelajaran || options?.semester
      ? ` | TP ${options?.tahunPelajaran || '-'} (${options?.semester || '-'})`
      : '';
  doc.text(
    `Mata Ujian: ${exam.namaUjian} | Tanggal: ${exam.tanggalMulai}${yearSemText}`,
    pageWidth / 2,
    26,
    { align: 'center' }
  );
  doc.text(
    `Sesi: ${resolvedSesiLabel} | Kelas: ${resolvedClassLabel} | Ruang: ${resolvedRoomLabel}`,
    pageWidth / 2,
    30.5,
    { align: 'center' }
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Total: ${students.length} Peserta  |  Hadir (Login): ${hadirCount}  |  Tidak Hadir: ${tidakHadirCount}`,
    pageWidth / 2,
    35,
    { align: 'center' }
  );

  // Table Data
  const tableData = students.map((st, i) => {
    const info = attendanceMap[st.id];
    const statusText = info ? (info.isPresent ? 'HADIR' : 'TIDAK HADIR') : '-';
    const timeIpText = info?.isPresent
      ? `${info.loginDateTime}${info.lanIp && info.lanIp !== '-' ? `\nIP: ${info.lanIp}` : ''}`
      : '-';
    return [
      (i + 1).toString(),
      st.nomorPeserta || '-',
      `${st.nama}\nNISN: ${st.nisn || '-'}`,
      st.namaKelas || '-',
      `Sesi ${st.sesi || 1}`,
      statusText,
      timeIpText,
      `${i + 1}. ..........`
    ];
  });

  autoTable(doc, {
    startY: 39,
    head: [['No', 'No. Peserta', 'Nama Peserta', 'Kelas', 'Sesi', 'Status', 'Riwayat Login / IP LAN', 'Paraf']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 7.5
    },
    styles: {
      fontSize: 7.3,
      cellPadding: 2,
      valign: 'middle'
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'center', cellWidth: 23 },
      2: { halign: 'left' },
      3: { halign: 'center', cellWidth: 16 },
      4: { halign: 'center', cellWidth: 13 },
      5: { halign: 'center', cellWidth: 21, fontStyle: 'bold' },
      6: { halign: 'center', cellWidth: 34 },
      7: { halign: 'left', cellWidth: 19 }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const val = String(data.cell.raw || '');
        if (val === 'HADIR') {
          data.cell.styles.textColor = [5, 122, 85];
          data.cell.styles.fillColor = [236, 253, 245];
        } else if (val === 'TIDAK HADIR') {
          data.cell.styles.textColor = [190, 18, 60];
          data.cell.styles.fillColor = [255, 241, 242];
        }
      }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 9;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Rekapitulasi Kehadiran (Riwayat Login): Hadir ${hadirCount} / Tidak Hadir ${tidakHadirCount} (Total ${students.length} Peserta)`,
    15,
    finalY
  );

  const signY = finalY + 9;
  const colRight = pageWidth - 70;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(`${madrasah.kabupaten}, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, colRight, signY);
  doc.text(`Pengawas Ruang,`, colRight, signY + 5);

  doc.setFont('helvetica', 'bold');
  doc.text(pengawasName || room?.pengawasUtama || 'Pengawas Ruang', colRight, signY + 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`NIP. ........................................`, colRight, signY + 28);

  const safeExam = (exam.kodeUjian || 'UJIAN').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeSesi = sesi === 'all' ? 'Semua_Sesi' : `Sesi_${sesi}`;
  const safeClass = resolvedClassLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Daftar_Hadir_${safeExam}_${safeSesi}_${safeClass}.pdf`);
}

export function generateRekapNilaiPDF(
  exam: Exam,
  results: ExamResult[],
  madrasah: MadrasahProfile,
  classLabel?: string
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const resolvedClassLabel = classLabel && classLabel.trim() ? classLabel.trim() : 'Seluruh Kelas';

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`DAFTAR HASIL & REKAPITULASI NILAI UJIAN CBT`, pageWidth / 2, 14, { align: 'center' });
  doc.setFontSize(10);
  doc.text(madrasah.namaMadrasah.toUpperCase(), pageWidth / 2, 19, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Ujian: ${exam.namaUjian} | Kelas: ${resolvedClassLabel} | Mapel: ${exam.subjectName} | KKM: ${exam.nilaiMinimum} | Waktu: ${exam.tanggalMulai}`, pageWidth / 2, 24, { align: 'center' });

  // Table
  const tableData = results.map((res, i) => [
    (i + 1).toString(),
    res.nisn,
    res.studentName,
    res.namaKelas,
    `${res.benarCount}/${res.totalSoal}`,
    `${res.salahCount}`,
    `${res.kosongCount}`,
    res.nilaiObjektif.toString(),
    res.nilaiEssay.toString(),
    res.nilaiAkhir.toString(),
    res.statusLulus
  ]);

  autoTable(doc, {
    startY: 28,
    head: [['No', 'NISN', 'Nama Siswa', 'Kelas', 'Benar', 'Salah', 'Kosong', 'Skor PG', 'Skor Essay', 'Nilai Akhir', 'Status']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center'
    },
    styles: {
      fontSize: 8,
      cellPadding: 2
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', cellWidth: 25 },
      2: { halign: 'left' },
      3: { halign: 'center', cellWidth: 25 },
      4: { halign: 'center', cellWidth: 16 },
      5: { halign: 'center', cellWidth: 14 },
      6: { halign: 'center', cellWidth: 14 },
      7: { halign: 'center', cellWidth: 18 },
      8: { halign: 'center', cellWidth: 18 },
      9: { halign: 'center', fontStyle: 'bold', cellWidth: 20 },
      10: { halign: 'center', fontStyle: 'bold', cellWidth: 24 }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 12;
  const passedCount = results.filter(r => r.statusLulus === 'LULUS').length;
  const avg = results.length > 0 ? (results.reduce((acc, c) => acc + c.nilaiAkhir, 0) / results.length).toFixed(1) : '0';

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(`Jumlah Peserta: ${results.length} Siswa | Tuntas/Lulus: ${passedCount} Siswa (${results.length > 0 ? Math.round((passedCount / results.length) * 100) : 0}%) | Rata-rata Nilai: ${avg}`, 15, finalY);

  const safeClassSlug = resolvedClassLabel
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  doc.save(`Rekap_Nilai_${exam.kodeUjian}_${safeClassSlug || 'Seluruh_Kelas'}.pdf`);
}

export function generateKisiKisiPDF(
  kisiKisi: KisiKisi,
  madrasah: MadrasahProfile
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Kop Surat Madrasah
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('KEMENTERIAN AGAMA REPUBLIK INDONESIA', pageWidth / 2, 13, { align: 'center' });
  doc.setFontSize(12.5);
  doc.text(madrasah.namaMadrasah.toUpperCase(), pageWidth / 2, 18.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`${madrasah.alamat}, Kec. ${madrasah.kecamatan}, Kab. ${madrasah.kabupaten} | NSM: ${madrasah.nsm} | NPSN: ${madrasah.npsn}`, pageWidth / 2, 23, { align: 'center' });

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(14, 26, pageWidth - 14, 26);
  doc.setLineWidth(0.2);
  doc.line(14, 27, pageWidth - 14, 27);

  // Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`KISI-KISI PENULISAN SOAL ${kisiKisi.jenisAsesmen.toUpperCase()}`, pageWidth / 2, 33.5, { align: 'center' });

  // Identity Grid
  doc.setFontSize(8.5);
  const leftMeta = [
    ['Mata Pelajaran', `: ${kisiKisi.subjectName}`],
    ['Kelas / Jenjang', `: Kelas ${kisiKisi.tingkat} / ${kisiKisi.jenjang}`],
    ['Kurikulum', `: ${kisiKisi.kurikulum}`]
  ];
  const rightMeta = [
    ['Tahun Pelajaran / Smt', `: ${kisiKisi.tahunPelajaran} / ${kisiKisi.semester}`],
    ['Jumlah Soal / Waktu', `: ${kisiKisi.items.length} Butir Soal (${kisiKisi.alokasiWaktuMenit} Menit)`],
    ['Guru Penyusun', `: ${kisiKisi.penyusun}`]
  ];

  let metaY = 40;
  leftMeta.forEach(([label, val], i) => {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 14, metaY);
    doc.setFont('helvetica', 'normal');
    doc.text(val, 46, metaY);

    const [rLabel, rVal] = rightMeta[i];
    doc.setFont('helvetica', 'bold');
    doc.text(rLabel, pageWidth / 2 + 10, metaY);
    doc.setFont('helvetica', 'normal');
    doc.text(rVal, pageWidth / 2 + 48, metaY);
    metaY += 5;
  });

  // Table Data
  const tableBody = kisiKisi.items.map((item, idx) => [
    (idx + 1).toString(),
    item.kompetensiDasar,
    item.materiPokok,
    item.indikatorSoal,
    item.levelKognitif,
    item.bentukSoal,
    item.tingkatKesulitan,
    item.nomorSoal.toString(),
    item.bobot.toString()
  ]);

  autoTable(doc, {
    startY: 57,
    head: [[
      'No',
      'Kompetensi Dasar / CP',
      'Materi Pokok',
      'Indikator Soal',
      'Level Kognitif',
      'Bentuk Soal',
      'Kesulitan',
      'No. Soal',
      'Bobot'
    ]],
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      fontSize: 8
    },
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      valign: 'top',
      textColor: [30, 41, 59]
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'left', cellWidth: 48 },
      2: { halign: 'left', cellWidth: 32 },
      3: { halign: 'left', cellWidth: 85 },
      4: { halign: 'center', cellWidth: 22 },
      5: { halign: 'center', cellWidth: 26 },
      6: { halign: 'center', cellWidth: 18 },
      7: { halign: 'center', cellWidth: 14 },
      8: { halign: 'center', cellWidth: 14 }
    }
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 10;
  const pageHeight = doc.internal.pageSize.getHeight();
  const signY = finalY > pageHeight - 36 ? (() => { doc.addPage(); return 20; })() : finalY;

  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');

  doc.text('Mengetahui,', 24, signY);
  doc.text(`Kepala ${madrasah.namaMadrasah}`, 24, signY + 4.5);

  doc.text(`${madrasah.kabupaten}, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, pageWidth - 78, signY);
  doc.text('Guru Penyusun Soal,', pageWidth - 78, signY + 4.5);

  doc.setFont('helvetica', 'bold');
  doc.text(madrasah.kepalaMadrasah, 24, signY + 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`NIP. ${madrasah.nipKepalaMadrasah}`, 24, signY + 26);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(kisiKisi.penyusun, pageWidth - 78, signY + 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Kode Kisi-Kisi: ${kisiKisi.kodeKisi}`, pageWidth - 78, signY + 26);

  const safeName = kisiKisi.subjectName.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`Kisi_Kisi_${safeName}_Kelas_${kisiKisi.tingkat}.pdf`);
}

export function generateDenahUjianPDF(
  room: ExamRoom,
  layout: ExamRoomLayout,
  seats: RoomSeatAssignment[],
  students: Student[],
  sesiNumber: number,
  sesiLabel: string,
  madrasah: MadrasahProfile
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const studentMap = new Map<string, Student>(students.map(s => [s.id, s]));

  // Header Kop Madrasah
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('KEMENTERIAN AGAMA REPUBLIK INDONESIA', pageWidth / 2, 11, { align: 'center' });
  doc.setFontSize(12.5);
  doc.text(madrasah.namaMadrasah.toUpperCase(), pageWidth / 2, 16.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${madrasah.alamat}, Kec. ${madrasah.kecamatan}, Kab. ${madrasah.kabupaten} | NSM: ${madrasah.nsm}`,
    pageWidth / 2,
    21,
    { align: 'center' }
  );

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(12, 23.5, pageWidth - 12, 23.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(6, 95, 70);
  doc.text(`DENAH TEMPAT DUDUK UJIAN CBT — ${room.namaRuang.toUpperCase()} (${room.nomorRuang})`, pageWidth / 2, 29.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const filledCount = seats.filter(s => s.studentId && !s.blocked).length;
  doc.text(
    `${sesiLabel} | Pengawas Ruang: ${room.pengawasUtama} | Terisi: ${filledCount} / ${seats.filter(s => !s.blocked).length} Kursi Aktif`,
    pageWidth / 2,
    34.5,
    { align: 'center' }
  );

  const marginX = 12;
  const usableW = pageWidth - marginX * 2;
  const cols = Math.max(1, layout.cols);
  const rows = Math.max(1, layout.rows);
  const aisles = new Set(layout.aisleAfterCols || []);
  const aisleGap = 5;
  const colGap = 2.5;
  const totalAisleWidth = Array.from(aisles).filter(c => c >= 1 && c < cols).length * aisleGap;
  const cellW = Math.min(48, (usableW - (cols - 1) * colGap - totalAisleWidth) / cols);
  const totalGridW = cols * cellW + (cols - 1) * colGap + totalAisleWidth;
  const gridStartX = (pageWidth - totalGridW) / 2;

  const drawProctorDesk = (yPos: number) => {
    const deskW = 68;
    const deskH = 9;
    let deskX = (pageWidth - deskW) / 2;
    if (layout.proctorPosition === 'front_left') deskX = gridStartX;
    if (layout.proctorPosition === 'front_right') deskX = gridStartX + totalGridW - deskW;

    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(0.5);
    doc.roundedRect(deskX, yPos, deskW, deskH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(6, 95, 70);
    doc.text('MEJA PENGAWAS / PROKTOR', deskX + deskW / 2, yPos + 5.7, { align: 'center' });
  };

  let gridStartY = 39;
  if (layout.proctorPosition !== 'back_center') {
    drawProctorDesk(gridStartY);
    gridStartY += 13;
  }

  const footerReserve = layout.proctorPosition === 'back_center' ? 44 : 32;
  const availH = pageHeight - gridStartY - footerReserve;
  const rowGap = 3;
  const cellH = Math.min(22, Math.max(12, (availH - (rows - 1) * rowGap) / rows));
  const prefix = (layout.seatPrefix || 'PC').trim() || 'PC';

  for (let r = 0; r < rows; r++) {
    let currX = gridStartX;
    const currY = gridStartY + r * (cellH + rowGap);
    for (let c = 0; c < cols; c++) {
      const seat = seats.find(s => s.row === r && s.col === c);
      const seatNum = seat?.seatNumber ?? r * cols + c + 1;
      const seatCode = seat?.label || `${prefix}-${seatNum.toString().padStart(2, '0')}`;
      const student = seat?.studentId ? studentMap.get(seat.studentId) : undefined;

      if (seat?.blocked) {
        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.35);
        doc.roundedRect(currX, currY, cellW, cellH, 1.2, 1.2, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(148, 163, 184);
        doc.text(seatCode, currX + 2, currY + 4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.text('NONAKTIF', currX + cellW / 2, currY + cellH / 2 + 1.5, { align: 'center' });
      } else if (student) {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(16, 185, 129);
        doc.setLineWidth(0.45);
        doc.roundedRect(currX, currY, cellW, cellH, 1.2, 1.2, 'FD');

        // Top mini bar
        doc.setFillColor(6, 95, 70);
        doc.rect(currX + 0.2, currY + 0.2, cellW - 0.4, 4.2, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6);
        doc.setTextColor(255, 255, 255);
        doc.text(seatCode, currX + 1.8, currY + 3.1);
        doc.text(student.namaKelas.slice(0, 12), currX + cellW - 1.8, currY + 3.1, { align: 'right' });

        // Student Name & No Peserta
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(cellW < 34 ? 6 : 6.8);
        const maxChars = Math.max(12, Math.floor(cellW / 1.9));
        const displayName =
          student.nama.length > maxChars ? student.nama.slice(0, maxChars - 2) + '..' : student.nama;
        doc.text(displayName, currX + cellW / 2, currY + 8.5, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.8);
        doc.setTextColor(71, 85, 105);
        doc.text(`${student.nomorPeserta || student.nisn}`, currX + cellW / 2, currY + 12.2, {
          align: 'center'
        });
      } else {
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.3);
        doc.roundedRect(currX, currY, cellW, cellH, 1.2, 1.2, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(seatCode, currX + 2, currY + 4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.text('(Kosong)', currX + cellW / 2, currY + cellH / 2 + 1.5, { align: 'center' });
      }

      currX += cellW + colGap + (aisles.has(c + 1) ? aisleGap : 0);
    }
  }

  let footerY = gridStartY + rows * (cellH + rowGap) + 4;
  if (layout.proctorPosition === 'back_center') {
    drawProctorDesk(footerY);
    footerY += 13;
  }

  const signY = Math.min(pageHeight - 24, Math.max(footerY + 2, pageHeight - 28));
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(`Mengetahui, Kepala ${madrasah.namaMadrasah}`, 16, signY);
  doc.setFont('helvetica', 'bold');
  doc.text(madrasah.kepalaMadrasah, 16, signY + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(`NIP. ${madrasah.nipKepalaMadrasah}`, 16, signY + 18);

  doc.setFontSize(8);
  doc.text(
    `${madrasah.kabupaten}, ${new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })}`,
    pageWidth - 76,
    signY
  );
  doc.text('Pengawas Ruang / Proktor,', pageWidth - 76, signY + 4);
  doc.setFont('helvetica', 'bold');
  doc.text(room.pengawasUtama || 'Pengawas Ruang', pageWidth - 76, signY + 15);

  const safeRoom = (room.nomorRuang || 'RUANG').replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Denah_Ujian_${safeRoom}_Sesi_${sesiNumber}.pdf`);
}

export function generateRekapAllSubjectsPDF(params: {
  recap: StudentAllSubjectsRecap;
  madrasah: MadrasahProfile;
  classLabel: string;
  examTypeLabel: string;
}) {
  const { recap, madrasah, classLabel, examTypeLabel } = params;
  const { subjectColumns, filteredRows, summary } = recap;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('REKAPITULASI NILAI PER SISWA (SEMUA MATA PELAJARAN)', pageWidth / 2, 13, { align: 'center' });
  doc.setFontSize(10.5);
  doc.text(madrasah.namaMadrasah.toUpperCase(), pageWidth / 2, 18.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Kelas: ${classLabel}  |  Jenis Ujian: ${examTypeLabel}  |  Total Siswa: ${filteredRows.length}  |  Rata-Rata Kolektif: ${summary.collectiveAverage}`,
    pageWidth / 2,
    23.5,
    { align: 'center' }
  );

  const shortSubjectLabels = subjectColumns.map((col) => {
    if (col.kode && subjectColumns.length > 6) return col.kode;
    return col.name.length > 14 ? `${col.name.slice(0, 12)}..` : col.name;
  });

  const head = [
    ['Rank', 'NISN', 'Nama Siswa', 'Kelas', ...shortSubjectLabels, 'Jml', 'Rata2', 'Keterangan']
  ];

  const body = filteredRows.map((row) => [
    row.rank ? String(row.rank) : '-',
    row.nisn || '-',
    row.studentName,
    row.namaKelas,
    ...subjectColumns.map((col) => {
      const score = row.cellsBySubject[col.key]?.score;
      return score !== null && score !== undefined ? String(score) : '-';
    }),
    row.subjectsTaken > 0 ? String(row.totalScore) : '-',
    row.subjectsTaken > 0 ? String(row.averageScore) : '-',
    row.subjectsTaken === 0
      ? 'Belum Ujian'
      : row.allPassed
      ? 'Tuntas'
      : `Rem. ${row.remedialCount}`
  ]);

  const subjectColStart = 4;
  const subjectColEnd = subjectColStart + subjectColumns.length - 1;

  autoTable(doc, {
    startY: 27,
    head,
    body,
    theme: 'grid',
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: subjectColumns.length > 8 ? 6.5 : 7.3
    },
    styles: {
      fontSize: subjectColumns.length > 8 ? 6.8 : 7.5,
      cellPadding: 1.6,
      valign: 'middle'
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', cellWidth: 21 },
      2: { halign: 'left', cellWidth: 38 },
      3: { halign: 'center', cellWidth: 15 },
      [subjectColEnd + 1]: { halign: 'center', cellWidth: 13, fontStyle: 'bold' },
      [subjectColEnd + 2]: { halign: 'center', cellWidth: 13, fontStyle: 'bold' },
      [subjectColEnd + 3]: { halign: 'center', cellWidth: 20, fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        if (data.column.index >= subjectColStart && data.column.index <= subjectColEnd) {
          data.cell.styles.halign = 'center';
          const row = filteredRows[data.row.index];
          const col = subjectColumns[data.column.index - subjectColStart];
          const cell = row && col ? row.cellsBySubject[col.key] : undefined;
          if (cell && cell.score !== null && !cell.passed) {
            data.cell.styles.textColor = [190, 18, 60];
            data.cell.styles.fillColor = [255, 241, 242];
            data.cell.styles.fontStyle = 'bold';
          }
        } else if (data.column.index === subjectColEnd + 3) {
          const val = String(data.cell.raw || '');
          if (val === 'Tuntas') {
            data.cell.styles.textColor = [5, 122, 85];
          } else if (val.startsWith('Rem.')) {
            data.cell.styles.textColor = [190, 18, 60];
          }
        }
      }
    }
  });

  const finalY = Math.min(doc.internal.pageSize.getHeight() - 26, ((doc as any).lastAutoTable?.finalY || 40) + 8);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(
    `Siswa Dinilai: ${summary.studentsWithScores}/${summary.totalStudents} | Tuntas Semua Mapel: ${summary.allPassedCount} (${summary.allPassedRate}%) | Rata-Rata Tertinggi: ${summary.highestAverage} (${summary.highestStudentName})`,
    14,
    finalY
  );

  doc.text(
    `${madrasah.kabupaten}, ${new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })}`,
    pageWidth - 75,
    finalY + 6
  );
  doc.text('Kepala Madrasah,', pageWidth - 75, finalY + 10.5);
  doc.setFont('helvetica', 'bold');
  doc.text(madrasah.kepalaMadrasah || '-', pageWidth - 75, finalY + 21);

  const safeClass = classLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Semua_Kelas';
  const safeType = examTypeLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Semua_Ujian';
  doc.save(`Rekap_Semua_Mapel_${safeClass}_${safeType}.pdf`);
}

export function generateStudentTranscriptPDF(params: {
  studentRow: StudentAllSubjectsRow;
  subjectColumns: { key: string; name: string; kode?: string }[];
  madrasah: MadrasahProfile;
  examTypeLabel: string;
}) {
  const { studentRow, subjectColumns, madrasah, examTypeLabel } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('LAPORAN REKAPITULASI NILAI SISWA', pageWidth / 2, 15, { align: 'center' });
  doc.setFontSize(10.5);
  doc.text(madrasah.namaMadrasah.toUpperCase(), pageWidth / 2, 20.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`${madrasah.alamat}, ${madrasah.kabupaten} | NSM: ${madrasah.nsm}`, pageWidth / 2, 25, { align: 'center' });

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(15, 28, pageWidth - 15, 28);

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`Nama Peserta   : ${studentRow.studentName}`, 15, 35);
  doc.text(`NIS / NISN     : ${studentRow.nis} / ${studentRow.nisn}`, 15, 40.5);
  doc.text(`Kelas          : ${studentRow.namaKelas}`, 120, 35);
  doc.text(`Cakupan Ujian  : ${examTypeLabel}`, 120, 40.5);

  const tableRows = subjectColumns.map((col, idx) => {
    const cell = studentRow.cellsBySubject[col.key];
    const hasScore = cell && cell.score !== null;
    const examNames = cell?.results.map((r) => r.examName).join(', ') || '-';
    return [
      String(idx + 1),
      col.name,
      examNames,
      hasScore ? String(cell.kkm) : '-',
      hasScore ? String(cell.score) : '-',
      !hasScore ? 'Belum Ujian' : cell.passed ? 'TUNTAS' : 'REMEDIAL'
    ];
  });

  autoTable(doc, {
    startY: 46,
    head: [['No', 'Mata Pelajaran', 'Ujian Diikuti', 'KKM', 'Nilai', 'Status']],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8.2
    },
    styles: {
      fontSize: 8.2,
      cellPadding: 2.2,
      valign: 'middle'
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'left', cellWidth: 48 },
      2: { halign: 'left' },
      3: { halign: 'center', cellWidth: 15 },
      4: { halign: 'center', cellWidth: 18, fontStyle: 'bold' },
      5: { halign: 'center', cellWidth: 26, fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const val = String(data.cell.raw || '');
        if (val === 'TUNTAS') data.cell.styles.textColor = [5, 122, 85];
        else if (val === 'REMEDIAL') data.cell.styles.textColor = [190, 18, 60];
      }
    }
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 80) + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    `Total Nilai: ${studentRow.totalScore}  |  Rata-Rata Nilai: ${studentRow.averageScore}  |  Mapel Dinilai: ${studentRow.subjectsTaken}/${studentRow.totalSubjects}  |  Peringkat: ${studentRow.rank ?? '-'}`,
    15,
    finalY
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `${madrasah.kabupaten}, ${new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })}`,
    pageWidth - 70,
    finalY + 12
  );
  doc.text('Kepala Madrasah,', pageWidth - 70, finalY + 17);
  doc.setFont('helvetica', 'bold');
  doc.text(madrasah.kepalaMadrasah || '-', pageWidth - 70, finalY + 33);
  doc.setFont('helvetica', 'normal');
  doc.text(`NIP. ${madrasah.nipKepalaMadrasah || '-'}`, pageWidth - 70, finalY + 37.5);

  const safeName = studentRow.studentName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Transkrip_Nilai_${safeName}.pdf`);
}

export interface RaportSignatories {
  proktorNama?: string;
  proktorNip?: string;
  teknisiNama?: string;
  teknisiNip?: string;
  pengawasNama?: string;
  pengawasNip?: string;
  kepalaNama?: string;
  kepalaNip?: string;
  kepalaJabatanLabel?: string;
  tempatTanggalCetak?: string;
}

function getRaportPredikat(score: number, kkm: number): string {
  if (score < kkm) return 'D';
  const span = Math.max(1, 100 - kkm);
  const step = span / 3;
  if (score >= 100 - step) return 'A';
  if (score >= kkm + step) return 'B';
  return 'C';
}

export function generateStudentRaportPDF(params: {
  studentRows: StudentAllSubjectsRow[];
  subjectColumns: { key: string; name: string; kode?: string }[];
  madrasah: MadrasahProfile;
  examTypeLabel: string;
  tahunPelajaran?: string;
  semester?: string;
  studentsMeta?: Student[];
  rooms?: ExamRoom[];
  signatories?: RaportSignatories;
  fileNameOverride?: string;
}) {
  const {
    studentRows,
    subjectColumns,
    madrasah,
    examTypeLabel,
    tahunPelajaran = '-',
    semester = '-',
    studentsMeta = [],
    rooms = [],
    signatories = {},
    fileNameOverride
  } = params;

  if (!studentRows.length) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const studentMetaById = new Map<string, Student>(studentsMeta.map((s) => [s.id, s]));
  const roomByNomor = new Map<string, ExamRoom>(
    rooms.map((r) => [(r.nomorRuang || '').trim().toLowerCase(), r])
  );

  const defaultDateText = `${madrasah.kabupaten || 'Kota'}, ${new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })}`;
  const tempatTanggal = (signatories.tempatTanggalCetak || '').trim() || defaultDateText;

  const proktorNama = (signatories.proktorNama ?? madrasah.proktorNama ?? '').trim();
  const proktorNip = (signatories.proktorNip ?? madrasah.proktorNip ?? '').trim();
  const teknisiNama = (signatories.teknisiNama ?? madrasah.teknisiNama ?? '').trim();
  const teknisiNip = (signatories.teknisiNip ?? madrasah.teknisiNip ?? '').trim();
  const kepalaNama = (signatories.kepalaNama ?? madrasah.kepalaMadrasah ?? '').trim();
  const kepalaNip = (signatories.kepalaNip ?? madrasah.nipKepalaMadrasah ?? '').trim();
  const kepalaJabatan = (signatories.kepalaJabatanLabel || '').trim() || 'Kepala Sekolah / Madrasah';
  const totalCohort = studentRows.length;

  studentRows.forEach((studentRow, studentIndex) => {
    if (studentIndex > 0) {
      doc.addPage();
    }

    const stMeta = studentMetaById.get(studentRow.studentId);
    const roomKey = (stMeta?.ruangId || '').trim().toLowerCase();
    const matchedRoom = roomKey ? roomByNomor.get(roomKey) : undefined;
    const resolvedPengawas =
      (signatories.pengawasNama ?? madrasah.pengawasNama ?? '').trim() ||
      (matchedRoom?.pengawasUtama && matchedRoom.pengawasUtama !== '-' ? matchedRoom.pengawasUtama.trim() : '');
    const pengawasNip = (signatories.pengawasNip ?? madrasah.pengawasNip ?? '').trim();

    // Kop Surat Resmi
    if (madrasah.logo && madrasah.logo.startsWith('data:image/')) {
      try {
        doc.addImage(madrasah.logo, 'PNG', 15, 9, 15, 15);
      } catch {
        // Ignore invalid logo payload
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text('PEMERINTAH / KEMENTERIAN AGAMA REPUBLIK INDONESIA', pageWidth / 2, 12.5, { align: 'center' });

    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    doc.text(madrasah.namaMadrasah.toUpperCase(), pageWidth / 2, 18, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${madrasah.alamat}, Kec. ${madrasah.kecamatan}, ${madrasah.kabupaten} | NSM: ${madrasah.nsm} | NPSN: ${madrasah.npsn}`,
      pageWidth / 2,
      22.5,
      { align: 'center' }
    );

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.7);
    doc.line(15, 25.5, pageWidth - 15, 25.5);
    doc.setLineWidth(0.2);
    doc.line(15, 26.5, pageWidth - 15, 26.5);

    // Judul Raport
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(6, 95, 70);
    doc.text('LAPORAN HASIL BELAJAR / RAPORT NILAI UJIAN CBT', pageWidth / 2, 32.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Jenis Evaluasi: ${examTypeLabel}  •  Tahun Pelajaran: ${tahunPelajaran}  •  Semester: ${semester}`,
      pageWidth / 2,
      37,
      { align: 'center' }
    );

    // Kotak Identitas Peserta Didik
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(15, 40, pageWidth - 30, 19.5, 1.5, 1.5, 'FD');

    doc.setFontSize(8.4);
    doc.setTextColor(15, 23, 42);
    const leftPairs = [
      ['Nama Peserta Didik', `: ${studentRow.studentName}`],
      ['NIS / NISN', `: ${studentRow.nis} / ${studentRow.nisn}`],
      ['Nomor Peserta', `: ${studentRow.nomorPeserta || stMeta?.nomorPeserta || '-'}`]
    ];
    const rankText = studentRow.rank
      ? `#${studentRow.rank}${totalCohort > 1 ? ` dari ${totalCohort} Siswa` : ''}`
      : '-';
    const ruangSesiText = stMeta
      ? `${stMeta.ruangId || '-'} / Sesi ${stMeta.sesi || 1}`
      : '-';
    const rightPairs = [
      ['Kelas / Rombel', `: ${studentRow.namaKelas}`],
      ['Ruang / Sesi Ujian', `: ${ruangSesiText}`],
      ['Peringkat Nilai', `: ${rankText}`]
    ];

    let idY = 45.2;
    leftPairs.forEach(([lbl, val], i) => {
      doc.setFont('helvetica', 'bold');
      doc.text(lbl, 18.5, idY);
      doc.setFont('helvetica', 'normal');
      doc.text(val, 51, idY);

      const [rLbl, rVal] = rightPairs[i];
      doc.setFont('helvetica', 'bold');
      doc.text(rLbl, 114, idY);
      doc.setFont('helvetica', 'normal');
      doc.text(rVal, 146, idY);
      idY += 5.1;
    });

    // Tabel Nilai Mata Pelajaran
    const tableBody = subjectColumns.map((col, idx) => {
      const cell = studentRow.cellsBySubject[col.key];
      const hasScore = cell && cell.score !== null;
      const predikat = hasScore && cell.score !== null ? getRaportPredikat(cell.score, cell.kkm) : '-';
      const mapelLabel = col.kode ? `${col.name} (${col.kode})` : col.name;
      return [
        String(idx + 1),
        mapelLabel,
        hasScore ? String(cell.kkm) : '-',
        hasScore ? String(cell.score) : '-',
        predikat,
        !hasScore ? 'Belum Ujian' : cell.passed ? 'TUNTAS' : 'REMEDIAL'
      ];
    });

    autoTable(doc, {
      startY: 63,
      margin: { left: 15, right: 15 },
      head: [['No', 'Mata Pelajaran', 'KKM', 'Nilai', 'Predikat', 'Keterangan']],
      body: tableBody,
      theme: 'grid',
      headStyles: {
        fillColor: [6, 95, 70],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
        fontSize: 8.2
      },
      styles: {
        fontSize: 8.1,
        cellPadding: 2,
        valign: 'middle',
        textColor: [30, 41, 59]
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
        1: { halign: 'left' },
        2: { halign: 'center', cellWidth: 16 },
        3: { halign: 'center', cellWidth: 18, fontStyle: 'bold' },
        4: { halign: 'center', cellWidth: 18, fontStyle: 'bold' },
        5: { halign: 'center', cellWidth: 28, fontStyle: 'bold' }
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 5) {
          const val = String(data.cell.raw || '');
          if (val === 'TUNTAS') data.cell.styles.textColor = [5, 122, 85];
          else if (val === 'REMEDIAL') {
            data.cell.styles.textColor = [190, 18, 60];
            data.cell.styles.fillColor = [255, 241, 242];
          }
        }
        if (data.section === 'body' && data.column.index === 3) {
          const rowIdx = data.row.index;
          const col = subjectColumns[rowIdx];
          const cell = col ? studentRow.cellsBySubject[col.key] : undefined;
          if (cell && cell.score !== null && !cell.passed) {
            data.cell.styles.textColor = [190, 18, 60];
          }
        }
      }
    });

    const tableEndY = ((doc as any).lastAutoTable?.finalY || 90) + 4.5;

    // Ringkasan Total, Rata-Rata, Status
    const statusText =
      studentRow.subjectsTaken === 0
        ? 'Belum Ada Nilai Ujian'
        : studentRow.allPassed
        ? 'TUNTAS SEMUA MAPEL'
        : `REMEDIAL (${studentRow.remedialCount} MAPEL)`;

    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.35);
    doc.roundedRect(15, tableEndY, pageWidth - 30, 10, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(6, 95, 70);
    doc.text(
      `Jumlah Nilai: ${studentRow.subjectsTaken > 0 ? studentRow.totalScore : '-'}   |   Rata-Rata: ${
        studentRow.subjectsTaken > 0 ? studentRow.averageScore : '-'
      }   |   Mapel Dinilai: ${studentRow.subjectsTaken}/${studentRow.totalSubjects}   |   Status: ${statusText}`,
      pageWidth / 2,
      tableEndY + 6.2,
      { align: 'center' }
    );

    // Pastikan ruang tanda tangan cukup (butuh ~66mm)
    let signBaseY = tableEndY + 17;
    if (signBaseY + 62 > pageHeight - 10) {
      doc.addPage();
      signBaseY = 22;
    }

    // Tempat & Tanggal Cetak di kanan atas blok tanda tangan
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(tempatTanggal, 165, signBaseY, { align: 'center' });

    const roleY = signBaseY + 5;
    const nameY = roleY + 17;
    const nipY = nameY + 4.2;

    // Baris 1: 3 Kolom (Proktor, Teknisi, Pengawas)
    const colProktorX = 43;
    const colTeknisiX = 105;
    const colPengawasX = 165;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('Proktor,', colProktorX, roleY, { align: 'center' });
    doc.text('Teknisi,', colTeknisiX, roleY, { align: 'center' });
    doc.text('Pengawas Ujian,', colPengawasX, roleY, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(proktorNama || '________________________', colProktorX, nameY, { align: 'center' });
    doc.text(teknisiNama || '________________________', colTeknisiX, nameY, { align: 'center' });
    doc.text(resolvedPengawas || '________________________', colPengawasX, nameY, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    if (proktorNip) doc.text(`NIP. ${proktorNip}`, colProktorX, nipY, { align: 'center' });
    if (teknisiNip) doc.text(`NIP. ${teknisiNip}`, colTeknisiX, nipY, { align: 'center' });
    if (pengawasNip) doc.text(`NIP. ${pengawasNip}`, colPengawasX, nipY, { align: 'center' });

    // Baris 2: Diketahui Kepala Sekolah / Madrasah (Center)
    const kepalaTitleY = nipY + 8;
    const kepalaRoleY = kepalaTitleY + 4.2;
    const kepalaNameY = kepalaRoleY + 16;
    const kepalaNipY = kepalaNameY + 4.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('Mengetahui,', pageWidth / 2, kepalaTitleY, { align: 'center' });
    doc.text(kepalaJabatan, pageWidth / 2, kepalaRoleY, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.text(kepalaNama || '________________________', pageWidth / 2, kepalaNameY, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.text(`NIP. ${kepalaNip || '-'}`, pageWidth / 2, kepalaNipY, { align: 'center' });
  });

  if (fileNameOverride) {
    doc.save(fileNameOverride);
    return;
  }

  if (studentRows.length === 1) {
    const safeName = studentRows[0].studentName.replace(/[^a-zA-Z0-9_-]+/g, '_');
    doc.save(`Raport_Nilai_${safeName}.pdf`);
  } else {
    const classNames = Array.from(new Set(studentRows.map((r) => r.namaKelas).filter(Boolean)));
    const slug =
      classNames.length === 1
        ? classNames[0].replace(/[^a-zA-Z0-9_-]+/g, '_')
        : 'Semua_Kelas';
    doc.save(`Raport_Nilai_Siswa_${slug}.pdf`);
  }
}
