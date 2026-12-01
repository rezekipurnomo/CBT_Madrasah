import { Exam, Question, StudentAnswer, ExamSession, ExamResult } from '../types';
import {
  computeEmergencyAnswersChecksum,
  validateEmergencyBackupInput
} from './emergencySchemaValidator';

const DB_NAME = 'CBT_MADRASAH_OFFLINE_DB';
const DB_VERSION = 2;

export interface OfflineAnswerRecord {
  id: string; // `${sessionId}_${questionId}`
  sessionId: string;
  questionId: string;
  jawaban: any;
  isFlagged: boolean;
  isAnswered: boolean;
  savedAt: string;
  synced: boolean;
  clientTimestamp: number;
}

export interface OfflineSessionSnapshot {
  sessionId: string;
  examId: string;
  studentId: string;
  studentName: string;
  nisn: string;
  namaKelas: string;
  roomName?: string;
  tokenUsed?: string;
  startedAt?: string;
  finishedAt?: string;
  questionOrder?: string[];
  optionsOrder?: { [questionId: string]: string[] };
  matchingOptionsOrder?: { [questionId: string]: string[] };
  totalQuestions?: number;
  answers: { [questionId: string]: StudentAnswer };
  currentIndex: number;
  remainingSeconds: number;
  updatedAt: string;
  status: string;
}

export interface SyncQueueItem {
  id: string; // Unique event ID
  sessionId: string;
  questionId: string;
  answer: StudentAnswer;
  timestamp: number;
  retryCount: number;
}

export interface OfflineSubmissionRecord {
  sessionId: string;
  examId: string;
  studentId: string;
  session: ExamSession;
  result: ExamResult;
  submittedAt: string;
  synced: boolean;
  syncedAt?: string;
}

export interface OfflineDiagnostics {
  indexedDBReady: boolean;
  cachedExamsCount: number;
  pendingAnswersCount: number;
  pendingSubmissionsCount: number;
}

class OfflineSyncService {
  private db: IDBDatabase | null = null;
  private isIndexedDBAvailable: boolean = false;
  private isInitialized: boolean = false;
  private initPromise: Promise<boolean> | null = null;

  constructor() {
    this.isIndexedDBAvailable = typeof window !== 'undefined' && 'indexedDB' in window;
  }

  // Initialize IndexedDB with schema (v2 adds offline_submissions store)
  public async init(): Promise<boolean> {
    if (this.isInitialized) return Boolean(this.db);
    if (this.initPromise) return this.initPromise;

    if (!this.isIndexedDBAvailable) {
      this.isInitialized = true;
      return false;
    }

    this.initPromise = new Promise((resolve) => {
      try {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
          const db = (event.target as IDBOpenDBRequest).result;

          // Store for atomic answers
          if (!db.objectStoreNames.contains('answers')) {
            const answerStore = db.createObjectStore('answers', { keyPath: 'id' });
            answerStore.createIndex('sessionId', 'sessionId', { unique: false });
            answerStore.createIndex('synced', 'synced', { unique: false });
          }

          // Store for entire session snapshot
          if (!db.objectStoreNames.contains('sessions')) {
            db.createObjectStore('sessions', { keyPath: 'sessionId' });
          }

          // Store for sync queue (outbox)
          if (!db.objectStoreNames.contains('sync_queue')) {
            const queueStore = db.createObjectStore('sync_queue', { keyPath: 'id' });
            queueStore.createIndex('sessionId', 'sessionId', { unique: false });
            queueStore.createIndex('timestamp', 'timestamp', { unique: false });
          }

          // Store for pre-cached exam questions
          if (!db.objectStoreNames.contains('cached_exams')) {
            db.createObjectStore('cached_exams', { keyPath: 'examId' });
          }

          // Store for exam submissions queued while offline
          if (!db.objectStoreNames.contains('offline_submissions')) {
            const submissionStore = db.createObjectStore('offline_submissions', { keyPath: 'sessionId' });
            submissionStore.createIndex('synced', 'synced', { unique: false });
          }
        };

        request.onsuccess = (event: Event) => {
          this.db = (event.target as IDBOpenDBRequest).result;
          this.isInitialized = true;
          resolve(true);
        };

        request.onerror = () => {
          this.isInitialized = true;
          resolve(false);
        };
      } catch {
        this.isInitialized = true;
        resolve(false);
      }
    });

