export type UserRole = 'super_admin' | 'admin' | 'teacher' | 'student' | 'proctor';

export interface UserPermissions {
  canManageUsers: boolean;
  canManageAcademicYears: boolean;
  canManageClasses: boolean;
  canManageStudents: boolean;
  canManageTeachers: boolean;
  canManageSubjects: boolean;
  canManageStudyTopics: boolean;
  canManageQuestionBank: boolean;
  canCreateExams: boolean;
  canProctorExams: boolean;
  canViewReports: boolean;
  canExportData: boolean;
  canImportData: boolean;
  canBackupRestore: boolean;
  canViewAuditLogs: boolean;
  canManageMoodle: boolean;
}

export type TeacherApprovalStatus = 'approved' | 'pending_approval' | 'rejected';

export interface User {
  id: string;
  username: string;
  password?: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  isSuperAdmin?: boolean;
  status: 'active' | 'locked';
  emailVerified?: boolean;
  verifiedAt?: string;
  approvalStatus?: TeacherApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  registrationSource?: 'system_seed' | 'admin_created' | 'self_registered';
  subject?: string;
  homeroomClassName?: string;
  firebaseUid?: string;
  avatar?: string;
  createdAt: string;
  lastLogin?: string;
  permissions: UserPermissions;
  // Specific entity references
  teacherId?: string;
  studentId?: string;
}

export interface AcademicYear {
  id: string;
  code: string; // e.g., "2025-2026"
  name: string; // e.g., "Năm học 2025 - 2026"
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  semesters: {
    id: string;
    name: string; // "Học kỳ I", "Học kỳ II"
    startDate: string;
    endDate: string;
    isCurrent: boolean;
  }[];
}

export type SchoolCampus = 'Điểm chính' | 'Phân hiệu';

export type CollectiveRankingScope = 'school' | 'by_grade' | 'by_campus';

export interface SchoolClass {
  id: string;
  name: string; // e.g., "12A1", "11B2"
  grade: number; // 10, 11, 12
  campus?: SchoolCampus; // Điểm chính hoặc Phân hiệu (mặc định: Điểm chính)
  academicYearId: string;
  homeroomTeacherId?: string;
  homeroomTeacherName?: string;
  room?: string;
  studentCount: number;
  lockedStudentCount?: number; // Sĩ số thực tế được chốt làm mẫu số cố định trong kỳ thi
  isLocked?: boolean; // Khóa danh sách lớp - không cho sửa đổi danh sách học sinh khi đã chốt
}

export interface Student {
  id: string;
  studentCode: string; // e.g., "HS2026-001"
  fullName: string;
  classId: string;
  className: string;
  gender: 'Nam' | 'Nữ';
  dateOfBirth: string;
  email: string;
  phone: string;
  parentPhone?: string;
  address?: string;
  status: 'active' | 'suspended' | 'graduated';
  totalPoints: number;
  examCount: number;
  rank: number;
}

export interface Teacher {
  id: string;
  teacherCode: string; // e.g., "GV-001"
  fullName: string;
  gender: 'Nam' | 'Nữ';
  subject: string; // "Toán học", "Ngữ văn", "Vật lý", "Tin học", "Tiếng Anh"...
  email: string;
  phone: string;
  isHomeroom: boolean;
  homeroomClassId?: string;
  assignedClasses: string[];
  status: 'active' | 'leave';
}

