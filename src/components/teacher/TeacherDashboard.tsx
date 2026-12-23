import React, { useEffect, useState } from 'react';
import {
  HelpCircle,
  FileText,
  Radio,
  BarChart3,
  School,
  Library,
  GraduationCap,
  Briefcase,
  BookOpen,
  Calendar,
  FileSpreadsheet,
  Database,
  History,
  Cable,
  Shield,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { UserPermissions } from '../../types';
import { QuestionBankManagement } from './QuestionBankManagement';
import { ExamManagement } from './ExamManagement';
import { LiveProctorMonitor } from './LiveProctorMonitor';
import { ReportsAndAnalytics } from '../reports/ReportsAndAnalytics';
import { HomeroomClassManagement } from './HomeroomClassManagement';
import { StudyTopicManagement } from './StudyTopicManagement';
import { AccountManagement } from '../admin/AccountManagement';
import { AcademicYearManagement } from '../admin/AcademicYearManagement';
import { ClassManagement } from '../admin/ClassManagement';
import { StudentManagement } from '../admin/StudentManagement';
import { TeacherManagement } from '../admin/TeacherManagement';
import { SubjectManagement } from '../admin/SubjectManagement';
import { ExcelImportView } from '../admin/ExcelImportView';
import { BackupRestoreView } from '../admin/BackupRestoreView';
import { AuditLogsView } from '../admin/AuditLogsView';
import { MoodleSyncView } from '../admin/MoodleSyncView';

type TeacherTab =
  | 'homeroom'
  | 'exams'
  | 'questions'
  | 'studyTopics'
  | 'proctor'
  | 'reports'
  | 'classes'
  | 'students'
  | 'teachers'
  | 'subjects'
  | 'academicYears'
  | 'excelImport'
  | 'backup'
  | 'auditLogs'
  | 'moodle'
  | 'accounts';

export const TeacherDashboard: React.FC = () => {
  const { hasPermission } = useApp();

  const allTabs: Array<{
    id: TeacherTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    allowed: boolean;
    perm?: keyof UserPermissions;
  }> = [
    { id: 'homeroom', label: 'Quản trị Lớp chủ nhiệm & Báo cáo lớp', icon: School, allowed: true },
    { id: 'exams', label: 'Quản lý Cuộc thi & Đề thi', icon: FileText, allowed: hasPermission('canCreateExams') },
    { id: 'questions', label: 'Ngân hàng Câu hỏi', icon: HelpCircle, allowed: hasPermission('canManageQuestionBank') },
    { id: 'studyTopics', label: 'Chuyên đề & Học liệu', icon: Library, allowed: hasPermission('canManageStudyTopics') },
    { id: 'proctor', label: 'Phòng Giám thị Trực tiếp', icon: Radio, allowed: hasPermission('canProctorExams') },
    { id: 'reports', label: 'Báo cáo & Phân tích toàn trường', icon: BarChart3, allowed: hasPermission('canViewReports') },
    // Extended permissions assignable by Super Admin
    { id: 'classes', label: 'Quản lý Lớp toàn trường', icon: School, allowed: hasPermission('canManageClasses') },
    { id: 'students', label: 'Quản lý Học sinh', icon: GraduationCap, allowed: hasPermission('canManageStudents') },
    { id: 'teachers', label: 'Quản lý Giáo viên', icon: Briefcase, allowed: hasPermission('canManageTeachers') },
    { id: 'subjects', label: 'Quản lý Môn học', icon: BookOpen, allowed: hasPermission('canManageSubjects') },
    { id: 'academicYears', label: 'Năm học & Học kỳ', icon: Calendar, allowed: hasPermission('canManageAcademicYears') },
    { id: 'excelImport', label: 'Nhập dữ liệu Excel', icon: FileSpreadsheet, allowed: hasPermission('canImportData') },
    { id: 'backup', label: 'Sao lưu & Khôi phục', icon: Database, allowed: hasPermission('canBackupRestore') },
    { id: 'auditLogs', label: 'Lịch sử thao tác', icon: History, allowed: hasPermission('canViewAuditLogs') },
    { id: 'moodle', label: 'Kết nối Moodle', icon: Cable, allowed: hasPermission('canManageMoodle') },
    { id: 'accounts', label: 'Tài khoản người dùng', icon: Shield, allowed: hasPermission('canManageUsers') },
  ];

  const tabs = allTabs.filter((t) => t.allowed);
  const [activeTab, setActiveTab] = useState<TeacherTab>(tabs[0]?.id || 'homeroom');

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [tabs.map((t) => t.id).join(',')]);

  return (
    <div className="space-y-6">
      {/* Teacher sub-navigation bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-1.5 shadow-xs overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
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

      {activeTab === 'homeroom' && <HomeroomClassManagement />}
      {activeTab === 'exams' && <ExamManagement />}
      {activeTab === 'questions' && <QuestionBankManagement />}
      {activeTab === 'studyTopics' && <StudyTopicManagement />}
      {activeTab === 'proctor' && <LiveProctorMonitor />}
      {activeTab === 'reports' && <ReportsAndAnalytics />}
      {activeTab === 'classes' && <ClassManagement />}
      {activeTab === 'students' && <StudentManagement />}
      {activeTab === 'teachers' && <TeacherManagement />}
      {activeTab === 'subjects' && <SubjectManagement />}
      {activeTab === 'academicYears' && <AcademicYearManagement />}
      {activeTab === 'excelImport' && <ExcelImportView />}
      {activeTab === 'backup' && <BackupRestoreView />}
      {activeTab === 'auditLogs' && <AuditLogsView />}
      {activeTab === 'moodle' && <MoodleSyncView />}
      {activeTab === 'accounts' && <AccountManagement />}
    </div>
  );
};
