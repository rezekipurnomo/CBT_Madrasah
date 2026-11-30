import React, { useState } from 'react';
import { CBTProvider, useCBT } from './context/CBTContext';
import { ThemeProvider } from './context/ThemeContext';
import { Navbar } from './components/Navbar';
import { Sidebar, NavView } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { LiveMonitoring } from './components/LiveMonitoring';
import { QuestionBankManager } from './components/QuestionBankManager';
import { KisiKisiManager } from './components/KisiKisiManager';
import { ExamManager } from './components/ExamManager';
import { MasterDataManager } from './components/MasterDataManager';
import { GradingAndAnalysis } from './components/GradingAndAnalysis';
import { PrintCenter } from './components/PrintCenter';
import { ServerLanSettings } from './components/ServerLanSettings';
import { StudentDashboard } from './components/StudentDashboard';
import { ExamRunner } from './components/ExamRunner';
import { LoginPage } from './components/LoginPage';
import { OfflineIndicator } from './components/OfflineIndicator';

const CBTAppContent: React.FC = () => {
  const { currentUser, logout } = useCBT();

  // Persistent Current View
  const [currentView, setCurrentView] = useState<NavView>(() => {
    const saved = localStorage.getItem('CBT_MADRASAH_CURRENT_VIEW');
    const validViews: NavView[] = [
      'dashboard',
      'monitoring',
      'question_bank',
      'kisi_kisi',
      'exams',
      'master_data',
      'grading',
      'print_center',
      'server_settings'
    ];
    return (validViews.includes(saved as NavView) ? (saved as NavView) : 'dashboard');
  });

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);

  // Active Exam state for Student Runner (kept in memory so reload re-verifies device lock via StudentDashboard)
  const [activeRunningExamId, setActiveRunningExamId] = useState<string | null>(null);
  const [activeRunningToken, setActiveRunningToken] = useState<string>('');

  // Sync view to localStorage
  React.useEffect(() => {
    if (currentView) {
      localStorage.setItem('CBT_MADRASAH_CURRENT_VIEW', currentView);
    }
  }, [currentView]);

  // Clear active exam state if user logs out
  React.useEffect(() => {
    if (!currentUser) {
      setActiveRunningExamId(null);
      setActiveRunningToken('');
    }
  }, [currentUser]);

  const handleStartExam = (examId: string, token: string) => {
    setActiveRunningExamId(examId);
    setActiveRunningToken(token);
  };

  const handleFinishOrExitExam = () => {
    setActiveRunningExamId(null);
    setActiveRunningToken('');
    setCurrentView('dashboard');
  };

  const handleExamCompleted = () => {
    setActiveRunningExamId(null);
    setActiveRunningToken('');
    logout();
  };

  // If no user is logged in, display the dedicated Login Page with role options & registered accounts
  if (!currentUser) {
    return (
      <>
        <LoginPage onLoginSuccess={() => setCurrentView('dashboard')} />
        <OfflineIndicator />
      </>
    );
  }

  // If a student is currently taking an exam, show the full-screen ExamRunner
  if (activeRunningExamId) {
    return (
      <ExamRunner
        examId={activeRunningExamId}
        token={activeRunningToken}
        onExit={handleFinishOrExitExam}
        onComplete={handleExamCompleted}
      />
    );
  }

  const isStudentRole = currentUser?.role === 'siswa';

  return (
    <div className="h-screen overflow-hidden bg-[var(--cbt-bg-canvas)] text-[var(--cbt-text-body)] flex flex-col antialiased transition-colors duration-200">
      {/* Top Navbar */}
      <div className="shrink-0">
        <Navbar onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} isSidebarOpen={sidebarOpen} />
      </div>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Sidebar for Admin, Super Admin, and Guru */}
        {!isStudentRole && (
          <Sidebar
            currentView={currentView}
            onSelectView={view => {
              setCurrentView(view);
              setSidebarOpen(false);
            }}
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />
        )}

        {/* Main Content Area (Independent Page Scroll) */}
        <main className="flex-1 min-w-0 h-full overflow-y-auto overscroll-contain">
          <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
            {isStudentRole ? (
              <StudentDashboard onStartExam={handleStartExam} />
            ) : (
              <>
                {currentView === 'dashboard' && (
                  <Dashboard
                    onNavigate={setCurrentView}
                    onStartExamAsStudent={handleStartExam}
                  />
                )}
                {currentView === 'monitoring' && <LiveMonitoring />}
                {currentView === 'question_bank' && (
                  <QuestionBankManager
                    onNavigateToKisiKisi={(bankId) => {
                      localStorage.setItem('CBT_MADRASAH_SELECTED_QBANK_ID', bankId);
                      setCurrentView('kisi_kisi');
                    }}
                  />
                )}
                {currentView === 'kisi_kisi' && (
                  <KisiKisiManager
                    onNavigateToBank={(bankId) => {
                      localStorage.setItem('CBT_MADRASAH_SELECTED_QBANK_ID', bankId);
                      setCurrentView('question_bank');
                    }}
                  />
                )}
                {currentView === 'exams' && <ExamManager />}
                {currentView === 'master_data' && <MasterDataManager />}
                {currentView === 'grading' && <GradingAndAnalysis />}
                {currentView === 'print_center' && <PrintCenter />}
                {currentView === 'server_settings' && <ServerLanSettings />}
              </>
            )}
          </div>
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <CBTProvider>
        <CBTAppContent />
      </CBTProvider>
    </ThemeProvider>
  );
}