export interface SubjectItem {
  id: string;
  code: string;
  name: string;
  department?: string;
  description?: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

export type QuestionDifficulty = 'easy' | 'medium' | 'hard' | 'expert';
export type QuestionType = 'single' | 'multiple' | 'true_false' | 'fill_blank' | 'short_essay';

export interface Question {
  id: string;
  code: string;
  subject: string;
  grade: number;
  topic: string; // Chuyên đề
  difficulty: QuestionDifficulty;
  type: QuestionType;
  content: string; // Hỗ trợ công thức / markdown
  options?: string[]; // Cho single / multiple
  correctAnswers: string[]; // Danh sách đáp án đúng (index 0,1,2,3 hoặc từ khóa)
  explanation?: string;
  points: number;
  tags?: string[];
  createdAt: string;
  createdBy: string;
}

export interface ExamSecuritySettings {
  requireWebcam: boolean;
  requireFullscreen: boolean;
  maxTabViolations: number;
  blockCopyPaste: boolean;
  watermarkEnabled: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  autoSubmitOnViolationLimit: boolean;
  lockBrowserBack: boolean;
  allowReviewAfterSubmit: boolean;
}

export type ExamStatus = 'draft' | 'scheduled' | 'ongoing' | 'completed' | 'cancelled';

export interface ExamRoomStudentSummary {
  id: string;
  studentCode: string;
  fullName: string;
  classId: string;
  className: string;
  grade: number;
}

export interface ExamRoom {
  id: string;
  examId: string;
  roomNumber: number;
  name: string;
  grade: number;
  studentIds: string[];
  studentCodes: string[];
  roster?: ExamRoomStudentSummary[];
  proctorIds: string[]; // Matches Teacher.id, User.id, and/or lowercase email/username
  proctorNames: string[];
  capacity: number;
  updatedAt?: string;
}

export interface Exam {
  id: string;
  code: string;
  title: string;
  description: string;
  subject: string;
  grade: number;
  academicYearId: string;
  durationMinutes: number;
  totalPoints: number;
  passingScore: number;
  startTime: string;
  endTime: string;
  status: ExamStatus;
  securitySettings: ExamSecuritySettings;
  questionIds: string[];
  assignedClassIds: string[]; // Các lớp được phép dự thi
  rooms?: ExamRoom[]; // Danh sách phòng thi được chia theo khối (~24 HS/phòng)
  createdBy: string;
  createdAt: string;
  isResultsLocked?: boolean; // Khóa kết quả sau khi kết thúc hội thi
  resultsLockedAt?: string;
  resultsLockedBy?: string;
  isResultsPublished?: boolean; // Ban tổ chức đã công bố đáp án/điểm/bảng xếp hạng chính thức chưa
  resultsPublishedAt?: string;
}

export interface ViolationEvent {
  id: string;
  timestamp: string;
  type: 'tab_switch' | 'fullscreen_exit' | 'copy_paste_attempt' | 'devtools_attempt' | 'face_not_detected' | 'multiple_faces' | 'keyboard_shortcut';
  detail: string;
  severity: 'low' | 'medium' | 'high';
}

export interface ExamAttempt {
  id: string;
  examId: string;
  examTitle: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  className: string;
  roomId?: string;
  roomName?: string;
  startTime: string;
  submitTime?: string;
  status: 'in_progress' | 'submitted' | 'disqualified' | 'timeout';
  score: number;
  totalScore: number;
  passed: boolean;
  answers: Record<string, string | string[]>;
  violations: ViolationEvent[];
  proctorNotes?: string;
  gradedBy?: string;
  feedback?: string;
  webcamSnapshotUrl?: string;
}

export type AuditAction = 
  | 'CREATE' 
  | 'UPDATE' 
  | 'DELETE' 
  | 'LOGIN' 
  | 'LOGOUT' 
  | 'IMPORT' 
  | 'EXPORT' 
  | 'SECURITY_VIOLATION' 
  | 'BACKUP' 
  | 'RESTORE' 
  | 'SUBMIT_EXAM' 
  | 'DISQUALIFY';

export type AuditModule = 
  | 'USER' 
  | 'EXAM' 
  | 'QUESTION_BANK' 
  | 'CLASS' 
  | 'STUDENT' 
  | 'TEACHER' 
  | 'SUBJECT'
  | 'ACADEMIC_YEAR' 
  | 'TOPIC'
  | 'SYSTEM' 
  | 'PROCTORING';

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: AuditAction;
  module: AuditModule;
  description: string;
  ipAddress: string;
  status: 'SUCCESS' | 'WARNING' | 'DANGER';
}

export type LearningMaterialType = 'youtube' | 'website' | 'document' | 'video';

export interface LearningMaterial {
  id: string;
  title: string;
  type: LearningMaterialType;
  url: string;
  embedUrl?: string;
  sourceName?: string;
  durationOrSize?: string;
  description?: string;
  addedAt: string;
  addedBy?: string;
}

export interface StudyTopic {
  id: string;
  title: string;
  subject: string;
  grade: number;
  description: string;
  docCount: number;
  videoCount: number;
  tags: string[];
  updatedAt: string;
  author: string;
  isPublished?: boolean;
  materials?: LearningMaterial[];
}

