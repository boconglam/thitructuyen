import React, { useEffect, useState } from 'react';
import {
  Shield,
  Calendar,
  School,
  GraduationCap,
  Briefcase,
  FileSpreadsheet,
  Database,
  History,
  Cable,
  FileText,
  HelpCircle,
  BarChart3,
  Radio,
  BookOpen,
  Library,
  Lock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { UserPermissions } from '../../types';
import { AccountManagement } from './AccountManagement';
import { AcademicYearManagement } from './AcademicYearManagement';
import { ClassManagement } from './ClassManagement';
import { StudentManagement } from './StudentManagement';
import { TeacherManagement } from './TeacherManagement';
import { SubjectManagement } from './SubjectManagement';
import { ExcelImportView } from './ExcelImportView';
import { BackupRestoreView } from './BackupRestoreView';
import { AuditLogsView } from './AuditLogsView';
import { MoodleSyncView } from './MoodleSyncView';
import { ExamManagement } from '../teacher/ExamManagement';
import { QuestionBankManagement } from '../teacher/QuestionBankManagement';
import { LiveProctorMonitor } from '../teacher/LiveProctorMonitor';
import { StudyTopicManagement } from '../teacher/StudyTopicManagement';
import { ReportsAndAnalytics } from '../reports/ReportsAndAnalytics';

export type AdminTab =
  | 'accounts'
  | 'academicYears'
  | 'classes'
  | 'students'
  | 'teachers'
  | 'subjects'
  | 'studyTopics'
  | 'exams'
  | 'questions'
  | 'liveMonitoring'
  | 'reports'
  | 'excelImport'
  | 'backup'
  | 'auditLogs'
  | 'moodle';

interface AdminDashboardProps {
  requestedTab?: AdminTab;
  onTabHandled?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  requestedTab,
  onTabHandled,
}) => {
  const { isSuperAdminUser, hasPermission } = useApp();

  const allTabs: Array<{
    id: AdminTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    perm: keyof UserPermissions;
  }> = [
    { id: 'accounts', label: 'Tài khoản & Phân quyền', icon: Shield, perm: 'canManageUsers' },
    { id: 'academicYears', label: 'Năm học & Học kỳ', icon: Calendar, perm: 'canManageAcademicYears' },
    { id: 'classes', label: 'Danh sách Lớp (Khóa/Mở)', icon: School, perm: 'canManageClasses' },
    { id: 'students', label: 'Quản lý Học sinh & Mã duy nhất', icon: GraduationCap, perm: 'canManageStudents' },
    { id: 'teachers', label: 'Quản lý Giáo viên', icon: Briefcase, perm: 'canManageTeachers' },
    { id: 'subjects', label: 'Quản lý Môn học', icon: BookOpen, perm: 'canManageSubjects' },
    { id: 'studyTopics', label: 'Chuyên đề & Học liệu', icon: Library, perm: 'canManageStudyTopics' },
    { id: 'exams', label: 'Quản lý Đề thi & Mã đề', icon: FileText, perm: 'canCreateExams' },
    { id: 'questions', label: 'Ngân hàng Câu hỏi', icon: HelpCircle, perm: 'canManageQuestionBank' },
    { id: 'liveMonitoring', label: 'Theo dõi Trực tiếp (Live)', icon: Radio, perm: 'canProctorExams' },
    { id: 'reports', label: 'Kết quả, Xếp hạng & Khóa kết quả', icon: BarChart3, perm: 'canViewReports' },
    { id: 'excelImport', label: 'Nhập dữ liệu Excel', icon: FileSpreadsheet, perm: 'canImportData' },
    { id: 'backup', label: 'Sao lưu & Khôi phục', icon: Database, perm: 'canBackupRestore' },
    { id: 'auditLogs', label: 'Lịch sử thao tác', icon: History, perm: 'canViewAuditLogs' },
    { id: 'moodle', label: 'Kết nối Moodle', icon: Cable, perm: 'canManageMoodle' },
  ];

  const tabs = allTabs.filter((t) => isSuperAdminUser || hasPermission(t.perm));
  const [activeTab, setActiveTab] = useState<AdminTab>(tabs[0]?.id || 'accounts');

  useEffect(() => {
    if (requestedTab && tabs.some((t) => t.id === requestedTab)) {
      setActiveTab(requestedTab);
      onTabHandled?.();
    } else if (requestedTab) {
      onTabHandled?.();
    }
  }, [requestedTab]);

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [tabs.map((t) => t.id).join(',')]);

  if (tabs.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2 shadow-xs">
        <Lock className="w-8 h-8 text-amber-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-800">Chưa được cấp quyền chức năng</h3>
        <p className="text-xs text-slate-500">
          Tài khoản của bạn hiện chưa được Super Admin cấp quyền truy cập phân hệ nào. Vui lòng liên hệ Super Admin.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Admin horizontal tab bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-1.5 shadow-xs overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Render active module */}
      {activeTab === 'accounts' && <AccountManagement />}
      {activeTab === 'academicYears' && <AcademicYearManagement />}
      {activeTab === 'classes' && <ClassManagement />}
      {activeTab === 'students' && <StudentManagement />}
      {activeTab === 'teachers' && <TeacherManagement />}
      {activeTab === 'subjects' && <SubjectManagement />}
      {activeTab === 'studyTopics' && <StudyTopicManagement />}
      {activeTab === 'exams' && <ExamManagement />}
      {activeTab === 'questions' && <QuestionBankManagement />}
      {activeTab === 'liveMonitoring' && <LiveProctorMonitor />}
      {activeTab === 'reports' && <ReportsAndAnalytics />}
      {activeTab === 'excelImport' && <ExcelImportView />}
      {activeTab === 'backup' && <BackupRestoreView />}
      {activeTab === 'auditLogs' && <AuditLogsView />}
      {activeTab === 'moodle' && <MoodleSyncView />}
    </div>
  );
};