    return this.initPromise;
  }

  // Save an answer locally with dual-layer (IndexedDB + localStorage) persistence
  public async saveAnswerLocally(
    sessionId: string,
    questionId: string,
    answer: StudentAnswer
  ): Promise<void> {
    await this.init();

    const record: OfflineAnswerRecord = {
      id: `${sessionId}_${questionId}`,
      sessionId,
      questionId,
      jawaban: answer.jawaban,
      isFlagged: answer.isFlagged,
      isAnswered: answer.isAnswered,
      savedAt: answer.savedAt || new Date().toISOString(),
      synced: false,
      clientTimestamp: Date.now()
    };

    const queueItem: SyncQueueItem = {
      id: `sync_${sessionId}_${questionId}_${Date.now()}`,
      sessionId,
      questionId,
      answer,
      timestamp: Date.now(),
      retryCount: 0
    };

    // 1. Always write to localStorage backup key for instant fail-safe
    try {
      const lsAnswersKey = `CBT_OFFLINE_ANSWERS_${sessionId}`;
      const existing = JSON.parse(localStorage.getItem(lsAnswersKey) || '{}');
      existing[questionId] = answer;
      localStorage.setItem(lsAnswersKey, JSON.stringify(existing));

      // Local storage queue (deduplicate by questionId)
      const lsQueueKey = `CBT_SYNC_QUEUE_${sessionId}`;
      const queueList: SyncQueueItem[] = JSON.parse(localStorage.getItem(lsQueueKey) || '[]');
      const filtered = queueList.filter(q => q.questionId !== questionId);
      filtered.push(queueItem);
      localStorage.setItem(lsQueueKey, JSON.stringify(filtered));
    } catch (e) {
      console.warn('localStorage backup write warning:', e);
    }

    // 2. Write to IndexedDB if available
    if (this.db) {
      try {
        const tx = this.db.transaction(['answers', 'sync_queue'], 'readwrite');
        const answersStore = tx.objectStore('answers');
        const queueStore = tx.objectStore('sync_queue');

        answersStore.put(record);

        // Deduplicate existing queued items for same session+questionId in IndexedDB
        const sessionIdx = queueStore.index('sessionId');
        const req = sessionIdx.getAll(sessionId);
        req.onsuccess = () => {
          const existingItems: SyncQueueItem[] = req.result || [];
          existingItems.forEach(item => {
            if (item.questionId === questionId) {
              queueStore.delete(item.id);
            }
          });
          queueStore.put(queueItem);
        };
      } catch (err) {
        console.warn('IndexedDB write warning:', err);
      }
    }
  }

  // Hydrate all saved answers for a session (merges IndexedDB + localStorage)
  public async getAnswersBySession(sessionId: string): Promise<{ [questionId: string]: StudentAnswer }> {
    await this.init();
    const merged: { [questionId: string]: StudentAnswer } = {};

    try {
      const lsRaw = localStorage.getItem(`CBT_OFFLINE_ANSWERS_${sessionId}`);
      if (lsRaw) {
        Object.assign(merged, JSON.parse(lsRaw));
      }
    } catch {
      // Ignored
    }

    if (this.db) {
      try {
        const records = await new Promise<OfflineAnswerRecord[]>((resolve) => {
          const tx = this.db!.transaction('answers', 'readonly');
          const index = tx.objectStore('answers').index('sessionId');
          const req = index.getAll(sessionId);
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        });

        records.forEach(rec => {
          merged[rec.questionId] = {
            questionId: rec.questionId,
            tipe: merged[rec.questionId]?.tipe || 'pilihan_ganda',
            jawaban: rec.jawaban,
            isFlagged: rec.isFlagged,
            isAnswered: rec.isAnswered,
            savedAt: rec.savedAt
          };
        });
      } catch {
        // Ignored
      }
    }

    return merged;
  }

  // Pre-cache exam questions for offline continuity
  public async cacheExamAndQuestions(exam: Exam, questions: Question[]): Promise<void> {
    await this.init();
    const payload = {
      examId: exam.id,
      exam,
      questions,
      cachedAt: new Date().toISOString()
    };

    try {
      localStorage.setItem(`CBT_CACHED_EXAM_${exam.id}`, JSON.stringify(payload));
    } catch {
      // Ignored
    }

    if (this.db) {
      try {
        await new Promise<void>((resolve) => {
          const tx = this.db!.transaction('cached_exams', 'readwrite');
          tx.objectStore('cached_exams').put(payload);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch {
        // Ignored
      }
    }
  }

  // Get cached exam and questions if student loses network on refresh
  public async getCachedExamAndQuestions(
    examId: string
  ): Promise<{ exam: Exam; questions: Question[]; cachedAt?: string } | null> {
    await this.init();

    // Try IndexedDB first
    if (this.db) {
      try {
        const result = await new Promise<any>((resolve) => {
          const tx = this.db!.transaction('cached_exams', 'readonly');
          const request = tx.objectStore('cached_exams').get(examId);
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => resolve(null);
        });
        if (result && result.exam && result.questions) {
          return { exam: result.exam, questions: result.questions, cachedAt: result.cachedAt };
        }
      } catch {
        // Fallback
      }
    }

    // Fallback to localStorage
    try {
      const raw = localStorage.getItem(`CBT_CACHED_EXAM_${examId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.exam && parsed.questions) {
          return { exam: parsed.exam, questions: parsed.questions, cachedAt: parsed.cachedAt };
        }
      }
    } catch {
      // Ignored
    }

    return null;
  }

  // List all exams pre-cached in IndexedDB
  public async getAllCachedExams(): Promise<Array<{ examId: string; exam: Exam; questions: Question[]; cachedAt: string }>> {
    await this.init();
    if (this.db) {
      try {
        return await new Promise((resolve) => {
          const tx = this.db!.transaction('cached_exams', 'readonly');
          const req = tx.objectStore('cached_exams').getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        });
      } catch {
        return [];
      }
    }
    return [];
  }

  // Save session snapshot locally
  public async saveSessionSnapshot(snapshot: OfflineSessionSnapshot): Promise<void> {
    await this.init();
    try {
      localStorage.setItem(`CBT_SNAPSHOT_${snapshot.sessionId}`, JSON.stringify(snapshot));
    } catch {
      // Ignored
    }

    if (this.db) {
      try {
        const tx = this.db.transaction('sessions', 'readwrite');
        tx.objectStore('sessions').put(snapshot);
      } catch {
        // Ignored
      }
    }
  }

  // Retrieve full session snapshot from IndexedDB (with localStorage fallback)
  public async getSessionSnapshot(sessionId: string): Promise<OfflineSessionSnapshot | null> {
    await this.init();

    if (this.db) {
      try {
        const snap = await new Promise<OfflineSessionSnapshot | null>((resolve) => {
          const tx = this.db!.transaction('sessions', 'readonly');
          const req = tx.objectStore('sessions').get(sessionId);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        });
        if (snap) return snap;
      } catch {
        // Fallback
      }
    }

    try {
      const raw = localStorage.getItem(`CBT_SNAPSHOT_${sessionId}`);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignored
    }

    return null;
  }

  // Queue finished exam submission when completed offline
  public async queueOfflineSubmission(record: OfflineSubmissionRecord): Promise<void> {
    await this.init();

    try {
      const lsKey = 'CBT_OFFLINE_SUBMISSIONS';
      const existing: OfflineSubmissionRecord[] = JSON.parse(localStorage.getItem(lsKey) || '[]');
      const filtered = existing.filter(item => item.sessionId !== record.sessionId);
      filtered.push(record);
      localStorage.setItem(lsKey, JSON.stringify(filtered));
    } catch {
      // Ignored
    }

    if (this.db) {
      try {
        await new Promise<void>((resolve) => {
          const tx = this.db!.transaction('offline_submissions', 'readwrite');
          tx.objectStore('offline_submissions').put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch {
        // Ignored
      }
    }
  }

  // Retrieve all unsynced offline exam submissions
  public async getPendingSubmissions(): Promise<OfflineSubmissionRecord[]> {
    await this.init();
    const map = new Map<string, OfflineSubmissionRecord>();

    if (this.db) {
      try {
        const all = await new Promise<OfflineSubmissionRecord[]>((resolve) => {
          const tx = this.db!.transaction('offline_submissions', 'readonly');
          const req = tx.objectStore('offline_submissions').getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        });
        all.filter(item => !item.synced).forEach(item => map.set(item.sessionId, item));
      } catch {
        // Ignored
      }
    }

    try {
      const lsRaw = localStorage.getItem('CBT_OFFLINE_SUBMISSIONS');
      if (lsRaw) {
        const parsed: OfflineSubmissionRecord[] = JSON.parse(lsRaw);
        parsed.filter(item => !item.synced).forEach(item => {
          if (!map.has(item.sessionId)) map.set(item.sessionId, item);
        });
      }
    } catch {
      // Ignored
    }

    return Array.from(map.values());
  }

  // Mark offline exam submission as synced
  public async markSubmissionSynced(sessionId: string): Promise<void> {
    await this.init();
    const syncedAt = new Date().toISOString();

    try {
      const lsKey = 'CBT_OFFLINE_SUBMISSIONS';
      const existing: OfflineSubmissionRecord[] = JSON.parse(localStorage.getItem(lsKey) || '[]');
      const updated = existing.map(item =>
        item.sessionId === sessionId ? { ...item, synced: true, syncedAt } : item
      );
      localStorage.setItem(lsKey, JSON.stringify(updated));
    } catch {
      // Ignored
    }

    if (this.db) {
      try {
        await new Promise<void>((resolve) => {
          const tx = this.db!.transaction('offline_submissions', 'readwrite');
          const store = tx.objectStore('offline_submissions');
          const req = store.get(sessionId);
          req.onsuccess = () => {
            if (req.result) {
              store.put({ ...req.result, synced: true, syncedAt });
            }
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch {
        // Ignored
      }
    }
  }

  // Get pending unsynced queue count for a session
  public async getPendingQueue(sessionId: string): Promise<SyncQueueItem[]> {
    await this.init();

    // Check IndexedDB
    if (this.db) {
      try {
        const items = await new Promise<SyncQueueItem[]>((resolve) => {
          const tx = this.db!.transaction('sync_queue', 'readonly');
          const index = tx.objectStore('sync_queue').index('sessionId');
          const request = index.getAll(sessionId);
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => resolve([]);
        });
        if (items.length > 0) return items;
      } catch {
        // Fall through to localStorage
      }
    }

    // Check localStorage
    try {
      const lsQueueKey = `CBT_SYNC_QUEUE_${sessionId}`;
      const queueList: SyncQueueItem[] = JSON.parse(localStorage.getItem(lsQueueKey) || '[]');
      return queueList;
    } catch {
      return [];
    }
  }

  // Get all pending queues across all active/inactive sessions
  public async getAllPendingQueues(): Promise<{ [sessionId: string]: SyncQueueItem[] }> {
    await this.init();
    const result: { [sessionId: string]: SyncQueueItem[] } = {};

    // Check IndexedDB first
    if (this.db) {
      try {
        const allItems = await new Promise<SyncQueueItem[]>((resolve) => {
          const tx = this.db!.transaction('sync_queue', 'readonly');
          const request = tx.objectStore('sync_queue').getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => resolve([]);
        });

        allItems.forEach(item => {
          if (!result[item.sessionId]) result[item.sessionId] = [];
          result[item.sessionId].push(item);
        });
      } catch {
        // Fallback to localStorage scan
      }
    }

    // Also scan localStorage keys for any pending items
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('CBT_SYNC_QUEUE_')) {
          const sessionId = key.replace('CBT_SYNC_QUEUE_', '');
          const items: SyncQueueItem[] = JSON.parse(localStorage.getItem(key) || '[]');
          if (items.length > 0) {
            if (!result[sessionId]) {
              result[sessionId] = items;
            } else {
              const existingIds = new Set(result[sessionId].map(it => it.questionId));
              items.forEach(it => {
                if (!existingIds.has(it.questionId)) {
                  result[sessionId].push(it);
                }
              });
            }
          }
        }
      }
    } catch {
      // Ignored
    }

    return result;
  }

  // Clear or mark items as synced after successful synchronization with server
  public async markItemsAsSynced(sessionId: string, syncedQuestionIds: string[]): Promise<void> {
    await this.init();

    // Update localStorage
    try {
      const lsQueueKey = `CBT_SYNC_QUEUE_${sessionId}`;
      const queueList: SyncQueueItem[] = JSON.parse(localStorage.getItem(lsQueueKey) || '[]');
      const updated = queueList.filter(item => !syncedQuestionIds.includes(item.questionId));
      localStorage.setItem(lsQueueKey, JSON.stringify(updated));
    } catch {
      // Ignored
    }

    // Update IndexedDB
    if (this.db) {
      try {
        const tx = this.db.transaction(['sync_queue', 'answers'], 'readwrite');
        const queueStore = tx.objectStore('sync_queue');
        const answersStore = tx.objectStore('answers');

        const index = queueStore.index('sessionId');
        const request = index.getAll(sessionId);

        request.onsuccess = () => {
          const items: SyncQueueItem[] = request.result || [];
          items.forEach(item => {
            if (syncedQuestionIds.includes(item.questionId)) {
              queueStore.delete(item.id);
            }
          });
        };

        syncedQuestionIds.forEach(qId => {
          const key = `${sessionId}_${qId}`;
          const getReq = answersStore.get(key);
          getReq.onsuccess = () => {
            if (getReq.result) {
              const updated = { ...getReq.result, synced: true };
              answersStore.put(updated);
            }
          };
        });
      } catch {
        // Ignored
      }
    }
  }

  // Clean up offline session records when proctor resets a student session
  public async deleteSessionOfflineData(sessionId: string): Promise<void> {
    await this.init();
    try {
      localStorage.removeItem(`CBT_OFFLINE_ANSWERS_${sessionId}`);
      localStorage.removeItem(`CBT_SYNC_QUEUE_${sessionId}`);
      localStorage.removeItem(`CBT_SNAPSHOT_${sessionId}`);
      localStorage.removeItem(`CBT_MADRASAH_CURR_Q_INDEX_${sessionId}`);
      const lsRaw = localStorage.getItem('CBT_OFFLINE_SUBMISSIONS');
      if (lsRaw) {
        const parsed: OfflineSubmissionRecord[] = JSON.parse(lsRaw);
        localStorage.setItem(
          'CBT_OFFLINE_SUBMISSIONS',
          JSON.stringify(parsed.filter(item => item.sessionId !== sessionId))
        );
      }
    } catch {
      // Ignored
    }

    if (this.db) {
      try {
        const tx = this.db.transaction(['answers', 'sessions', 'sync_queue', 'offline_submissions'], 'readwrite');
        tx.objectStore('sessions').delete(sessionId);
        tx.objectStore('offline_submissions').delete(sessionId);

        const ansIdx = tx.objectStore('answers').index('sessionId');
        const ansReq = ansIdx.getAllKeys(sessionId);
        ansReq.onsuccess = () => {
          (ansReq.result || []).forEach(key => tx.objectStore('answers').delete(key));
        };

        const queueIdx = tx.objectStore('sync_queue').index('sessionId');
        const queueReq = queueIdx.getAllKeys(sessionId);
        queueReq.onsuccess = () => {
          (queueReq.result || []).forEach(key => tx.objectStore('sync_queue').delete(key));
        };
      } catch {
        // Ignored
      }
    }
  }

  // Re-open local offline snapshot without deleting saved answers when proctor resets session keeping progress
  public async reopenSessionOfflineSnapshot(session: ExamSession): Promise<void> {
    await this.init();
    const sessionId = session.id;
    let existingCurrentIndex = 0;
    try {
      const existingSnapshot = await this.getSessionSnapshot(sessionId);
      if (existingSnapshot && Number.isFinite(existingSnapshot.currentIndex)) {
        existingCurrentIndex = existingSnapshot.currentIndex;
      }
    } catch {
      // Ignored
    }

    try {
      const lsRaw = localStorage.getItem('CBT_OFFLINE_SUBMISSIONS');
      if (lsRaw) {
        const parsed: OfflineSubmissionRecord[] = JSON.parse(lsRaw);
        localStorage.setItem(
          'CBT_OFFLINE_SUBMISSIONS',
          JSON.stringify(parsed.filter(item => item.sessionId !== sessionId))
        );
      }
    } catch {
      // Ignored
    }

    if (this.db) {
      try {
        const tx = this.db.transaction(['offline_submissions'], 'readwrite');
        tx.objectStore('offline_submissions').delete(sessionId);
      } catch {
        // Ignored
      }
    }

    await this.saveSessionSnapshot({
      sessionId: session.id,
      examId: session.examId,
      studentId: session.studentId,
      studentName: session.studentName,
      nisn: session.nisn,
      namaKelas: session.namaKelas,
      roomName: session.roomName,
      tokenUsed: session.tokenUsed,
      startedAt: session.startedAt,
      questionOrder: session.questionOrder,
      optionsOrder: session.optionsOrder,
      matchingOptionsOrder: session.matchingOptionsOrder,
      totalQuestions: session.totalQuestions,
      answers: session.answers || {},
      currentIndex: existingCurrentIndex,
      remainingSeconds: session.remainingSeconds,
      updatedAt: new Date().toISOString(),
      status: 'sedang_mengerjakan'
    });
  }

  // Diagnostics summary for UI indicators
  public async getOfflineDiagnostics(): Promise<OfflineDiagnostics> {
    const ready = await this.init();
    const [cached, allQueues, pendingSubmissions] = await Promise.all([
      this.getAllCachedExams(),
      this.getAllPendingQueues(),
      this.getPendingSubmissions()
    ]);

    const pendingAnswersCount = Object.values(allQueues).reduce((sum, list) => sum + list.length, 0);

    return {
      indexedDBReady: ready,
      cachedExamsCount: cached.length,
      pendingAnswersCount,
      pendingSubmissionsCount: pendingSubmissions.length
    };
  }

  // Export Emergency Encrypted/Verified JSON Backup (for proctor recovery if device loses connection)
  public async exportEmergencyBackup(
    sessionId: string,
    sessionData?: ExamSession | null
  ): Promise<{ fileName: string; jsonData: string }> {
    await this.init();

    let answersMap: { [qId: string]: StudentAnswer } = {};
    if (sessionData && sessionData.answers) {
      answersMap = { ...sessionData.answers };
    }

    const offlineAnswers = await this.getAnswersBySession(sessionId);
    answersMap = { ...answersMap, ...offlineAnswers };

    const payload = {
      app: 'CBT_MADRASAH_OFFLINE_BACKUP',
      version: '2.0',
      sessionId,
      studentId: sessionData?.studentId || 'unknown',
      studentName: sessionData?.studentName || 'Peserta',
      nisn: sessionData?.nisn || '',
      namaKelas: sessionData?.namaKelas || '',
      examId: sessionData?.examId || '',
      tokenUsed: sessionData?.tokenUsed || '',
      exportedAt: new Date().toISOString(),
      totalQuestions: sessionData?.totalQuestions || Object.keys(answersMap).length,
      answers: answersMap,
      integrityChecksum: this.computeChecksum(JSON.stringify(answersMap))
    };

    const jsonData = JSON.stringify(payload, null, 2);
    const sanitizedNisn = (sessionData?.nisn || 'SISWA').replace(/[^a-zA-Z0-9]/g, '_');
    const fileName = `CBT_DARURAT_${sanitizedNisn}_${sessionId.substring(0, 12)}_${Date.now()}.cbt`;

    return { fileName, jsonData };
  }

  // Trigger file download in browser
  public downloadEmergencyBackupFile(fileName: string, jsonData: string): void {
    const blob = new Blob([jsonData], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Simple integrity hash
  public computeChecksum(str: string): string {
    return computeEmergencyAnswersChecksum(str);
  }
}

export interface EmergencyBackupPreview {
  valid: boolean;
  schemaValid: boolean;
  error?: string;
  errors: string[];
  warnings: string[];
  rawJson: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  nisn: string;
  namaKelas: string;
  examId: string;
  tokenUsed: string;
  exportedAt: string;
  totalQuestions: number;
  answeredCount: number;
  totalAnswerEntries: number;
  checksumStatus: 'valid' | 'missing' | 'mismatch';
  integrityChecksum?: string;
}

export const offlineSyncManager = new OfflineSyncService();

export function inspectEmergencyBackupJson(jsonString: string): EmergencyBackupPreview {
  const validation = validateEmergencyBackupInput(jsonString);
  return {
    valid: validation.valid,
    schemaValid: validation.schemaValid,
    error: validation.errors[0],
    errors: validation.errors,
    warnings: validation.warnings,
    rawJson: jsonString,
    sessionId: validation.summary.sessionId,
    studentId: validation.summary.studentId,
    studentName: validation.summary.studentName,
    nisn: validation.summary.nisn,
    namaKelas: validation.summary.namaKelas,
    examId: validation.summary.examId,
    tokenUsed: validation.summary.tokenUsed,
    exportedAt: validation.summary.exportedAt,
    totalQuestions: validation.summary.totalQuestions,
    answeredCount: validation.summary.answeredCount,
    totalAnswerEntries: validation.summary.totalAnswerEntries,
    checksumStatus: validation.checksumStatus,
    integrityChecksum: validation.summary.integrityChecksum
  };
}
