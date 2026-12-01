import React, { useState, useRef, useEffect } from 'react';
import { useCBT } from '../context/CBTContext';
import {
  inspectEmergencyBackupJson,
  type EmergencyBackupPreview
} from '../utils/offlineSyncManager';
import {
  Upload,
  ShieldCheck,
  ShieldAlert,
  FileCheck2,
  FileWarning,
  X,
  Trash2,
  CheckCircle2,
  XCircle,
  HardDriveUpload,
  Send,
  History,
  RefreshCw,
  Search
} from 'lucide-react';

interface QueuedEmergencyFile {
  localId: string;
  fileName: string;
  fileSizeBytes: number;
  preview: EmergencyBackupPreview;
  importState: 'pending' | 'importing' | 'success' | 'error';
  resultMessage?: string;
}

interface EmergencyCbtImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportedSuccess?: (summaryMessage: string) => void;
}

export const EmergencyCbtImportModal: React.FC<EmergencyCbtImportModalProps> = ({
  isOpen,
  onClose,
  onImportedSuccess
}) => {
  const {
    currentUser,
    exams,
    examSessions,
    importEmergencySessionBackup,
    emergencyImportAuditLogs,
    refreshEmergencyImportAuditLogs,
    recordFailedEmergencyImportAttempt,
    showToast
  } = useCBT();

  const [activeTab, setActiveTab] = useState<'import' | 'audit'>('import');
  const [queuedFiles, setQueuedFiles] = useState<QueuedEmergencyFile[]>([]);
  const [finalizeAndGrade, setFinalizeAndGrade] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [auditSearch, setAuditSearch] = useState<string>('');
  const [auditStatusFilter, setAuditStatusFilter] = useState<'all' | 'berhasil' | 'gagal'>('all');
  const [isRefreshingAudit, setIsRefreshingAudit] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && currentUser?.role === 'super_admin') {
      void refreshEmergencyImportAuditLogs();
    }
  }, [isOpen, currentUser?.role, refreshEmergencyImportAuditLogs]);

  if (!isOpen || currentUser?.role !== 'super_admin') {
    return null;
  }

  const processSelectedFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const currentMode = finalizeAndGrade ? 'finalize_and_grade' : 'restore_session';
    const newEntries: QueuedEmergencyFile[] = [];

    for (const file of files) {
      try {
        const text = await file.text();
        const preview = inspectEmergencyBackupJson(text);

        if (!preview.valid) {
          const failureReason =
            preview.errors[0] || preview.error || 'Validasi skema atau integritas JSON gagal.';
          void recordFailedEmergencyImportAttempt({
            fileName: file.name,
            fileSizeBytes: file.size,
            sessionId: preview.sessionId,
            studentName: preview.studentName,
            nisn: preview.nisn,
            examId: preview.examId,
            answeredCount: preview.answeredCount,
            totalQuestions: preview.totalQuestions,
            mode: currentMode,
            checksumStatus: preview.checksumStatus,
            schemaValid: preview.schemaValid,
            message: failureReason
          });
        }

        newEntries.push({
          localId: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          fileSizeBytes: file.size,
          preview,
          importState: preview.valid ? 'pending' : 'error',
          resultMessage: preview.valid ? undefined : preview.error
        });
      } catch {
        const errMsg = 'Berkas gagal dibaca oleh browser.';
        void recordFailedEmergencyImportAttempt({
          fileName: file.name,
          fileSizeBytes: file.size,
          mode: currentMode,
          checksumStatus: 'missing',
          schemaValid: false,
          message: errMsg
        });
        newEntries.push({
          localId: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          fileSizeBytes: file.size,
          preview: {
            valid: false,
            schemaValid: false,
            error: 'Tidak dapat membaca isi berkas.',
            errors: ['Tidak dapat membaca isi berkas.'],
            warnings: [],
            rawJson: '',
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
            checksumStatus: 'missing'
          },
          importState: 'error',
          resultMessage: errMsg
        });
      }
    }

    setQueuedFiles((prev) => {
      const existingKeys = new Set(
        prev.map((item) => `${item.fileName}::${item.fileSizeBytes}::${item.preview.sessionId}`)
      );
      const filtered = newEntries.filter(
        (item) =>
          !existingKeys.has(
            `${item.fileName}::${item.fileSizeBytes}::${item.preview.sessionId}`
          )
      );
      return [...prev, ...filtered];
    });
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      await processSelectedFiles(e.target.files);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      await processSelectedFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveItem = (localId: string) => {
    if (isImporting) return;
    setQueuedFiles((prev) => prev.filter((item) => item.localId !== localId));
  };

  const handleClearQueue = () => {
    if (isImporting) return;
    setQueuedFiles([]);
  };

  const eligibleItems = queuedFiles.filter(
    (item) => item.preview.valid && item.importState !== 'success'
  );

  const handleExecuteImport = async () => {
    if (eligibleItems.length === 0 || isImporting) return;
    setIsImporting(true);

    let successCount = 0;
    let failCount = 0;
    const importedNames: string[] = [];

    for (const item of eligibleItems) {
      setQueuedFiles((prev) =>
        prev.map((entry) =>
          entry.localId === item.localId
            ? { ...entry, importState: 'importing', resultMessage: undefined }
            : entry
        )
      );

      const res = await importEmergencySessionBackup(item.preview.rawJson, {
        finalizeAndGrade,
        fileName: item.fileName,
        fileSizeBytes: item.fileSizeBytes
      });

      if (res.success) {
        successCount += 1;
        if (res.studentName) importedNames.push(res.studentName);
        setQueuedFiles((prev) =>
          prev.map((entry) =>
            entry.localId === item.localId
              ? { ...entry, importState: 'success', resultMessage: res.message }
              : entry
          )
        );
      } else {
        failCount += 1;
        setQueuedFiles((prev) =>
          prev.map((entry) =>
            entry.localId === item.localId
              ? { ...entry, importState: 'error', resultMessage: res.message }
              : entry
          )
        );
      }
    }

    setIsImporting(false);

    if (successCount > 0 && failCount === 0) {
      const msg =
        successCount === 1
          ? `Berkas CBT darurat untuk ${importedNames[0] || 'peserta'} berhasil diimpor.`
          : `${successCount} berkas CBT darurat siswa berhasil diimpor ke server.`;
      showToast(msg, 'success');
      onImportedSuccess?.(msg);
    } else if (successCount > 0 && failCount > 0) {
      const msg = `${successCount} berkas berhasil diimpor, ${failCount} berkas gagal.`;
      showToast(msg, 'warning');
      onImportedSuccess?.(msg);
    } else if (failCount > 0) {
      showToast(`Gagal mengimpor ${failCount} berkas CBT darurat. Periksa detail pada daftar.`, 'error');
    }
  };

  const getExamTitle = (examId: string) => {
    if (!examId) return 'Tidak tercantum di berkas';
    const found = exams.find((e) => e.id === examId);
    return found ? `${found.namaUjian} (${found.mapel})` : `ID Ujian: ${examId} (Tidak ditemukan)`;
  };

  const filteredAuditLogs = emergencyImportAuditLogs.filter((log) => {
    if (auditStatusFilter !== 'all' && log.status !== auditStatusFilter) return false;
    if (auditSearch.trim()) {
      const q = auditSearch.toLowerCase();
      return (
        log.fileName.toLowerCase().includes(q) ||
        log.studentName.toLowerCase().includes(q) ||
        log.nisn.toLowerCase().includes(q) ||
        log.actorUsername.toLowerCase().includes(q) ||
        log.message.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleRefreshAudit = async () => {
    setIsRefreshingAudit(true);
    await refreshEmergencyImportAuditLogs();
    setIsRefreshingAudit(false);
  };

  return (
    <div className="fixed inset-0 bg-black/65 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--cbt-bg-card)] rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col border border-[var(--cbt-border-strong)] text-[var(--cbt-text-body)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--cbt-border)] flex items-center justify-between gap-3 bg-[var(--cbt-bg-subtle)]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
              <HardDriveUpload className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-base text-[var(--cbt-text-primary)]">
                  Impor Berkas CBT Darurat (.cbt)
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-[var(--cbt-amber-bg)] text-[var(--cbt-amber-text)] border border-[var(--cbt-amber-border)]">
                  Khusus Super Admin
                </span>
              </div>
              <p className="text-xs text-[var(--cbt-text-secondary)]">
                Validasi skema &amp; integritas data JSON otomatis sebelum memulihkan atau menilai jawaban darurat siswa.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !isImporting && onClose()}
            disabled={isImporting}
            className="p-1.5 rounded-lg text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)] hover:bg-[var(--cbt-bg-elevated)] disabled:opacity-50"
            aria-label="Tutup modal impor CBT darurat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-5 pt-2.5 border-b border-[var(--cbt-border)] bg-[var(--cbt-bg-card)] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'import'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Impor &amp; Validasi Berkas</span>
            {queuedFiles.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] text-[10px] font-mono">
                {queuedFiles.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'audit'
                ? 'border-[var(--cbt-accent)] text-[var(--cbt-accent-text)]'
                : 'border-transparent text-[var(--cbt-text-muted)] hover:text-[var(--cbt-text-primary)]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Log Audit Impor (Super Admin)</span>
            <span className="px-1.5 py-0.5 rounded bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] border border-[var(--cbt-border)] text-[10px] font-mono">
              {emergencyImportAuditLogs.length}
            </span>
          </button>
        </div>

        {/* Body */}
        {activeTab === 'import' ? (
          <div className="p-5 overflow-y-auto space-y-4 flex-1">
            {/* Dropzone / Upload Trigger */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                isDragging
                  ? 'border-[var(--cbt-accent)] bg-[var(--cbt-accent-soft)]'
                  : 'border-[var(--cbt-border-strong)] bg-[var(--cbt-bg-subtle)] hover:border-[var(--cbt-accent-border)]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".cbt,.json"
                multiple
                onChange={handleFileInputChange}
                className="hidden"
              />
              <div className="w-11 h-11 rounded-2xl bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)] flex items-center justify-center mx-auto mb-2.5">
                <Upload className="w-5 h-5" />
              </div>
              <div className="text-xs sm:text-sm font-bold text-[var(--cbt-text-primary)]">
                Klik untuk memilih atau seret berkas <span className="font-mono text-[var(--cbt-accent-text)]">.cbt</span> ke sini
              </div>
              <p className="text-[11px] text-[var(--cbt-text-muted)] mt-1">
                Setiap berkas melewati validasi skema JSON ketat dan pengecekan integritas <span className="font-mono">integrityChecksum</span> sebelum disimpan ke SQLite.
              </p>
            </div>

            {/* Import Mode Option */}
            <div className="p-3.5 rounded-2xl bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border)] space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--cbt-text-muted)]">
                Tindakan Setelah Berkas Lolos Validasi
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                    !finalizeAndGrade
                      ? 'bg-[var(--cbt-accent-soft)] border-[var(--cbt-accent-border)] text-[var(--cbt-text-primary)]'
                      : 'bg-[var(--cbt-bg-card)] border-[var(--cbt-border)] text-[var(--cbt-text-secondary)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="cbtImportMode"
                    checked={!finalizeAndGrade}
                    onChange={() => setFinalizeAndGrade(false)}
                    disabled={isImporting}
                    className="mt-0.5 accent-[var(--cbt-accent)]"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-[var(--cbt-text-primary)]">
                      Pulihkan Jawaban ke Sesi
                    </div>
                    <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5">
                      Menggabungkan jawaban ke sesi siswa di server tanpa langsung menutup sesi.
                    </div>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                    finalizeAndGrade
                      ? 'bg-[var(--cbt-blue-bg)] border-[var(--cbt-blue-border)] text-[var(--cbt-text-primary)]'
                      : 'bg-[var(--cbt-bg-card)] border-[var(--cbt-border)] text-[var(--cbt-text-secondary)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="cbtImportMode"
                    checked={finalizeAndGrade}
                    onChange={() => setFinalizeAndGrade(true)}
                    disabled={isImporting}
                    className="mt-0.5 accent-sky-600"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-[var(--cbt-text-primary)] flex items-center gap-1">
                      <Send className="w-3 h-3 text-[var(--cbt-blue-text)]" />
                      <span>Impor, Selesaikan &amp; Hitung Nilai</span>
                    </div>
                    <div className="text-[11px] text-[var(--cbt-text-muted)] mt-0.5">
                      Menyimpan jawaban, menutup sesi ujian siswa, dan langsung menghitung nilai ke Rekap Nilai.
                    </div>
                  </div>
                </label>
              </div>
            </div>

            {/* File Preview List */}
            {queuedFiles.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[var(--cbt-text-primary)]">
                    Daftar Berkas Terpilih ({queuedFiles.length})
                  </div>
                  <button
                    type="button"
                    onClick={handleClearQueue}
                    disabled={isImporting}
                    className="text-[11px] font-semibold text-[var(--cbt-rose-text)] hover:underline disabled:opacity-50"
                  >
                    Kosongkan Daftar
                  </button>
                </div>

                <div className="space-y-2">
                  {queuedFiles.map((item) => {
                    const p = item.preview;
                    const hasExistingSession = Boolean(p.sessionId && examSessions[p.sessionId]);
                    const examMatched = Boolean(p.examId && exams.some((e) => e.id === p.examId));

                    return (
                      <div
                        key={item.localId}
                        className={`p-3.5 rounded-2xl border text-xs transition-all ${
                          item.importState === 'success'
                            ? 'bg-[var(--cbt-accent-soft)]/50 border-[var(--cbt-accent-border)]'
                            : !p.valid || item.importState === 'error'
                            ? 'bg-[var(--cbt-rose-bg)]/45 border-[var(--cbt-rose-border)]'
                            : 'bg-[var(--cbt-bg-subtle)] border-[var(--cbt-border)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              {item.importState === 'success' ? (
                                <CheckCircle2 className="w-4 h-4 text-[var(--cbt-accent-text)] shrink-0" />
                              ) : !p.valid || item.importState === 'error' ? (
                                <FileWarning className="w-4 h-4 text-[var(--cbt-rose-text)] shrink-0" />
                              ) : (
                                <FileCheck2 className="w-4 h-4 text-[var(--cbt-accent-text)] shrink-0" />
                              )}
                              <span className="font-mono font-bold text-[var(--cbt-text-primary)] truncate">
                                {item.fileName}
                              </span>
                              <span className="text-[10px] text-[var(--cbt-text-muted)] font-mono">
                                ({(item.fileSizeBytes / 1024).toFixed(1)} KB)
                              </span>

                              {/* Schema validation badge */}
                              {p.schemaValid ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border border-[var(--cbt-blue-border)]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Skema Valid
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">
                                  <XCircle className="w-3 h-3" />
                                  Skema Ditolak
                                </span>
                              )}

                              {/* Checksum badge */}
                              {p.checksumStatus === 'valid' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border border-[var(--cbt-accent-border)]">
                                  <ShieldCheck className="w-3 h-3" />
                                  Checksum Valid
                                </span>
                              )}
                              {p.checksumStatus === 'missing' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">
                                  <ShieldAlert className="w-3 h-3" />
                                  Tanpa Checksum
                                </span>
                              )}
                              {p.checksumStatus === 'mismatch' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border border-[var(--cbt-rose-border)]">
                                  <ShieldAlert className="w-3 h-3" />
                                  Checksum Tidak Cocok
                                </span>
                              )}
                            </div>

                            {p.sessionId ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1 text-[11px]">
                                <div>
                                  <span className="text-[var(--cbt-text-muted)] block text-[10px]">Peserta</span>
                                  <span className="font-bold text-[var(--cbt-text-primary)]">
                                    {p.studentName}
                                  </span>
                                  <span className="text-[var(--cbt-text-muted)] font-mono block text-[10px]">
                                    NISN: {p.nisn || '-'} • {p.namaKelas || '-'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[var(--cbt-text-muted)] block text-[10px]">Ujian</span>
                                  <span
                                    className={`font-semibold block truncate ${
                                      examMatched
                                        ? 'text-[var(--cbt-text-primary)]'
                                        : 'text-[var(--cbt-amber-text)]'
                                    }`}
                                    title={getExamTitle(p.examId)}
                                  >
                                    {getExamTitle(p.examId)}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[var(--cbt-text-muted)] block text-[10px]">Jawaban Terisi</span>
                                  <span className="font-mono font-bold text-[var(--cbt-accent-text)]">
                                    {p.answeredCount} / {p.totalQuestions} Soal
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[var(--cbt-text-muted)] block text-[10px]">Target di Server</span>
                                  <span className="font-semibold text-[var(--cbt-text-primary)]">
                                    {hasExistingSession ? 'Perbarui Sesi Aktif' : 'Buat Sesi Pemulihan'}
                                  </span>
                                  <span className="text-[10px] text-[var(--cbt-text-muted)] font-mono block truncate">
                                    {p.exportedAt ? p.exportedAt.replace('T', ' ').slice(0, 19) : '-'}
                                  </span>
                                </div>
                              </div>
                            ) : null}

                            {!p.valid && p.errors.length > 0 && (
                              <ul className="list-disc list-inside text-[11px] font-semibold text-[var(--cbt-rose-text)] space-y-0.5 mt-1">
                                {p.errors.slice(0, 4).map((err, idx) => (
                                  <li key={idx}>{err}</li>
                                ))}
                              </ul>
                            )}

                            {item.resultMessage && item.importState === 'success' && (
                              <div className="text-[11px] font-semibold mt-1 text-[var(--cbt-accent-text)]">
                                {item.resultMessage}
                              </div>
                            )}

                            {item.resultMessage && item.importState === 'error' && p.valid && (
                              <div className="text-[11px] font-semibold mt-1 text-[var(--cbt-rose-text)]">
                                {item.resultMessage}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.localId)}
                            disabled={isImporting}
                            className="p-1.5 rounded-lg text-[var(--cbt-text-muted)] hover:text-[var(--cbt-rose-text)] hover:bg-[var(--cbt-bg-elevated)] disabled:opacity-40 shrink-0"
                            title="Hapus dari daftar"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* TAB 2: Super Admin Emergency Import Audit Log */
          <div className="p-5 overflow-y-auto space-y-4 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[var(--cbt-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Cari nama file .cbt, siswa, NISN, atau keterangan..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] placeholder-[var(--cbt-text-muted)] focus:border-[var(--cbt-accent)] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={auditStatusFilter}
                  onChange={(e) =>
                    setAuditStatusFilter(e.target.value as 'all' | 'berhasil' | 'gagal')
                  }
                  className="px-3 py-2 text-xs bg-[var(--cbt-bg-subtle)] border border-[var(--cbt-border-strong)] rounded-xl text-[var(--cbt-text-primary)] focus:border-[var(--cbt-accent)] focus:outline-none"
                >
                  <option value="all">Semua Status ({emergencyImportAuditLogs.length})</option>
                  <option value="berhasil">Berhasil</option>
                  <option value="gagal">Gagal</option>
                </select>
                <button
                  type="button"
                  onClick={handleRefreshAudit}
                  disabled={isRefreshingAudit}
                  className="px-3 py-2 bg-[var(--cbt-bg-subtle)] hover:bg-[var(--cbt-bg-elevated)] border border-[var(--cbt-border-strong)] rounded-xl text-xs font-semibold text-[var(--cbt-text-primary)] flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingAudit ? 'animate-spin' : ''}`} />
                  <span>Muat Ulang</span>
                </button>
              </div>
            </div>

            <div className="border border-[var(--cbt-border)] rounded-2xl overflow-hidden overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--cbt-bg-subtle)] text-[var(--cbt-text-secondary)] border-b border-[var(--cbt-border)]">
                  <tr>
                    <th className="p-3 whitespace-nowrap">Timestamp</th>
                    <th className="p-3">Nama File</th>
                    <th className="p-3">Peserta / Sesi</th>
                    <th className="p-3">Skema &amp; Checksum</th>
                    <th className="p-3 text-center">Status Impor</th>
                    <th className="p-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cbt-border)]">
                  {filteredAuditLogs.length > 0 ? (
                    filteredAuditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[var(--cbt-bg-subtle)] transition-colors">
                        <td className="p-3 font-mono text-[11px] text-[var(--cbt-text-muted)] whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="p-3">
                          <div className="font-mono font-bold text-[var(--cbt-text-primary)] break-all max-w-[220px]">
                            {log.fileName}
                          </div>
                          <div className="text-[10px] text-[var(--cbt-text-muted)]">
                            Aktor: {log.actorUsername} • {log.mode === 'finalize_and_grade' ? 'Impor + Nilai' : 'Pulihkan Sesi'}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-[var(--cbt-text-primary)]">
                            {log.studentName || '-'}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--cbt-text-muted)]">
                            {log.nisn !== '-' ? `NISN ${log.nisn}` : ''} {log.sessionId ? `• ${log.sessionId.slice(0, 14)}` : ''}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                log.schemaValid
                                  ? 'bg-[var(--cbt-blue-bg)] text-[var(--cbt-blue-text)] border-[var(--cbt-blue-border)]'
                                  : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                              }`}
                            >
                              {log.schemaValid ? 'Skema OK' : 'Skema Gagal'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                log.checksumStatus === 'valid'
                                  ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                                  : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                              }`}
                            >
                              {log.checksumStatus === 'valid'
                                ? 'Checksum Valid'
                                : log.checksumStatus === 'mismatch'
                                ? 'Checksum Beda'
                                : 'Tanpa Checksum'}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold border ${
                              log.status === 'berhasil'
                                ? 'bg-[var(--cbt-accent-soft)] text-[var(--cbt-accent-text)] border-[var(--cbt-accent-border)]'
                                : 'bg-[var(--cbt-rose-bg)] text-[var(--cbt-rose-text)] border-[var(--cbt-rose-border)]'
                            }`}
                          >
                            {log.status === 'berhasil' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            <span>{log.status === 'berhasil' ? 'Berhasil' : 'Gagal'}</span>
                          </span>
                        </td>
                        <td className="p-3 text-[11px] text-[var(--cbt-text-secondary)] max-w-[260px]">
                          {log.message}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-xs text-[var(--cbt-text-muted)]">
                        Belum ada catatan log audit impor CBT darurat.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--cbt-border)] bg-[var(--cbt-bg-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-[var(--cbt-text-muted)]">
            {activeTab === 'import'
              ? eligibleItems.length > 0
                ? `${eligibleItems.length} berkas lolos validasi skema & integritas JSON, siap diimpor ke SQLite.`
                : 'Pilih minimal 1 berkas .cbt yang lolos validasi skema dan checksum integritas.'
              : `Menampilkan ${filteredAuditLogs.length} dari ${emergencyImportAuditLogs.length} riwayat audit impor CBT darurat.`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className="px-4 py-2 text-xs font-semibold text-[var(--cbt-text-secondary)] hover:bg-[var(--cbt-bg-elevated)] rounded-xl border border-[var(--cbt-border-strong)] disabled:opacity-50"
            >
              Tutup
            </button>
            {activeTab === 'import' && (
              <button
                type="button"
                onClick={handleExecuteImport}
                disabled={eligibleItems.length === 0 || isImporting}
                className="px-4 py-2 bg-[var(--cbt-accent)] hover:bg-[var(--cbt-accent-hover)] text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {isImporting
                    ? 'Mengimpor...'
                    : finalizeAndGrade
                    ? `Impor & Nilai (${eligibleItems.length})`
                    : `Impor Ke Sesi (${eligibleItems.length})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
