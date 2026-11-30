import React, { useState, useEffect, useMemo } from 'react';
import { useCBT } from '../context/CBTContext';
import {
  ExamRoom,
  ExamRoomLayout,
  RoomSeatAssignment,
  Student
} from '../types';
import { generateDenahUjianPDF } from '../utils/pdfGenerator';
import {
  LayoutGrid,
  Save,
  Printer,
  Shuffle,
  ListOrdered,
  Trash2,
  Search,
  UserPlus,
  Ban,
  CheckCircle2,
  ArrowLeftRight,
  Monitor,
  Users,
  X
} from 'lucide-react';

function buildDefaultLayout(room?: ExamRoom): ExamRoomLayout {
  if (room?.layout) {
    return {
      rows: Math.max(1, Math.min(12, room.layout.rows || 5)),
      cols: Math.max(1, Math.min(10, room.layout.cols || 6)),
      proctorPosition: room.layout.proctorPosition || 'front_center',
      aisleAfterCols: Array.isArray(room.layout.aisleAfterCols) ? room.layout.aisleAfterCols : [3],
      seatPrefix: room.layout.seatPrefix || 'PC',
      assignmentsBySession: room.layout.assignmentsBySession || {}
    };
  }
  const cap = Math.max(6, Number(room?.kapasitas) || 30);
  const cols = cap >= 36 ? 6 : cap >= 20 ? 5 : 4;
  const rows = Math.max(1, Math.min(12, Math.ceil(cap / cols)));
  return {
    rows,
    cols,
    proctorPosition: 'front_center',
    aisleAfterCols: cols >= 4 ? [Math.floor(cols / 2)] : [],
    seatPrefix: 'PC',
    assignmentsBySession: {}
  };
}

function normalizeSeatMatrix(
  rows: number,
  cols: number,
  existing: RoomSeatAssignment[] | undefined
): RoomSeatAssignment[] {
  const existingMap = new Map<string, RoomSeatAssignment>();
  (existing || []).forEach(s => {
    existingMap.set(`${s.row}:${s.col}`, s);
  });

  const seats: RoomSeatAssignment[] = [];
  let seatNum = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const prev = existingMap.get(`${r}:${c}`);
      seats.push({
        seatNumber: seatNum,
        row: r,
        col: c,
        studentId: prev?.studentId,
        blocked: Boolean(prev?.blocked),
        label: prev?.label
      });
      seatNum++;
    }
  }
  return seats;
}