export interface ClassRanking {
  classId: string;
  className: string;
  grade: number;
  studentCount: number;
  examsCompleted: number;
  averageScore: number;
  participationRate: number; // Percentage
  totalCompetitionPoints: number;
  rank: number;
  badge: 'flag' | 'star' | 'trophy' | 'none';
}

export interface MoodleSyncConfig {
  enabled: boolean;
  serverUrl: string;
  apiToken: string;
  syncCourses: boolean;
  syncQuizzes: boolean;
  syncGrades: boolean;
  lastSyncTime?: string;
  status: 'connected' | 'disconnected' | 'syncing' | 'error';
}

export type TieBreakerCriterion =
  | 'theoretical_avg'
  | 'participation_rate'
  | 'avg_individual_rank'
  | 'avg_completion_time';

export interface BonusBracket {
  id: string;
  minRate: number;
  maxRate: number;
  includeMax: boolean;
  points: number;
  label: string;
}

export interface PrizeConfig {
  rank: 1 | 2 | 3;
  title: string;
  count: number;
  rewardValue: string;
}

export interface RankingRuleConfig {
  enableClassRanking?: boolean; // Tùy chọn có/không xếp hạng theo tập thể lớp (mặc định: true)
  collectiveRankingScope?: CollectiveRankingScope; // Toàn trường | Theo Khối | Theo Điểm trường
  minParticipationRate: number; // Default: 75 (strictly > 75% unless minParticipationStrictGreater is false)
  minParticipationStrictGreater: boolean;
  theoreticalMaxScale: number; // Default: 100 (so composite max = 100 + 10 = 110)
  bonusBrackets: BonusBracket[];
  tieBreakerOrder: TieBreakerCriterion[];
  prizes: PrizeConfig[];
}

export interface IndividualRankEntry {
  rank: number;
  studentId: string;
  studentCode: string;
  studentName: string;
  classId?: string;
  className: string;
  validExamCount: number;
  totalRawScore: number;
  totalPossibleScore: number;
  convertedScore100: number; // Điểm quy đổi bình quân trên thang 100
  totalDurationSeconds: number;
  avgDurationSeconds: number;
}

export interface ClassRankResult {
  classId: string;
  className: string;
  grade: number;
  campus?: SchoolCampus;
  homeroomTeacherName?: string;
  fixedStudentCount: number; // Sĩ số chốt (mẫu số cố định)
  validParticipantCount: number; // Số HS có bài thi hợp lệ
  participationRate: number; // %
  isEligible: boolean;
  ineligibleReason?: string;
  totalClassScore: number; // Tổng điểm quy đổi (hoặc tổng điểm bài thi) của các HS hợp lệ trong lớp
  theoreticalAverageScore: number; // Điểm lý thuyết bình quân (thang 100)
  participationBonus: number; // Điểm thưởng tỷ lệ tham gia (0..10)
  compositeScore: number; // Điểm tổng hợp = Điểm LT bình quân + Điểm thưởng (max 110)
  averageIndividualRank: number; // Thứ hạng bình quân cá nhân toàn cuộc thi
  averageCompletionSeconds: number; // Thời gian làm bài bình quân (giây)
  rank: number | null; // Hạng chính thức theo phạm vi xếp hạng được cấu hình
  schoolRank?: number | null; // Hạng toàn trường
  gradeRank?: number | null; // Hạng trong khối
  campusRank?: number | null; // Hạng trong điểm trường
  rankingScopeLabel?: string; // 'Toàn trường' | 'Khối 12' | 'Điểm chính' | 'Phân hiệu'
  awardTitle?: string | null;
  awardValue?: string | null;
  tieBreakNote?: string;
}

export interface PublishedRankingSnapshot {
  id: string;
  title: string;
  examIds: string[];
  examTitles: string[];
  publishedAt: string;
  publishedBy: string;
  rulesSnapshot: RankingRuleConfig;
  individualRankings: IndividualRankEntry[];
  classRankings: ClassRankResult[];
  isActive: boolean;
}

export type PrintPaperSize = 'a4_landscape' | 'a5_landscape' | 'a4_portrait';

export interface AgencyPrintConfig {
  parentAgency: string;
  schoolName: string;
  locationName: string;
  defaultSignerTitle: string;
  defaultSignerName: string;
  scoreSlipDocPrefix: string;
  certificateDocPrefix: string;
}