export const ExamSeatingPlanManager: React.FC = () => {
  const {
    rooms,
    updateRoom,
    students,
    sessionConfigs,
    madrasah,
    showToast
  } = useCBT();

  const [selectedRoomId, setSelectedRoomId] = useState<string>(rooms[0]?.id || '');
  const [selectedSesi, setSelectedSesi] = useState<number>(sessionConfigs[0]?.nomorSesi || 1);
  const [layoutDraft, setLayoutDraft] = useState<ExamRoomLayout>(() => buildDefaultLayout(rooms[0]));
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);

  // Interactive selection states
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [selectedSeatCoord, setSelectedSeatCoord] = useState<{ row: number; col: number } | null>(null);
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [includeAllRooms, setIncludeAllRooms] = useState<boolean>(false);

  const activeRoom = useMemo(
    () => rooms.find(r => r.id === selectedRoomId) || rooms[0],
    [rooms, selectedRoomId]
  );

  // Sync draft when switching room
  useEffect(() => {
    if (!activeRoom) return;
    setSelectedRoomId(activeRoom.id);
    setLayoutDraft(buildDefaultLayout(activeRoom));
    setHasUnsavedChanges(false);
    setSelectedStudentId(null);
    setSelectedSeatCoord(null);
  }, [activeRoom?.id]);

  const currentSeats = useMemo(
    () =>
      normalizeSeatMatrix(
        layoutDraft.rows,
        layoutDraft.cols,
        layoutDraft.assignmentsBySession?.[selectedSesi]
      ),
    [layoutDraft.rows, layoutDraft.cols, layoutDraft.assignmentsBySession, selectedSesi]
  );

  const studentMap = useMemo(() => {
    return new Map<string, Student>(students.map(s => [s.id, s]));
  }, [students]);

  const assignedStudentIds = useMemo(() => {
    const ids = new Set<string>();
    currentSeats.forEach(seat => {
      if (seat.studentId && !seat.blocked) {
        ids.add(seat.studentId);
      }
    });
    return ids;
  }, [currentSeats]);

  // Eligible students for this room & session
  const eligibleStudents = useMemo(() => {
    return students.filter(s => {
      const sesiMatch = (s.sesi || 1) === selectedSesi;
      if (!sesiMatch) return false;
      if (includeAllRooms) return true;
      if (!activeRoom) return true;
      const roomMatches =
        s.ruangId === activeRoom.id ||
        s.ruangId === activeRoom.nomorRuang ||
        s.ruangId === activeRoom.namaRuang;
      return roomMatches;
    });
  }, [students, selectedSesi, includeAllRooms, activeRoom]);

  const unassignedStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return eligibleStudents
      .filter(s => !assignedStudentIds.has(s.id))
      .filter(s => {
        if (!q) return true;
        return (
          s.nama.toLowerCase().includes(q) ||
          s.nisn.toLowerCase().includes(q) ||
          s.nomorPeserta.toLowerCase().includes(q) ||
          s.namaKelas.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.nomorPeserta || a.nama).localeCompare(b.nomorPeserta || b.nama, 'id'));
  }, [eligibleStudents, assignedStudentIds, studentSearch]);

  const updateCurrentSessionSeats = (updater: (prevSeats: RoomSeatAssignment[]) => RoomSeatAssignment[]) => {
    setLayoutDraft(prev => {
      const normalized = normalizeSeatMatrix(
        prev.rows,
        prev.cols,
        prev.assignmentsBySession?.[selectedSesi]
      );
      const nextSeats = updater(normalized);
      return {
        ...prev,
        assignmentsBySession: {
          ...(prev.assignmentsBySession || {}),
          [selectedSesi]: nextSeats
        }
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleDimensionChange = (nextRows: number, nextCols: number) => {
    const safeRows = Math.max(1, Math.min(12, nextRows));
    const safeCols = Math.max(1, Math.min(10, nextCols));
    setLayoutDraft(prev => {
      const nextAssignments: { [sesi: number]: RoomSeatAssignment[] } = {};
      const existingSessions = prev.assignmentsBySession || {};
      Object.keys(existingSessions).forEach(k => {
        const sNum = Number(k);
        nextAssignments[sNum] = normalizeSeatMatrix(safeRows, safeCols, existingSessions[sNum]);
      });
      return {
        ...prev,
        rows: safeRows,
        cols: safeCols,
        aisleAfterCols: (prev.aisleAfterCols || []).filter(c => c >= 1 && c < safeCols),
        assignmentsBySession: nextAssignments
      };
    });
    setSelectedSeatCoord(null);
    setHasUnsavedChanges(true);
  };

  const toggleAisleAfterCol = (colOneIndexed: number) => {
    setLayoutDraft(prev => {
      const current = new Set<number>(prev.aisleAfterCols || []);
      if (current.has(colOneIndexed)) {
        current.delete(colOneIndexed);
      } else {
        current.add(colOneIndexed);
      }
      return {
        ...prev,
        aisleAfterCols: Array.from(current).sort((a, b) => a - b)
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleSeatClick = (seat: RoomSeatAssignment) => {
    // Mode 1: Student chosen from sidebar -> assign to clicked non-blocked seat
    if (selectedStudentId) {
      if (seat.blocked) {
        showToast('Kursi ini sedang dinonaktifkan. Aktifkan terlebih dahulu untuk menempatkan siswa.', 'warning');
        return;
      }
      updateCurrentSessionSeats(prevSeats =>
        prevSeats.map(s => {
          if (s.studentId === selectedStudentId) {
            return { ...s, studentId: undefined };
          }
          if (s.row === seat.row && s.col === seat.col) {
            return { ...s, studentId: selectedStudentId };
          }
          return s;
        })
      );
      setSelectedStudentId(null);
      setSelectedSeatCoord(null);
      return;
    }

    // Mode 2: A source seat is already selected -> swap or move
    if (selectedSeatCoord) {
      if (selectedSeatCoord.row === seat.row && selectedSeatCoord.col === seat.col) {
        setSelectedSeatCoord(null);
        return;
      }
      if (seat.blocked) {
        showToast('Tidak dapat memindahkan siswa ke meja yang dinonaktifkan.', 'warning');
        return;
      }
      updateCurrentSessionSeats(prevSeats => {
        const source = prevSeats.find(
          s => s.row === selectedSeatCoord.row && s.col === selectedSeatCoord.col
        );
        const target = prevSeats.find(s => s.row === seat.row && s.col === seat.col);
        if (!source || !target) return prevSeats;
        const srcStudent = source.studentId;
        const tgtStudent = target.studentId;
        return prevSeats.map(s => {
          if (s.row === source.row && s.col === source.col) {
            return { ...s, studentId: tgtStudent };
          }
          if (s.row === target.row && s.col === target.col) {
            return { ...s, studentId: srcStudent };
          }
          return s;
        });
      });
      setSelectedSeatCoord(null);
      return;
    }

    // Mode 3: No active selection -> if occupied, pick as source for swap/move
    if (seat.studentId && !seat.blocked) {
      setSelectedSeatCoord({ row: seat.row, col: seat.col });
    }
  };

  const handleToggleBlockSeat = (e: React.MouseEvent, seat: RoomSeatAssignment) => {
    e.stopPropagation();
    updateCurrentSessionSeats(prevSeats =>
      prevSeats.map(s =>
        s.row === seat.row && s.col === seat.col
          ? { ...s, blocked: !s.blocked, studentId: !s.blocked ? undefined : s.studentId }
          : s
      )
    );
    if (selectedSeatCoord?.row === seat.row && selectedSeatCoord?.col === seat.col) {
      setSelectedSeatCoord(null);
    }
  };

  const handleRemoveStudentFromSeat = (e: React.MouseEvent, seat: RoomSeatAssignment) => {
    e.stopPropagation();
    updateCurrentSessionSeats(prevSeats =>
      prevSeats.map(s =>
        s.row === seat.row && s.col === seat.col ? { ...s, studentId: undefined } : s
      )
    );
    if (selectedSeatCoord?.row === seat.row && selectedSeatCoord?.col === seat.col) {
      setSelectedSeatCoord(null);
    }
  };

  const handleAutoFillOrdered = () => {
    if (unassignedStudents.length === 0) {
      showToast('Semua siswa yang memenuhi syarat pada ruang & sesi ini sudah menempati kursi.', 'info');
      return;
    }
    let idx = 0;
    updateCurrentSessionSeats(prevSeats =>
      prevSeats.map(s => {
        if (!s.blocked && !s.studentId && idx < unassignedStudents.length) {
          const st = unassignedStudents[idx++];
          return { ...s, studentId: st.id };
        }
        return s;
      })
    );
    showToast(`Berhasil menempatkan ${idx} siswa secara berurutan ke kursi kosong.`, 'success');
  };

  const handleAutoFillInterleaved = () => {
    if (eligibleStudents.length === 0) {
      showToast('Tidak ada siswa pada ruang & sesi ini untuk ditata.', 'warning');
      return;
    }
    // Group ALL eligible students by class and shuffle inside each class, then interleave round-robin
    const byClass = new Map<string, Student[]>();
    eligibleStudents.forEach(s => {
      const key = s.namaKelas || s.classId || 'Lainnya';
      const arr = byClass.get(key) || [];
      arr.push(s);
      byClass.set(key, arr);
    });
    const buckets = Array.from(byClass.values()).map(group => {
      const copy = [...group];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });

    const interleaved: Student[] = [];
    let added = true;
    while (added) {
      added = false;
      for (const bucket of buckets) {
        const next = bucket.shift();
        if (next) {
          interleaved.push(next);
          added = true;
        }
      }
    }

    let idx = 0;
    updateCurrentSessionSeats(prevSeats =>
      prevSeats.map(s => {
        if (s.blocked) return { ...s, studentId: undefined };
        if (idx < interleaved.length) {
          return { ...s, studentId: interleaved[idx++].id };
        }
        return { ...s, studentId: undefined };
      })
    );
    setSelectedSeatCoord(null);
    setSelectedStudentId(null);
    showToast(`Berhasil menata ulang ${idx} siswa dengan pola acak silang kelas (anti-contek).`, 'success');
  };

  const handleClearSeats = () => {
    updateCurrentSessionSeats(prevSeats => prevSeats.map(s => ({ ...s, studentId: undefined })));
    setSelectedSeatCoord(null);
    setSelectedStudentId(null);
    showToast(`Seluruh penempatan kursi Sesi ${selectedSesi} dikosongkan.`, 'info');
  };

  const handleSaveLayout = () => {
    if (!activeRoom) return;
    const finalizedAssignments: { [sesi: number]: RoomSeatAssignment[] } = {
      ...(layoutDraft.assignmentsBySession || {}),
      [selectedSesi]: currentSeats
    };
    const updatedRoom: ExamRoom = {
      ...activeRoom,
      layout: {
        ...layoutDraft,
        assignmentsBySession: finalizedAssignments
      }
    };
    updateRoom(updatedRoom);
    setHasUnsavedChanges(false);
    showToast(`Denah ujian ${activeRoom.namaRuang} (Sesi ${selectedSesi}) berhasil disimpan ke server!`, 'success');
  };

  const handlePrintPDF = () => {
    if (!activeRoom) return;
    const cfg = sessionConfigs.find(c => c.nomorSesi === selectedSesi);
    const sesiLabel = cfg
      ? `${cfg.namaSesi} (${cfg.jamMulai} - ${cfg.jamSelesai})`
      : `Sesi ${selectedSesi}`;
    generateDenahUjianPDF(
      activeRoom,
      layoutDraft,
      currentSeats,
      students,
      selectedSesi,
      sesiLabel,
      madrasah
    );
    showToast(`PDF Denah Ujian ${activeRoom.nomorRuang} Sesi ${selectedSesi} berhasil digenerate!`, 'success');
  };

  if (rooms.length === 0) {
    return (
      <div className="bg-[var(--cbt-bg-card)] p-8 rounded-2xl border border-[var(--cbt-border)] text-center space-y-2">
        <LayoutGrid className="w-10 h-10 text-[var(--cbt-text-muted)] mx-auto" />
        <h3 className="text-sm font-bold text-[var(--cbt-text-primary)]">Belum Ada Ruang Ujian</h3>
        <p className="text-xs text-[var(--cbt-text-muted)]">
          Silakan tambahkan Ruang / Laboratorium Ujian terlebih dahulu pada tab <strong>Ruang</strong> sebelum mengatur denah tempat duduk.
        </p>
      </div>
    );
  }

  const activeSeatCount = currentSeats.filter(s => !s.blocked).length;
  const occupiedCount = currentSeats.filter(s => s.studentId && !s.blocked).length;
  const blockedCount = currentSeats.filter(s => s.blocked).length;
  const prefix = (layoutDraft.seatPrefix || 'PC').trim() || 'PC';
  const aisles = new Set<number>(layoutDraft.aisleAfterCols || []);

  const renderProctorDeskBar = () => {
    const alignClass =
      layoutDraft.proctorPosition === 'front_left'
        ? 'justify-start'
        : layoutDraft.proctorPosition === 'front_right'
        ? 'justify-end'
        : 'justify-center';
    return (
      <div className={`flex ${alignClass}`}>
        <div className="px-6 py-2.5 rounded-xl bg-[var(--cbt-accent-soft)] border-2 border-[var(--cbt-accent-border)] text-[var(--cbt-accent-text)] text-xs font-bold flex items-center gap-2 shadow-xs">
          <Monitor className="w-4 h-4" />
          <span>MEJA PENGAWAS / PROKTOR ({activeRoom?.pengawasUtama || 'Pengawas'})</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Primary Action Bar */}
      <div className="bg-[var(--cbt-bg-card)] p-5 sm:p-6 rounded-2xl shadow-sm border border-[var(--cbt-border)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[var(--cbt-border)]">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 rounded-xl bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] shrink-0">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-[var(--cbt-text-primary)]">
                  Pengaturan Denah &amp; Tempat Duduk Ujian
                </h2>
                {hasUnsavedChanges && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]">
                    Perubahan Belum Disimpan
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--cbt-text-muted)] mt-0.5">
                Atur tata letak kursi/komputer per ruang dan sesi, acak silang antar kelas anti-contek, dan cetak denah PDF resmi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPDF}
              className="flex items-center space-x-1.5 px-3.5 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] text-xs font-bold rounded-xl transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[var(--cbt-accent-text)]" />
              <span>Cetak PDF Denah</span>
            </button>
            <button
              type="button"
              onClick={handleSaveLayout}
              className="flex items-center space-x-1.5 px-4 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Denah</span>
            </button>
          </div>
        </div>

        {/* Configuration Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          {/* Room selector */}
          <div className="lg:col-span-2">
            <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">
              Pilih Ruang Ujian
            </label>
            <select
              value={activeRoom?.id || ''}
              onChange={e => setSelectedRoomId(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-semibold focus:border-[var(--cbt-accent)] focus:outline-none"
            >
              {rooms.map(r => (
                <option key={r.id} value={r.id}>
                  {r.nomorRuang} — {r.namaRuang} (Kap. {r.kapasitas})
                </option>
              ))}
            </select>
          </div>

          {/* Session selector */}
          <div>
            <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">
              Sesi Pelaksanaan
            </label>
            <select
              value={selectedSesi}
              onChange={e => {
                setSelectedSesi(Number(e.target.value));
                setSelectedSeatCoord(null);
                setSelectedStudentId(null);
              }}
              className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-semibold focus:border-[var(--cbt-accent)] focus:outline-none"
            >
              {[1, 2, 3, 4].map(sNum => {
                const cfg = sessionConfigs.find(c => c.nomorSesi === sNum);
                return (
                  <option key={sNum} value={sNum}>
                    {cfg ? cfg.namaSesi : `Sesi ${sNum}`}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Rows & Cols */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">
                Baris
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={layoutDraft.rows}
                onChange={e => handleDimensionChange(Number(e.target.value) || 1, layoutDraft.cols)}
                className="w-full px-2.5 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-mono font-bold text-center focus:border-[var(--cbt-accent)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">
                Kolom
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={layoutDraft.cols}
                onChange={e => handleDimensionChange(layoutDraft.rows, Number(e.target.value) || 1)}
                className="w-full px-2.5 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-mono font-bold text-center focus:border-[var(--cbt-accent)] focus:outline-none"
              />
            </div>
          </div>

          {/* Proctor Position */}
          <div>
            <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">
              Meja Pengawas
            </label>
            <select
              value={layoutDraft.proctorPosition}
              onChange={e => {
                setLayoutDraft(prev => ({
                  ...prev,
                  proctorPosition: e.target.value as ExamRoomLayout['proctorPosition']
                }));
                setHasUnsavedChanges(true);
              }}
              className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-semibold focus:border-[var(--cbt-accent)] focus:outline-none"
            >
              <option value="front_center">Depan Tengah</option>
              <option value="front_left">Depan Kiri</option>
              <option value="front_right">Depan Kanan</option>
              <option value="back_center">Belakang Tengah</option>
            </select>
          </div>

          {/* Seat Prefix */}
          <div>
            <label className="block font-semibold text-[var(--cbt-text-secondary)] mb-1">
              Kode Kursi / PC
            </label>
            <select
              value={layoutDraft.seatPrefix || 'PC'}
              onChange={e => {
                setLayoutDraft(prev => ({ ...prev, seatPrefix: e.target.value }));
                setHasUnsavedChanges(true);
              }}
              className="w-full px-3 py-2 bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-primary)] border border-[var(--cbt-border-strong)] rounded-xl font-semibold focus:border-[var(--cbt-accent)] focus:outline-none"
            >
              <option value="PC">PC-01, PC-02...</option>
              <option value="MEJA">MEJA-01, MEJA-02...</option>
              <option value="KURSI">KURSI-01, KURSI-02...</option>
            </select>
          </div>
        </div>

        {/* Aisles & Auto-Fill Actions */}
        <div className="pt-3 border-t border-[var(--cbt-border)] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Aisle toggles */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-semibold text-[var(--cbt-text-muted)] mr-1">
              Lorong / Gang Setelah Kolom:
            </span>
            {layoutDraft.cols > 1 ? (
              Array.from({ length: layoutDraft.cols - 1 }, (_, i) => i + 1).map(colNum => {
                const active = aisles.has(colNum);
                return (
                  <button
                    key={colNum}
                    type="button"
                    onClick={() => toggleAisleAfterCol(colNum)}
                    className={`px-2.5 py-1 rounded-lg font-mono font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                        : 'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)] border-[var(--cbt-border)] hover:text-[var(--cbt-text-primary)]'
                    }`}
                    title={`Tambah/hapus lorong jalan setelah kolom ${colNum}`}
                  >
                    Kol {colNum}
                  </button>
                );
              })
            ) : (
              <span className="text-[var(--cbt-text-muted)] italic">Tambah kolom untuk mengatur lorong</span>
            )}
          </div>

          {/* Auto-assignment tools */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoFillOrdered}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)] text-xs font-bold hover:opacity-90 transition-all cursor-pointer"
              title="Isi kursi kosong secara berurutan sesuai nomor peserta"
            >
              <ListOrdered className="w-3.5 h-3.5" />
              <span>Isi Urut</span>
            </button>
            <button
              type="button"
              onClick={handleAutoFillInterleaved}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)] text-xs font-bold hover:opacity-90 transition-all cursor-pointer"
              title="Acak silang antar rombel kelas agar peserta satu kelas tidak duduk berdekatan"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Acak Silang Kelas (Anti-Contek)</span>
            </button>
            <button
              type="button"
              onClick={handleClearSeats}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)] text-xs font-bold hover:opacity-90 transition-all cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Kosongkan Kursi</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Interactive Grid + Unassigned Students Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Interactive Floor Plan Canvas */}
        <div className="lg:col-span-8 bg-[var(--cbt-bg-card)] p-4 sm:p-5 rounded-2xl shadow-sm border border-[var(--cbt-border)] space-y-4">
          {/* Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-3 border-b border-[var(--cbt-border)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--cbt-accent-text)]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Terisi: <strong className="font-mono">{occupiedCount}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--cbt-text-secondary)]">
                Kursi Kosong: <strong className="font-mono">{Math.max(0, activeSeatCount - occupiedCount)}</strong>
              </span>
              {blockedCount > 0 && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--cbt-text-muted)]">
                  Nonaktif: <strong className="font-mono">{blockedCount}</strong>
                </span>
              )}
            </div>

            {(selectedStudentId || selectedSeatCoord) && (
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)] text-[11px] font-bold">
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>
                  {selectedStudentId
                    ? `Klik kursi tujuan untuk menempatkan ${studentMap.get(selectedStudentId)?.nama || 'siswa'}`
                    : 'Klik kursi lain untuk menukar / memindahkan siswa'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStudentId(null);
                    setSelectedSeatCoord(null);
                  }}
                  className="ml-1 hover:opacity-75"
                  aria-label="Batalkan pilihan"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Floor Plan Area */}
          <div className="overflow-x-auto pb-2">
            <div className="min-w-[540px] space-y-4 p-4 rounded-2xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)]">
              {layoutDraft.proctorPosition !== 'back_center' && (
                <div className="space-y-2">
                  <div className="w-2/3 mx-auto h-2 rounded-full bg-[var(--cbt-border-strong)]" title="Papan Tulis / Layar Proyektor" />
                  {renderProctorDeskBar()}
                </div>
              )}

              {/* Seat Rows */}
              <div className="space-y-2.5">
                {Array.from({ length: layoutDraft.rows }, (_, r) => (
                  <div key={`row-${r}`} className="flex items-stretch gap-2">
                    {Array.from({ length: layoutDraft.cols }, (_, c) => {
                      const seat = currentSeats.find(s => s.row === r && s.col === c)!;
                      const student = seat.studentId ? studentMap.get(seat.studentId) : undefined;
                      const seatCode = seat.label || `${prefix}-${seat.seatNumber.toString().padStart(2, '0')}`;
                      const isSourceSelected =
                        selectedSeatCoord?.row === r && selectedSeatCoord?.col === c;
                      const hasAisleAfter = aisles.has(c + 1);

                      return (
                        <React.Fragment key={`seat-${r}-${c}`}>
                          <div
                            onClick={() => handleSeatClick(seat)}
                            className={`flex-1 min-w-[92px] rounded-xl border p-2 transition-all relative flex flex-col justify-between min-h-[82px] select-none ${
                              seat.blocked
                                ? 'bg-[var(--cbt-bg-elevated)]/60 border-dashed border-[var(--cbt-border-strong)] opacity-60 cursor-not-allowed'
                                : isSourceSelected
                                ? 'bg-[var(--cbt-amber-bg)] border-2 border-amber-500 shadow-md cursor-pointer scale-[1.02]'
                                : student
                                ? 'bg-[var(--cbt-bg-card)] border-[var(--cbt-accent-border)] hover:border-[var(--cbt-accent)] shadow-xs cursor-pointer'
                                : selectedStudentId || selectedSeatCoord
                                ? 'bg-[var(--cbt-accent-soft)]/40 border-dashed border-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-soft)] cursor-pointer'
                                : 'bg-[var(--cbt-bg-card)]/60 border-dashed border-[var(--cbt-border-strong)] hover:border-[var(--cbt-text-muted)] cursor-pointer'
                            }`}
                          >
                            {/* Top Seat Header */}
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                  seat.blocked
                                    ? 'bg-[var(--cbt-bg-card)] text-[var(--cbt-text-muted)]'
                                    : student
                                    ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)]'
                                    : 'bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-muted)]'
                                }`}
                              >
                                {seatCode}
                              </span>

                              <div className="flex items-center gap-0.5">
                                {student && !seat.blocked && (
                                  <button
                                    type="button"
                                    onClick={e => handleRemoveStudentFromSeat(e, seat)}
                                    className="p-0.5 rounded text-[var(--cbt-text-muted)] hover:text-[var(--cbt-rose-text)] hover:bg-[var(--cbt-rose-bg)]"
                                    title="Keluarkan siswa dari kursi ini"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={e => handleToggleBlockSeat(e, seat)}
                                  className={`p-0.5 rounded ${
                                    seat.blocked
                                      ? 'text-[var(--cbt-amber-text)] hover:bg-[var(--cbt-amber-bg)]'
                                      : 'text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
                                  }`}
                                  title={seat.blocked ? 'Aktifkan kembali meja ini' : 'Nonaktifkan / kosongkan meja (rusak/jarak)'}
                                >
                                  <Ban className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Seat Body */}
                            {seat.blocked ? (
                              <div className="text-[10px] font-semibold text-center text-[var(--cbt-text-muted)] py-1.5">
                                Meja Nonaktif
                              </div>
                            ) : student ? (
                              <div className="mt-1 space-y-0.5">
                                <div className="text-[11px] font-bold text-[var(--cbt-text-primary)] leading-tight line-clamp-2">
                                  {student.nama}
                                </div>
                                <div className="text-[9px] font-mono text-[var(--cbt-text-muted)] truncate">
                                  {student.nomorPeserta || student.nisn}
                                </div>
                                <div className="text-[9px] font-bold text-[var(--cbt-accent-text)] truncate">
                                  {student.namaKelas}
                                </div>
                              </div>
                            ) : (
                              <div className="text-[10px] text-center text-[var(--cbt-text-muted)] py-2">
                                Kosong
                              </div>
                            )}
                          </div>

                          {/* Visual Aisle Spacer */}
                          {hasAisleAfter && (
                            <div
                              className="w-4 sm:w-6 shrink-0 flex items-center justify-center border-x border-dashed border-[var(--cbt-border)]/60 rounded-lg bg-[var(--cbt-bg-canvas)]/30"
                              title="Lorong Jalan"
                            >
                              <span className="text-[8px] font-mono text-[var(--cbt-text-muted)] -rotate-90 select-none">
                                LORONG
                              </span>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                ))}
              </div>

              {layoutDraft.proctorPosition === 'back_center' && (
                <div className="pt-2">{renderProctorDeskBar()}</div>
              )}
            </div>
          </div>

          <p className="text-[11px] text-[var(--cbt-text-muted)] leading-relaxed">
            <strong>Petunjuk:</strong> Klik siswa di panel kanan lalu klik kursi kosong untuk menempatkannya, atau klik dua kursi pada denah untuk menukar posisi duduk peserta. Gunakan ikon <Ban className="w-3 h-3 inline mx-0.5 align-text-bottom" /> pada pojok kursi untuk menonaktifkan PC yang rusak/kosong.
          </p>
        </div>

        {/* Unassigned Students Sidebar */}
        <div className="lg:col-span-4 bg-[var(--cbt-bg-card)] p-4 sm:p-5 rounded-2xl shadow-sm border border-[var(--cbt-border)] space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--cbt-border)]">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--cbt-accent-text)]" />
              <h3 className="text-xs sm:text-sm font-bold text-[var(--cbt-text-primary)]">
                Siswa Belum Dapat Kursi
              </h3>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] border border-[var(--cbt-border)]">
              {unassignedStudents.length} Siswa
            </span>
          </div>

          {/* Search & Scope Toggle */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentSearch}
                onChange={e => setStudentSearch(e.target.value)}
                placeholder="Cari nama, NISN, atau kelas..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:outline-none focus:border-[var(--cbt-accent)]"
              />
            </div>

            <label className="flex items-center gap-2 text-[11px] text-[var(--cbt-text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAllRooms}
                onChange={e => setIncludeAllRooms(e.target.checked)}
                className="rounded border-[var(--cbt-border-strong)] accent-emerald-600"
              />
              <span>Tampilkan semua siswa Sesi {selectedSesi} (lintas ruang)</span>
            </label>
          </div>

          {/* Student List */}
          <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
            {unassignedStudents.length > 0 ? (
              unassignedStudents.map(st => {
                const isSelected = selectedStudentId === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setSelectedSeatCoord(null);
                      setSelectedStudentId(isSelected ? null : st.id);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent)] shadow-xs'
                        : 'bg-[var(--cbt-bg-subtle)] border-[var(--cbt-border)] hover:border-[var(--cbt-border-strong)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--cbt-text-primary)] truncate">
                        {st.nama}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--cbt-text-muted)] truncate">
                        {st.nomorPeserta || st.nisn} • {st.namaKelas}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 p-1.5 rounded-lg ${
                        isSelected
                          ? 'bg-[var(--cbt-accent)] text-white'
                          : 'bg-[var(--cbt-bg-card)] text-[var(--cbt-accent-text)] border border-[var(--cbt-border)]'
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="p-6 text-center text-xs text-[var(--cbt-text-muted)] bg-[var(--cbt-bg-subtle)] rounded-xl border border-[var(--cbt-border)]">
                {eligibleStudents.length === 0
                  ? `Belum ada siswa yang terdaftar di ruang ${activeRoom?.nomorRuang} pada Sesi ${selectedSesi}. Centang opsi di atas untuk menampilkan siswa lintas ruang.`
                  : 'Seluruh siswa pada ruang & sesi ini telah mendapat kursi pada denah.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
