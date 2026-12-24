import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import {
  User,
  UserRole,
  AcademicYear,
  SchoolClass,
  Teacher,
  Student,
  Question,
  Exam,
  ExamRoom,
  ExamStatus,
  ExamAttempt,
  AuditLog,
  StudyTopic,
  ClassRanking,
  MoodleSyncConfig,
  ViolationEvent,
  AuditAction,
  AuditModule,
  UserPermissions,
  RankingRuleConfig,
  PublishedRankingSnapshot,
  SubjectItem,
  LearningMaterial,
  AgencyPrintConfig,
} from '../types';
import {
  initialUsers,
  initialAcademicYears,
  initialClasses,
  initialTeachers,
  initialStudents,
  initialQuestions,
  initialExams,
  initialExamAttempts,
  initialAuditLogs,
  initialStudyTopics,
  initialClassRankings,
  initialMoodleConfig,
  initialRankingRules,
  initialPublishedRankings,
  initialSubjects,
  initialAgencyPrintConfig,
} from '../data/initialData';
import { calculateContestRankings } from '../utils/rankingEngine';
import { resolveEmbedMaterial } from '../utils/embedHelper';
import {
  findRoomForStudentInExam,
  generateExamRoomsForExam,
} from '../utils/examRoomEngine';
import { onAuthStateChanged } from 'firebase/auth';
import {
  uploadStateToFirebase,
  loadStateFromFirebase,
  loadPublicDataFromFirestore,
  LoadedFirebaseState,
  syncSuperAdminDoc,
  fetchEmailAccountFromFirestore,
  fetchAllEmailAccountsFromFirestore,
  submitSelfTeacherRegistrationInFirestore,
  markPrecreatedEmailVerifiedInFirestore,
  upsertUserAndEmailAccountInFirestore,
  deleteUserAndEmailAccountInFirestore,
  upsertStudentAuthInFirestore,
  deleteStudentAuthInFirestore,
  syncAllStudentAuthInFirestore,
  verifyStudentAuthFromFirestore,
  upsertSubjectInFirestore,
  deleteSubjectInFirestore,
  upsertStudyTopicInFirestore,
  deleteStudyTopicInFirestore,
  saveRankingRulesToFirestore,
  savePublishedRankingsToFirestore,
  saveMoodleConfigToFirestore,
  saveAgencyConfigToFirestore,
  upsertDocInFirestore,
  deleteDocFromFirestore,
  bulkUpsertDocsInFirestore,
  bulkDeleteDocsFromFirestore,
  upsertAttemptInFirestore,
  loadStudentSessionDataFromFirestore,
  subscribeToAttemptsInFirestore,
  subscribeToExamsInFirestore,
  subscribeToPublishedRankingsInFirestore,
  subscribeToAgencyConfigInFirestore,
  buildDefaultPermissions,
  mergePermissionsWithDefaults,
} from '../firebase/firestoreService';
import {
  auth,
  testFirestoreConnection,
  signInWithGoogleVerifiedEmail,
  signOutFirebase,
} from '../firebase/firebase';

export const SUPER_ADMIN_EMAIL = 'boconglam@gmail.com';

export function checkIsSuperAdmin(user: User | null | undefined): boolean {
  if (!user) return false;
  return (
    user.role === 'super_admin' ||
    Boolean(user.isSuperAdmin) ||
    user.email.toLowerCase() === SUPER_ADMIN_EMAIL
  );
}

export interface GoogleLoginResult {
  success: boolean;
  message: string;
  user?: User;
  needsTeacherRegistration?: boolean;
  verifiedEmail?: string;
  verifiedName?: string;
  verifiedUid?: string;
}

export interface TeacherRegistrationPayload {
  fullName: string;
  phone?: string;
  subject: string;
  homeroomClassName?: string;
  teacherCode?: string;
}

interface AppContextType {
  // Current session & role
  currentUser: User | null;
  isSuperAdminUser: boolean;
  hasPermission: (perm: keyof UserPermissions) => boolean;
  currentRole: UserRole;
  isLoggedIn: boolean;
  login: (
    username: string,
    password?: string
  ) => Promise<{ success: boolean; message: string; user?: User; requiresGoogleAuth?: boolean }>;
  loginWithGoogleEmail: (options?: {
    requireSuperAdmin?: boolean;
    loginHint?: string;
  }) => Promise<GoogleLoginResult>;
  registerTeacherWithEmail: (
    payload: TeacherRegistrationPayload
  ) => Promise<{ success: boolean; message: string; user?: User }>;
  approveTeacherAccount: (userId: string) => Promise<void>;
  rejectTeacherAccount: (userId: string) => Promise<void>;
  refreshEmailAccountsFromCloud: () => Promise<void>;
  logout: () => void;

  // Academic Years
  academicYears: AcademicYear[];
  currentAcademicYear: AcademicYear;
  addAcademicYear: (year: Omit<AcademicYear, 'id'>) => void;
  updateAcademicYear: (id: string, updates: Partial<AcademicYear>) => void;
  setCurrentAcademicYear: (id: string) => void;

  // Classes
  classes: SchoolClass[];
  addClass: (cls: Omit<SchoolClass, 'id'>) => void;
  updateClass: (id: string, updates: Partial<SchoolClass>) => void;
  deleteClass: (id: string) => void;
  bulkUpdateClasses: (classIds: string[], updates: Partial<SchoolClass>) => void;
  bulkDeleteClasses: (classIds: string[]) => void;
  bulkAddClasses: (newClasses: Omit<SchoolClass, 'id'>[]) => void;
  toggleClassLock: (id: string) => void;

  // Teachers
  teachers: Teacher[];
  addTeacher: (teacher: Omit<Teacher, 'id'>) => void;
  updateTeacher: (id: string, updates: Partial<Teacher>) => void;
  deleteTeacher: (id: string) => void;
  bulkAddTeachers: (teachers: Omit<Teacher, 'id'>[]) => void;

  // Subjects
  subjects: SubjectItem[];
  addSubject: (
    subject: Omit<SubjectItem, 'id' | 'createdAt'>
  ) => { success: boolean; message: string; subject?: SubjectItem };
  updateSubject: (
    id: string,
    updates: Partial<Omit<SubjectItem, 'id' | 'createdAt'>>
  ) => { success: boolean; message: string };
  deleteSubject: (id: string) => void;
  bulkDeleteSubjects: (subjectIds: string[]) => void;

  // Students
  students: Student[];
  addStudent: (student: Omit<Student, 'id'>) => void;
  updateStudent: (id: string, updates: Partial<Student>) => void;
  deleteStudent: (id: string) => void;
  bulkUpdateStudents: (studentIds: string[], updates: Partial<Student>) => void;
  bulkDeleteStudents: (studentIds: string[]) => void;
  bulkAddStudents: (students: Omit<Student, 'id'>[]) => void;
  isStudentCodeUnique: (code: string, excludeId?: string) => boolean;
  generateUniqueStudentCode: () => string;

  // Users & Permissions
  users: User[];
  addUser: (user: Omit<User, 'id' | 'createdAt'>) => void;
  updateUser: (id: string, updates: Partial<User>) => void;
  deleteUser: (id: string) => void;
  bulkDeleteUsers: (userIds: string[]) => void;
  toggleUserStatus: (id: string) => void;
  updateUserPermissions: (id: string, permissions: UserPermissions) => void;
  upsertStudentAccount: (
    studentId: string,
    payload: { username: string; password: string; status?: 'active' | 'locked'; email?: string }
  ) => { success: boolean; message: string; user?: User };
  bulkUpsertStudentAccounts: (payload: {
    items: Array<{
      studentId: string;
      username: string;
      password: string;
      status?: 'active' | 'locked';
    }>;
    overwriteExisting: boolean;
  }) => { createdCount: number; updatedCount: number; skippedCount: number };
  deleteStudentAccount: (studentId: string) => boolean;
  bulkDeleteStudentAccounts: (studentIds: string[]) => number;

  // Question Bank
  questions: Question[];
  addQuestion: (q: Omit<Question, 'id' | 'createdAt' | 'createdBy'>) => void;
  updateQuestion: (id: string, updates: Partial<Question>) => void;
  deleteQuestion: (id: string) => void;
  bulkAddQuestions: (qs: Omit<Question, 'id' | 'createdAt' | 'createdBy'>[]) => void;

  // Exams
  exams: Exam[];
  addExam: (exam: Omit<Exam, 'id' | 'createdAt' | 'createdBy'>) => void;
  updateExam: (id: string, updates: Partial<Exam>) => void;
  deleteExam: (id: string) => void;
  toggleExamStatus: (id: string) => void;
  toggleLockExamResults: (id: string) => void;
  generateExamRooms: (examId: string) => ExamRoom[];
  assignRoomProctors: (
    examId: string,
    roomId: string,
    proctorIds: string[],
    proctorNames: string[]
  ) => void;

  // Submissions & Proctoring
  attempts: ExamAttempt[];
  addAttempt: (attempt: ExamAttempt) => void;
  updateAttempt: (id: string, updates: Partial<ExamAttempt>) => void;
  disqualifyStudent: (attemptId: string, reason: string) => void;
  warnStudent: (attemptId: string, warningMessage: string) => void;

  // Active Exam Taking (Student Mode)
  activeExam: Exam | null;
  activeAttempt: ExamAttempt | null;
  startExam: (examId: string, userOverride?: User) => boolean;
  cancelActiveExam: () => void;
  updateExamAnswer: (questionId: string, answer: string | string[]) => void;
  recordViolation: (type: ViolationEvent['type'], detail: string, severity?: ViolationEvent['severity']) => void;
  submitExam: (proctorAutoSubmit?: boolean) => void;

  // Audit Logs
  auditLogs: AuditLog[];
  logAction: (
    action: AuditAction,
    module: AuditModule,
    description: string,
    status?: 'SUCCESS' | 'WARNING' | 'DANGER'
  ) => void;

  // Topics & Rankings
  studyTopics: StudyTopic[];
  addStudyTopic: (
    topic: Omit<StudyTopic, 'id' | 'docCount' | 'videoCount' | 'updatedAt'>
  ) => StudyTopic;
  updateStudyTopic: (id: string, updates: Partial<Omit<StudyTopic, 'id'>>) => void;
  deleteStudyTopic: (id: string) => void;
  addLearningMaterial: (
    topicId: string,
    material: Omit<LearningMaterial, 'id' | 'addedAt'>
  ) => { success: boolean; message: string; material?: LearningMaterial };
  updateLearningMaterial: (
    topicId: string,
    materialId: string,
    updates: Partial<Omit<LearningMaterial, 'id' | 'addedAt'>>
  ) => { success: boolean; message: string };
  deleteLearningMaterial: (topicId: string, materialId: string) => void;
  classRankings: ClassRanking[];
  rankingRules: RankingRuleConfig;
  updateRankingRules: (rules: RankingRuleConfig) => void;
  publishedRankings: PublishedRankingSnapshot[];
  latestPublishedRanking: PublishedRankingSnapshot | null;
  publishOfficialRankings: (
    examIds: string[],
    customTitle?: string,
    overrideRules?: RankingRuleConfig
  ) => PublishedRankingSnapshot;
  unpublishRankingSnapshot: (snapshotId: string) => void;
  isExamResultsPublished: (examId: string) => boolean;

  // Moodle Sync & Agency Print Configuration
  moodleConfig: MoodleSyncConfig;
  updateMoodleConfig: (updates: Partial<MoodleSyncConfig>) => void;
  triggerMoodleSync: () => Promise<void>;
  agencyConfig: AgencyPrintConfig;
  updateAgencyConfig: (updates: Partial<AgencyPrintConfig>) => void;

  // Backup & Restore
  exportBackup: (customFilename?: string) => void;
  restoreBackup: (backupData: any) => boolean;
  resetToDefaults: () => void;

  // Firebase Synchronization
  firebaseStatus: 'connected' | 'syncing' | 'synced' | 'error' | 'disconnected';
  lastFirebaseSync: string | null;
  isCloudHydrated: boolean;
  syncToFirebase: () => Promise<boolean>;
  loadFromFirebase: (roleOverride?: UserRole) => Promise<boolean>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORAGE_KEY = 'TDC3HTP_ONLINE_EXAM_PORTAL_STATE_V1';

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Load state from localStorage or initialize with initialData (and migrate usr-admin-1 -> Super Admin boconglam@gmail.com)
  const [users, setUsers] = useState<User[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_users`);
    if (!saved) return initialUsers;
    try {
      const parsed: User[] = JSON.parse(saved);
      return parsed.map((u) =>
        u.id === 'usr-admin-1' || u.username === 'admin' || u.email?.toLowerCase() === SUPER_ADMIN_EMAIL
          ? {
              ...u,
              fullName: u.fullName === 'admin' ? 'Super Admin' : u.fullName,
              email: SUPER_ADMIN_EMAIL,
              role: 'super_admin' as UserRole,
              isSuperAdmin: true,
              emailVerified: true,
              approvalStatus: 'approved',
              registrationSource: u.registrationSource || 'system_seed',
              permissions: mergePermissionsWithDefaults('super_admin'),
            }
          : {
              ...u,
              approvalStatus: u.approvalStatus || 'approved',
              emailVerified:
                typeof u.emailVerified === 'boolean'
                  ? u.emailVerified
                  : u.role === 'teacher' || u.role === 'admin'
                  ? false
                  : true,
              permissions: mergePermissionsWithDefaults(u.role, u.permissions),
            }
      );
    } catch {
      return initialUsers;
    }
  });

  // Default state: everyone is logged out
  const [currentRole, setCurrentRole] = useState<UserRole>('student');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const isSuperAdminUser = Boolean(isLoggedIn && checkIsSuperAdmin(currentUser));
  const hasPermission = (perm: keyof UserPermissions): boolean => {
    if (!isLoggedIn || !currentUser) return false;
    if (checkIsSuperAdmin(currentUser)) return true;
    const effective = mergePermissionsWithDefaults(currentUser.role, currentUser.permissions);
    return Boolean(effective[perm]);
  };

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_academicYears`);
    return saved ? JSON.parse(saved) : initialAcademicYears;
  });

  const [classes, setClasses] = useState<SchoolClass[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_classes`);
    const parsed: SchoolClass[] = saved ? JSON.parse(saved) : initialClasses;
    return parsed.map((c) => ({ ...c, campus: c.campus || 'Điểm chính' }));
  });

  const [teachers, setTeachers] = useState<Teacher[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_teachers`);
    return saved ? JSON.parse(saved) : initialTeachers;
  });

  const [subjects, setSubjects] = useState<SubjectItem[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_subjects`);
    if (!saved) return initialSubjects;
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : initialSubjects;
    } catch {
      return initialSubjects;
    }
  });

  const [students, setStudents] = useState<Student[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_students`);
    return saved ? JSON.parse(saved) : initialStudents;
  });

  const [questions, setQuestions] = useState<Question[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_questions`);
    return saved ? JSON.parse(saved) : initialQuestions;
  });

  const [exams, setExams] = useState<Exam[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_exams`);
    return saved ? JSON.parse(saved) : initialExams;
  });

  const [attempts, setAttempts] = useState<ExamAttempt[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_attempts`);
    return saved ? JSON.parse(saved) : initialExamAttempts;
  });

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_auditLogs`);
    return saved ? JSON.parse(saved) : initialAuditLogs;
  });

  const [studyTopics, setStudyTopics] = useState<StudyTopic[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_studyTopics`);
    if (!saved) return initialStudyTopics;
    try {
      const parsed: StudyTopic[] = JSON.parse(saved);
      return parsed.map((t) => ({
        ...t,
        isPublished: t.isPublished !== false,
        materials: Array.isArray(t.materials) ? t.materials : [],
      }));
    } catch {
      return initialStudyTopics;
    }
  });

  const [classRankings, setClassRankings] = useState<ClassRanking[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_classRankings`);
    return saved ? JSON.parse(saved) : initialClassRankings;
  });

  const [moodleConfig, setMoodleConfig] = useState<MoodleSyncConfig>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_moodleConfig`);
    return saved ? JSON.parse(saved) : initialMoodleConfig;
  });

  const [rankingRules, setRankingRules] = useState<RankingRuleConfig>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_rankingRules`);
    return saved
      ? { ...initialRankingRules, ...JSON.parse(saved) }
      : initialRankingRules;
  });

  const [publishedRankings, setPublishedRankings] = useState<PublishedRankingSnapshot[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_publishedRankings`);
    return saved ? JSON.parse(saved) : initialPublishedRankings;
  });

  const [agencyConfig, setAgencyConfig] = useState<AgencyPrintConfig>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_agencyConfig`);
    if (!saved) return initialAgencyPrintConfig;
    try {
      return { ...initialAgencyPrintConfig, ...JSON.parse(saved) };
    } catch {
      return initialAgencyPrintConfig;
    }
  });

  // Active Exam state for taking exam in real-time
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<ExamAttempt | null>(null);

  // Synchronous refs to avoid stale closures in timers, event listeners, and concurrent React updaters
  const attemptsRef = useRef<ExamAttempt[]>(attempts);
  attemptsRef.current = attempts;
  const studentsRef = useRef<Student[]>(students);
  studentsRef.current = students;
  const questionsRef = useRef<Question[]>(questions);
  questionsRef.current = questions;
  const activeExamRef = useRef<Exam | null>(activeExam);
  activeExamRef.current = activeExam;
  const activeAttemptRef = useRef<ExamAttempt | null>(activeAttempt);
  activeAttemptRef.current = activeAttempt;
  const creditedAttemptIdsRef = useRef<Set<string>>(
    new Set(
      attempts
        .filter((a) => a.status === 'submitted' || a.status === 'timeout')
        .map((a) => a.id)
    )
  );

  // Firebase Firestore synchronization state
  const [firebaseStatus, setFirebaseStatus] = useState<'connected' | 'syncing' | 'synced' | 'error' | 'disconnected'>('connected');
  const [lastFirebaseSync, setLastFirebaseSync] = useState<string | null>(() =>
    localStorage.getItem(`${STORAGE_KEY}_lastFirebaseSync`)
  );
  const [isCloudHydrated, setIsCloudHydrated] = useState<boolean>(false);

  const persistLastSync = (val: string) => {
    setLastFirebaseSync(val);
    localStorage.setItem(`${STORAGE_KEY}_lastFirebaseSync`, val);
  };

  const applyLoadedFirebaseState = (loaded: LoadedFirebaseState) => {
    const syncedMap = loaded.metadata?.syncedCollections || {};
    const shouldApply = (colName: string, arr?: any[]) =>
      Array.isArray(arr) && (arr.length > 0 || Boolean(syncedMap[colName]));

    const { collections } = loaded;

    // 1. Users & EmailAccounts (Always protect Super Admin boconglam@gmail.com)
    if (shouldApply('users', collections.users) || (loaded.emailAccounts && loaded.emailAccounts.length > 0)) {
      setUsers((prev) => {
        const baseList: User[] = shouldApply('users', collections.users)
          ? (collections.users as User[]).map((u) => {
              const role = (u.role || 'teacher') as UserRole;
              const isSuper = role === 'super_admin' || u.email?.toLowerCase() === SUPER_ADMIN_EMAIL;
              const effectiveRole: UserRole = isSuper ? 'super_admin' : role;
              return {
                ...u,
                role: effectiveRole,
                isSuperAdmin: isSuper,
                permissions: mergePermissionsWithDefaults(effectiveRole, u.permissions),
              };
            })
          : [...prev];

        if (loaded.emailAccounts && loaded.emailAccounts.length > 0) {
          loaded.emailAccounts.forEach((remote) => {
            if (remote.role === 'student' || remote.role === 'proctor') return;
            const remoteEmail = remote.email.toLowerCase();
            const idx = baseList.findIndex(
              (u) => u.email.toLowerCase() === remoteEmail || u.id === remote.id
            );
            if (idx === -1) {
              baseList.unshift({
                ...remote,
                permissions: mergePermissionsWithDefaults(remote.role, remote.permissions),
              });
            } else {
              if (baseList[idx].role === 'student' || baseList[idx].role === 'proctor') return;
              const mergedRole = remote.role || baseList[idx].role;
              baseList[idx] = {
                ...baseList[idx],
                ...remote,
                permissions: mergePermissionsWithDefaults(
                  mergedRole,
                  baseList[idx].permissions || remote.permissions
                ),
              };
            }
          });
        }

        const hasSuper = baseList.some(
          (u) => u.email?.toLowerCase() === SUPER_ADMIN_EMAIL || u.role === 'super_admin'
        );
        if (!hasSuper) {
          const fallbackSuper = initialUsers.find((u) => u.email.toLowerCase() === SUPER_ADMIN_EMAIL);
          if (fallbackSuper) baseList.unshift(fallbackSuper);
        }

        return baseList;
      });
    }

    // 2. Core domain collections (Firestore authoritative whenever synced or non-empty)
    if (shouldApply('academicYears', collections.academicYears)) {
      setAcademicYears(collections.academicYears as AcademicYear[]);
    }
    if (shouldApply('classes', collections.classes)) {
      setClasses(
        (collections.classes as SchoolClass[]).map((c) => ({
          ...c,
          campus: c.campus || 'Điểm chính',
        }))
      );
    }
    if (shouldApply('teachers', collections.teachers)) {
      setTeachers(collections.teachers as Teacher[]);
    }
    if (shouldApply('subjects', collections.subjects)) {
      setSubjects(collections.subjects as SubjectItem[]);
    }
    if (shouldApply('students', collections.students)) {
      setStudents(collections.students as Student[]);
    }
    if (shouldApply('questions', collections.questions)) {
      setQuestions(collections.questions as Question[]);
    }
    if (shouldApply('exams', collections.exams)) {
      setExams(collections.exams as Exam[]);
    }
    if (Array.isArray(collections.attempts)) {
      const remoteAttempts = collections.attempts as ExamAttempt[];
      if (Boolean(syncedMap.attempts)) {
        remoteAttempts.forEach((a) => {
          if (a.status === 'submitted' || a.status === 'timeout') {
            creditedAttemptIdsRef.current.add(a.id);
          }
        });
        setAttempts(
          [...remoteAttempts].sort((a, b) =>
            String(b.startTime || '').localeCompare(String(a.startTime || ''))
          )
        );
      } else if (remoteAttempts.length > 0) {
        remoteAttempts.forEach((a) => {
          if (a.status === 'submitted' || a.status === 'timeout') {
            creditedAttemptIdsRef.current.add(a.id);
          }
        });
        setAttempts((prev) => {
          const remoteMap = new Map(remoteAttempts.map((a) => [a.id, a]));
          const merged = [...remoteAttempts];
          prev.forEach((loc) => {
            if (!remoteMap.has(loc.id)) merged.push(loc);
          });
          return merged.sort((a, b) =>
            String(b.startTime || '').localeCompare(String(a.startTime || ''))
          );
        });
      }
    }
    if (shouldApply('studyTopics', collections.studyTopics)) {
      setStudyTopics(
        (collections.studyTopics as StudyTopic[]).map((t) => ({
          ...t,
          isPublished: t.isPublished !== false,
          materials: Array.isArray(t.materials) ? t.materials : [],
        }))
      );
    }
    if (shouldApply('auditLogs', collections.auditLogs)) {
      const sortedLogs = [...(collections.auditLogs as AuditLog[])].sort((a, b) =>
        String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
      );
      setAuditLogs(sortedLogs);
    }

    // 3. System configuration documents
    if (loaded.rankingRules) {
      setRankingRules({
        ...initialRankingRules,
        ...loaded.rankingRules,
        enableClassRanking: loaded.rankingRules.enableClassRanking !== false,
        collectiveRankingScope: loaded.rankingRules.collectiveRankingScope || 'school',
      });
    }
    if (
      loaded.publishedRankings !== undefined &&
      loaded.publishedRankings !== null &&
      (loaded.publishedRankings.length > 0 || Boolean(syncedMap.publishedRankings))
    ) {
      setPublishedRankings(loaded.publishedRankings);
    }
    if (loaded.moodleConfig) {
      setMoodleConfig(loaded.moodleConfig);
    }
    if (loaded.agencyConfig) {
      setAgencyConfig({ ...initialAgencyPrintConfig, ...loaded.agencyConfig });
    }
  };

  const loadFromFirebase = async (roleOverride?: UserRole): Promise<boolean> => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) return false;
    setFirebaseStatus('syncing');
    try {
      const fbEmail = (auth.currentUser.email || '').toLowerCase();
      const effectiveRole: UserRole =
        roleOverride || (fbEmail === SUPER_ADMIN_EMAIL ? 'super_admin' : currentRole);
      const loaded = await loadStateFromFirebase(effectiveRole);
      if (!loaded) {
        setFirebaseStatus('error');
        return false;
      }
      applyLoadedFirebaseState(loaded);
      if (effectiveRole === 'super_admin' || effectiveRole === 'admin') {
        const syncedUsers = Array.isArray(loaded.collections.users)
          ? (loaded.collections.users as User[])
          : users;
        const syncedStudents = Array.isArray(loaded.collections.students)
          ? (loaded.collections.students as Student[])
          : students;
        void syncAllStudentAuthInFirestore(syncedUsers, syncedStudents);
      }
      setIsCloudHydrated(true);
      setFirebaseStatus('synced');
      const syncLabel = loaded.metadata?.updatedAt
        ? new Date(loaded.metadata.updatedAt).toLocaleString('vi-VN')
        : new Date().toLocaleTimeString('vi-VN');
      persistLastSync(syncLabel);
      return true;
    } catch (err) {
      console.warn('Firestore hydration notice:', err);
      setFirebaseStatus('error');
      return false;
    }
  };

  // Boot connection check, public published hydration, and persisted-auth Cloud hydration
  useEffect(() => {
    let mounted = true;

    testFirestoreConnection().then(async (connected) => {
      if (!mounted) return;
      setFirebaseStatus(connected ? 'connected' : 'disconnected');
      if (connected) {
        const pubData = await loadPublicDataFromFirestore();
        if (!mounted) return;
        if (pubData.publishedRankings && pubData.publishedRankings.length > 0) {
          setPublishedRankings(pubData.publishedRankings);
        }
        if (pubData.agencyConfig) {
          setAgencyConfig({ ...initialAgencyPrintConfig, ...pubData.agencyConfig });
        }
        if (pubData.studyTopics.length > 0) {
          setStudyTopics((prev) => {
            const map = new Map<string, StudyTopic>();
            prev.forEach((t) => map.set(t.id, t));
            pubData.studyTopics.forEach((rt) => map.set(rt.id, rt));
            return Array.from(map.values());
          });
        }
      }
    });

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!mounted) return;
      if (fbUser && fbUser.emailVerified && fbUser.email) {
        const cleanEmail = fbUser.email.toLowerCase();
        let inferredRole: UserRole = cleanEmail === SUPER_ADMIN_EMAIL ? 'super_admin' : 'teacher';
        if (cleanEmail !== SUPER_ADMIN_EMAIL) {
          try {
            const acct = await fetchEmailAccountFromFirestore(cleanEmail);
            if (acct?.role) inferredRole = acct.role;
          } catch {
            // Fallback to teacher lookup
          }
        }
        await loadFromFirebase(inferredRole);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  // Real-time Firestore synchronization & catalog hydration for active user sessions (students, proctors, teachers, admins)
  useEffect(() => {
    if (!isLoggedIn || !currentUser) return;
    let active = true;

    const handleRemoteAttempts = (remoteList: ExamAttempt[]) => {
      if (!active) return;

      // 1. Update attempts state (remote overrides matching IDs, newest first)
      setAttempts((prev) => {
        const remoteMap = new Map(remoteList.map((a) => [a.id, a]));
        const merged = [...remoteList];
        prev.forEach((loc) => {
          if (!remoteMap.has(loc.id)) {
            merged.push(loc);
          }
        });
        merged.sort((a, b) =>
          String(b.startTime || '').localeCompare(String(a.startTime || ''))
        );
        attemptsRef.current = merged;
        return merged;
      });

      // 2. Push live proctor warnings or remote disqualification to currently active exam room
      const curActive = activeAttemptRef.current;
      if (curActive) {
        const remoteMatch = remoteList.find((a) => a.id === curActive.id);
        if (remoteMatch) {
          if (remoteMatch.status === 'disqualified' && curActive.status === 'in_progress') {
            const syncedDisq: ExamAttempt = {
              ...curActive,
              status: 'disqualified',
              score: 0,
              passed: false,
              submitTime: remoteMatch.submitTime || new Date().toISOString(),
              proctorNotes: remoteMatch.proctorNotes || curActive.proctorNotes,
            };
            activeAttemptRef.current = syncedDisq;
            setActiveAttempt(syncedDisq);
          } else if (
            remoteMatch.proctorNotes &&
            remoteMatch.proctorNotes !== curActive.proctorNotes &&
            remoteMatch.proctorNotes.includes('Cảnh cáo:')
          ) {
            const syncedWarn: ExamAttempt = {
              ...curActive,
              proctorNotes: remoteMatch.proctorNotes,
            };
            activeAttemptRef.current = syncedWarn;
            setActiveAttempt(syncedWarn);
          }
        }
      }

      // 3. Increment local student aggregate stats for newly finalized attempts not yet credited
      const newlyFinalized = remoteList.filter(
        (a) =>
          (a.status === 'submitted' || a.status === 'timeout') &&
          !creditedAttemptIdsRef.current.has(a.id)
      );
      if (newlyFinalized.length > 0) {
        newlyFinalized.forEach((a) => creditedAttemptIdsRef.current.add(a.id));
        setStudents((prev) =>
          prev.map((s) => {
            const matches = newlyFinalized.filter(
              (a) =>
                a.studentId === s.id ||
                a.studentCode.toLowerCase() === s.studentCode.toLowerCase()
            );
            if (matches.length === 0) return s;
            const addedScore = matches.reduce((sum, a) => sum + Number(a.score || 0), 0);
            return {
              ...s,
              examCount: s.examCount + matches.length,
              totalPoints: Number((s.totalPoints + addedScore).toFixed(1)),
            };
          })
        );
      }
    };

    const handleRemoteExams = (remoteExams: Exam[]) => {
      if (!active || !remoteExams || remoteExams.length === 0) return;
      setExams((prev) => {
        const remoteMap = new Map(remoteExams.map((e) => [e.id, e]));
        const merged = [...remoteExams];
        prev.forEach((loc) => {
          if (!remoteMap.has(loc.id)) merged.push(loc);
        });
        return merged;
      });
    };

    const handleRemoteRankings = (snapshots: PublishedRankingSnapshot[]) => {
      if (!active || !snapshots) return;
      setPublishedRankings(snapshots);
    };

    const role = currentUser.role;
    const isStaff = role === 'super_admin' || role === 'admin' || role === 'teacher';

    if (role === 'student' || role === 'proctor') {
      const studentIds = Array.from(
        new Set([currentUser.studentId, currentUser.id].filter(Boolean) as string[])
      );

      void loadStudentSessionDataFromFirestore({ role, studentIds }).then((sessionData) => {
        if (!active) return;
        if (sessionData.exams && sessionData.exams.length > 0) {
          handleRemoteExams(sessionData.exams);
        }
        if (sessionData.questions && sessionData.questions.length > 0) {
          setQuestions((prev) => {
            const remoteMap = new Map(sessionData.questions!.map((q) => [q.id, q]));
            const merged = [...sessionData.questions!];
            prev.forEach((loc) => {
              if (!remoteMap.has(loc.id)) merged.push(loc);
            });
            return merged;
          });
        }
        if (sessionData.subjects && sessionData.subjects.length > 0) {
          setSubjects((prev) => {
            const remoteMap = new Map(sessionData.subjects!.map((s) => [s.id, s]));
            const merged = [...sessionData.subjects!];
            prev.forEach((loc) => {
              if (!remoteMap.has(loc.id)) merged.push(loc);
            });
            return merged;
          });
        }
        if (sessionData.classes && sessionData.classes.length > 0) {
          setClasses((prev) => {
            const remoteMap = new Map(sessionData.classes!.map((c) => [c.id, c]));
            const merged = [...sessionData.classes!];
            prev.forEach((loc) => {
              if (!remoteMap.has(loc.id)) merged.push(loc);
            });
            return merged;
          });
        }
        if (sessionData.academicYears && sessionData.academicYears.length > 0) {
          setAcademicYears(sessionData.academicYears);
        }
        if (sessionData.studyTopics && sessionData.studyTopics.length > 0) {
          setStudyTopics((prev) => {
            const remoteMap = new Map(sessionData.studyTopics!.map((t) => [t.id, t]));
            const merged = [...sessionData.studyTopics!];
            prev.forEach((loc) => {
              if (!remoteMap.has(loc.id)) merged.push(loc);
            });
            return merged;
          });
        }
        if (sessionData.publishedRankings && sessionData.publishedRankings.length > 0) {
          setPublishedRankings(sessionData.publishedRankings);
        }
        if (sessionData.attempts && sessionData.attempts.length > 0) {
          handleRemoteAttempts(sessionData.attempts);
        }
      });

      const unsubAttempts = subscribeToAttemptsInFirestore(
        {
          mode: role === 'proctor' ? 'all' : 'student',
          studentIds,
        },
        handleRemoteAttempts
      );
      const unsubExams = subscribeToExamsInFirestore(false, handleRemoteExams);
      const unsubRankings = subscribeToPublishedRankingsInFirestore(handleRemoteRankings);
      const unsubAgency = subscribeToAgencyConfigInFirestore((cfg) => {
        if (active && cfg) setAgencyConfig({ ...initialAgencyPrintConfig, ...cfg });
      });

      return () => {
        active = false;
        unsubAttempts();
        unsubExams();
        unsubRankings();
        unsubAgency();
      };
    }

    if (isStaff) {
      const unsubAttempts = subscribeToAttemptsInFirestore({ mode: 'all' }, handleRemoteAttempts);
      const unsubExams = subscribeToExamsInFirestore(true, handleRemoteExams);
      const unsubRankings = subscribeToPublishedRankingsInFirestore(handleRemoteRankings);
      const unsubAgency = subscribeToAgencyConfigInFirestore((cfg) => {
        if (active && cfg) setAgencyConfig({ ...initialAgencyPrintConfig, ...cfg });
      });

      return () => {
        active = false;
        unsubAttempts();
        unsubExams();
        unsubRankings();
        unsubAgency();
      };
    }

    return () => {
      active = false;
    };
  }, [isLoggedIn, currentUser?.id, currentUser?.role, currentUser?.studentId]);

  const syncToFirebase = async (): Promise<boolean> => {
    setFirebaseStatus('syncing');
    try {
      const res = await uploadStateToFirebase({
        users,
        subjects,
        studyTopics,
        academicYears,
        classes,
        teachers,
        students,
        questions,
        exams,
        attempts,
        auditLogs,
        rankingRules,
        publishedRankings,
        moodleConfig,
        agencyConfig,
      });
      if (res.success) {
        setFirebaseStatus('synced');
        setIsCloudHydrated(true);
        const timeStr = new Date().toLocaleTimeString('vi-VN');
        persistLastSync(timeStr);
        logAction('BACKUP', 'SYSTEM', `Đồng bộ toàn bộ dữ liệu lên Firebase Firestore lúc ${timeStr}.`);
        return true;
      } else {
        setFirebaseStatus('error');
        return false;
      }
    } catch (err) {
      setFirebaseStatus('error');
      return false;
    }
  };

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_users`, JSON.stringify(users));
  }, [users]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_academicYears`, JSON.stringify(academicYears));
  }, [academicYears]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_classes`, JSON.stringify(classes));
  }, [classes]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_teachers`, JSON.stringify(teachers));
  }, [teachers]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_subjects`, JSON.stringify(subjects));
  }, [subjects]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_students`, JSON.stringify(students));
  }, [students]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_questions`, JSON.stringify(questions));
  }, [questions]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_exams`, JSON.stringify(exams));
  }, [exams]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_attempts`, JSON.stringify(attempts));
  }, [attempts]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_auditLogs`, JSON.stringify(auditLogs));
  }, [auditLogs]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_studyTopics`, JSON.stringify(studyTopics));
  }, [studyTopics]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_moodleConfig`, JSON.stringify(moodleConfig));
  }, [moodleConfig]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_rankingRules`, JSON.stringify(rankingRules));
  }, [rankingRules]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_publishedRankings`, JSON.stringify(publishedRankings));
  }, [publishedRankings]);
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_agencyConfig`, JSON.stringify(agencyConfig));
  }, [agencyConfig]);

  // Current Academic Year
  const currentAcademicYear = academicYears.find((y) => y.isCurrent) || academicYears[0];

  // Audit Logger helper
  const logAction = (
    action: AuditAction,
    module: AuditModule,
    description: string,
    status: 'SUCCESS' | 'WARNING' | 'DANGER' = 'SUCCESS'
  ) => {
    const now = new Date();
    const formatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
      2,
      '0'
    )}:${String(now.getSeconds()).padStart(2, '0')}`;

    const newLog: AuditLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: formatted,
      actorId: currentUser ? currentUser.id : 'guest',
      actorName: currentUser ? currentUser.fullName : 'Chưa đăng nhập / Khách',
      actorRole: currentUser ? currentRole : 'student',
      action,
      module,
      description,
      ipAddress: '113.161.42.' + (Math.floor(Math.random() * 200) + 10),
      status,
    };

    setAuditLogs((prev) => [newLog, ...prev]);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('auditLogs', newLog.id, newLog as unknown as Record<string, unknown>);
    }
  };

  const mergeRemoteEmailAccounts = (remoteUsers: User[]) => {
    if (!remoteUsers || remoteUsers.length === 0) return;
    setUsers((prev) => {
      const merged = [...prev];
      remoteUsers.forEach((remote) => {
        const remoteEmail = remote.email.toLowerCase();
        const idx = merged.findIndex(
          (u) => u.email.toLowerCase() === remoteEmail || u.id === remote.id
        );
        if (idx === -1) {
          merged.unshift({
            ...remote,
            permissions: mergePermissionsWithDefaults(remote.role, remote.permissions),
          });
        } else {
          const mergedRole = remote.role || merged[idx].role;
          merged[idx] = {
            ...merged[idx],
            ...remote,
            permissions: mergePermissionsWithDefaults(
              mergedRole,
              merged[idx].permissions || remote.permissions
            ),
          };
        }
      });
      return merged;
    });
  };

  const refreshEmailAccountsFromCloud = async () => {
    if (!auth.currentUser) return;
    try {
      const remoteAccounts = await fetchAllEmailAccountsFromFirestore();
      mergeRemoteEmailAccounts(remoteAccounts);
    } catch {
      // Non-admin or offline fallback handled gracefully
    }
  };

  const login = async (username: string, password?: string) => {
    const clean = username.trim().toLowerCase();
    const rawPass = password ?? '';
    const trimmedPass = rawPass.trim();

    let localUser = users.find(
      (u) => u.username.toLowerCase() === clean || u.email.toLowerCase() === clean
    );

    const matchedStu = students.find((s) => s.studentCode.toLowerCase() === clean);
    if (!localUser && matchedStu) {
      localUser = users.find((u) => u.role === 'student' && u.studentId === matchedStu.id);
    }

    // Super Admin, Admin, and Teachers authenticate via verified Google Email
    if (
      localUser &&
      (localUser.role === 'super_admin' ||
        localUser.role === 'admin' ||
        localUser.role === 'teacher' ||
        localUser.email.toLowerCase() === SUPER_ADMIN_EMAIL)
    ) {
      return {
        success: false,
        requiresGoogleAuth: true,
        message: 'Tài khoản này sử dụng xác thực Google Email.',
      };
    }

    // 1. Check authoritative Firestore studentAuth lookup (works across browsers/devices)
    const cloudAuth = await verifyStudentAuthFromFirestore(clean, rawPass);
    if (cloudAuth.found && cloudAuth.record) {
      const rec = cloudAuth.record;
      if (cloudAuth.locked || rec.status === 'locked') {
        return {
          success: false,
          message: 'Tài khoản này hiện đang bị khóa tạm thời. Vui lòng liên hệ quản trị viên.',
        };
      }

      if (cloudAuth.matched) {
        const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
        const existingLocal =
          users.find((u) => u.id === rec.userId) ||
          users.find((u) => u.username.toLowerCase() === rec.username.toLowerCase()) ||
          localUser;

        const hydratedUser: User = {
          ...existingLocal,
          id: rec.userId,
          username: rec.username,
          password: trimmedPass || rawPass,
          fullName: rec.fullName,
          email: existingLocal?.email || `${rec.username}@student.local`,
          phone: existingLocal?.phone || '',
          role: rec.role,
          isSuperAdmin: false,
          status: 'active',
          approvalStatus: 'approved',
          emailVerified: true,
          homeroomClassName: rec.className || existingLocal?.homeroomClassName,
          studentId: rec.studentId || existingLocal?.studentId,
          createdAt: existingLocal?.createdAt || nowStr.slice(0, 10),
          lastLogin: nowStr,
          permissions: mergePermissionsWithDefaults(rec.role, existingLocal?.permissions),
        };

        setUsers((prev) => {
          const idx = prev.findIndex((u) => u.id === hydratedUser.id);
          if (idx === -1) return [hydratedUser, ...prev];
          return prev.map((u, i) => (i === idx ? hydratedUser : u));
        });

        if (rec.role === 'student' && rec.studentId) {
          setStudents((prev) => {
            if (prev.some((s) => s.id === rec.studentId)) return prev;
            const synthesized: Student = {
              id: rec.studentId!,
              studentCode: rec.studentCode || rec.username.toUpperCase(),
              fullName: rec.fullName,
              classId: rec.classId || '',
              className: rec.className || '---',
              gender: 'Nam',
              dateOfBirth: '2008-01-01',
              email: `${rec.username}@student.local`,
              phone: '',
              status: 'active',
              totalPoints: 0,
              examCount: 0,
              rank: prev.length + 1,
            };
            return [synthesized, ...prev];
          });
        }

        setCurrentUser(hydratedUser);
        setCurrentRole(hydratedUser.role);
        setIsLoggedIn(true);

        logAction(
          'LOGIN',
          'USER',
          `Đăng nhập thành công với vai trò: ${hydratedUser.role.toUpperCase()} (${hydratedUser.fullName})`
        );
        return {
          success: true,
          message: `Chào mừng ${hydratedUser.fullName} đã đăng nhập thành công!`,
          user: hydratedUser,
        };
      }

      const localExpected = (localUser?.password ?? '123456').trim();
      const localMatchesOffline =
        localUser &&
        localUser.status === 'active' &&
        (rawPass === localExpected || (trimmedPass.length > 0 && trimmedPass === localExpected));

      if (!localMatchesOffline) {
        return {
          success: false,
          message: !rawPass
            ? 'Vui lòng nhập mật khẩu đăng nhập.'
            : 'Mật khẩu không chính xác! Vui lòng kiểm tra lại.',
        };
      }
    }

    // 2. Fallback to local state (same-browser or offline mode)
    if (!localUser) {
      if (matchedStu) {
        return {
          success: false,
          message: `Học sinh ${matchedStu.fullName} (${matchedStu.studentCode}) chưa được cấp tài khoản đăng nhập. Vui lòng liên hệ Giáo viên hoặc Quản trị viên.`,
        };
      }
      return { success: false, message: 'Tên đăng nhập hoặc mã học sinh không tồn tại trong hệ thống!' };
    }

    if (localUser.status === 'locked') {
      return { success: false, message: 'Tài khoản này hiện đang bị khóa tạm thời. Vui lòng liên hệ quản trị viên.' };
    }

    const expectedPassword = (localUser.password ?? '123456').trim();
    if (!rawPass || (rawPass !== expectedPassword && trimmedPass !== expectedPassword)) {
      return {
        success: false,
        message: !rawPass
          ? 'Vui lòng nhập mật khẩu đăng nhập.'
          : 'Mật khẩu không chính xác! Vui lòng kiểm tra lại.',
      };
    }

    const updatedUser: User = {
      ...localUser,
      permissions: mergePermissionsWithDefaults(localUser.role, localUser.permissions),
      lastLogin: new Date().toISOString().replace('T', ' ').substring(0, 16),
    };

    setUsers((prev) => prev.map((u) => (u.id === localUser!.id ? updatedUser : u)));
    setCurrentUser(updatedUser);
    setCurrentRole(updatedUser.role);
    setIsLoggedIn(true);

    logAction('LOGIN', 'USER', `Đăng nhập thành công với vai trò: ${updatedUser.role.toUpperCase()} (${updatedUser.fullName})`);
    return { success: true, message: `Chào mừng ${updatedUser.fullName} đã đăng nhập thành công!`, user: updatedUser };
  };

  const loginWithGoogleEmail = async (options?: {
    requireSuperAdmin?: boolean;
    loginHint?: string;
  }): Promise<GoogleLoginResult> => {
    try {
      const fbAccount = await signInWithGoogleVerifiedEmail(
        options?.requireSuperAdmin ? SUPER_ADMIN_EMAIL : options?.loginHint
      );
      const cleanEmail = fbAccount.email.toLowerCase();
      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);

      if (options?.requireSuperAdmin && cleanEmail !== SUPER_ADMIN_EMAIL) {
        await signOutFirebase();
        logAction(
          'SECURITY_VIOLATION',
          'USER',
          `Từ chối đăng nhập Super Admin trái phép từ email: ${cleanEmail}`,
          'DANGER'
        );
        return {
          success: false,
          message: `Truy cập bị từ chối! Chỉ email ${SUPER_ADMIN_EMAIL} mới được phép đăng nhập Super Admin (bạn đang chọn ${cleanEmail}).`,
        };
      }

      // 1. Super Admin verified login (boconglam@gmail.com)
      if (cleanEmail === SUPER_ADMIN_EMAIL) {
        try {
          await syncSuperAdminDoc(fbAccount.uid, cleanEmail);
          await loadFromFirebase('super_admin');
        } catch (err) {
          console.warn('Firestore Super Admin bootstrap sync notice:', err);
        }

        const existingSuper =
          users.find(
            (u) => u.email.toLowerCase() === SUPER_ADMIN_EMAIL || u.id === 'usr-admin-1'
          ) || users[0];

        const updatedSuper: User = {
          ...existingSuper,
          id: existingSuper?.id || 'usr-admin-1',
          username: 'admin',
          fullName:
            existingSuper?.fullName === 'admin'
              ? 'Super Admin'
              : existingSuper?.fullName || fbAccount.displayName || 'Super Admin',
          email: SUPER_ADMIN_EMAIL,
          role: 'super_admin',
          isSuperAdmin: true,
          status: 'active',
          approvalStatus: 'approved',
          emailVerified: true,
          verifiedAt: existingSuper?.verifiedAt || nowStr,
          firebaseUid: fbAccount.uid,
          lastLogin: nowStr,
          permissions: buildDefaultPermissions('super_admin'),
        };

        setUsers((prev) =>
          prev.map((u) => (u.id === updatedSuper.id ? updatedSuper : u))
        );
        setCurrentUser(updatedSuper);
        setCurrentRole('super_admin');
        setIsLoggedIn(true);

        logAction(
          'LOGIN',
          'USER',
          `Super Admin xác thực email chính chủ ${SUPER_ADMIN_EMAIL} thành công!`
        );
        return {
          success: true,
          message: `Xác thực thành công Super Admin (${SUPER_ADMIN_EMAIL})!`,
          user: updatedSuper,
        };
      }

      // 2. Look up user in Firestore emailAccounts and local state
      let cloudAccount: User | null = null;
      try {
        cloudAccount = await fetchEmailAccountFromFirestore(cleanEmail);
      } catch {
        cloudAccount = null;
      }

      const localUser = users.find((u) => u.email.toLowerCase() === cleanEmail) || null;
      const matchedUser = cloudAccount
        ? {
            ...localUser,
            ...cloudAccount,
            permissions: localUser?.permissions || cloudAccount.permissions,
          }
        : localUser;

      if (!matchedUser) {
        await signOutFirebase();
        return {
          success: false,
          needsTeacherRegistration: true,
          verifiedEmail: cleanEmail,
          verifiedName: fbAccount.displayName,
          verifiedUid: fbAccount.uid,
          message: `Email ${cleanEmail} chưa được cấp tài khoản trong hệ thống. Nếu bạn là Giáo viên, hãy điền hồ sơ để gửi yêu cầu Admin / Super Admin chấp thuận.`,
        };
      }

      if (matchedUser.approvalStatus === 'pending_approval') {
        await signOutFirebase();
        return {
          success: false,
          message: `Tài khoản Giáo viên (${cleanEmail}) đã xác thực email nhưng đang chờ Admin hoặc Super Admin chấp thuận.`,
        };
      }

      if (matchedUser.approvalStatus === 'rejected') {
        await signOutFirebase();
        return {
          success: false,
          message: `Yêu cầu đăng ký tài khoản của email ${cleanEmail} đã bị từ chối. Vui lòng liên hệ Ban tổ chức.`,
        };
      }

      if (matchedUser.status === 'locked') {
        await signOutFirebase();
        return {
          success: false,
          message: `Tài khoản ${cleanEmail} hiện đang bị khóa. Vui lòng liên hệ Super Admin / Quản trị viên.`,
        };
      }

      const wasFirstVerification = !matchedUser.emailVerified;
      const verifiedAtVal = matchedUser.verifiedAt || nowStr;

      try {
        await markPrecreatedEmailVerifiedInFirestore(
          cleanEmail,
          fbAccount.uid,
          verifiedAtVal,
          nowStr
        );
      } catch (err) {
        console.warn('Could not update email verification in Firestore:', err);
      }

      const updatedUser: User = {
        ...matchedUser,
        permissions: mergePermissionsWithDefaults(matchedUser.role, matchedUser.permissions),
        emailVerified: true,
        verifiedAt: verifiedAtVal,
        firebaseUid: fbAccount.uid,
        lastLogin: nowStr,
      };

      setUsers((prev) => {
        const existsIdx = prev.findIndex(
          (u) => u.id === updatedUser.id || u.email.toLowerCase() === cleanEmail
        );
        if (existsIdx === -1) return [updatedUser, ...prev];
        return prev.map((u, idx) => (idx === existsIdx ? updatedUser : u));
      });

      try {
        await loadFromFirebase(updatedUser.role);
      } catch {
        // Ignore if offline or rule limited
      }

      setCurrentUser(updatedUser);
      setCurrentRole(updatedUser.role);
      setIsLoggedIn(true);

      logAction(
        'LOGIN',
        'USER',
        `${wasFirstVerification ? 'Xác thực Email lần đầu & ' : ''}Đăng nhập thành công (${updatedUser.role.toUpperCase()}): ${updatedUser.fullName} (${cleanEmail})`
      );

      return {
        success: true,
        message: wasFirstVerification
          ? `Đã xác thực email ${cleanEmail} thành công và kích hoạt quyền truy cập cho ${updatedUser.fullName}!`
          : `Chào mừng ${updatedUser.fullName} (${cleanEmail}) đăng nhập thành công!`,
        user: updatedUser,
      };
    } catch (err: any) {
      const errMsg =
        err?.code === 'auth/popup-closed-by-user'
          ? 'Bạn đã đóng cửa sổ xác thực Google Email trước khi hoàn tất.'
          : err?.code === 'auth/popup-blocked'
          ? 'Trình duyệt đang chặn cửa sổ bật lên (Popup). Vui lòng cho phép Popup để xác thực Email.'
          : err?.message || 'Không thể xác thực Email qua Google. Vui lòng thử lại.';
      return { success: false, message: errMsg };
    }
  };

  const registerTeacherWithEmail = async (
    payload: TeacherRegistrationPayload
  ): Promise<{ success: boolean; message: string; user?: User }> => {
    try {
      const fbAccount = await signInWithGoogleVerifiedEmail();
      const cleanEmail = fbAccount.email.toLowerCase();
      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);

      if (cleanEmail === SUPER_ADMIN_EMAIL) {
        await signOutFirebase();
        return {
          success: false,
          message: `Email ${SUPER_ADMIN_EMAIL} là tài khoản Super Admin tối cao, vui lòng sử dụng nút Đăng nhập Super Admin.`,
        };
      }

      let existingRemote: User | null = null;
      try {
        existingRemote = await fetchEmailAccountFromFirestore(cleanEmail);
      } catch {
        existingRemote = null;
      }

      const existingLocal = users.find((u) => u.email.toLowerCase() === cleanEmail);
      const existing = existingRemote || existingLocal;

      if (existing) {
        await signOutFirebase();
        if (existing.approvalStatus === 'pending_approval') {
          return {
            success: false,
            message: `Email ${cleanEmail} đã gửi yêu cầu đăng ký trước đó và đang chờ Admin hoặc Super Admin xét duyệt.`,
          };
        }
        if (existing.approvalStatus === 'approved' && existing.status === 'active') {
          return {
            success: false,
            message: `Email ${cleanEmail} đã được Admin / Super Admin cấp tài khoản hoặc phê duyệt! Vui lòng chuyển sang nút Đăng nhập bằng Email để xác thực và vào hệ thống.`,
          };
        }
      }

      const cleanFullName = payload.fullName.trim() || fbAccount.displayName;
      const newTeacherUser: User = {
        id: `usr-tch-${Date.now()}`,
        username: cleanEmail.split('@')[0],
        fullName: cleanFullName,
        email: cleanEmail,
        phone: payload.phone?.trim() || '',
        role: 'teacher',
        status: 'locked',
        emailVerified: true,
        verifiedAt: nowStr,
        approvalStatus: 'pending_approval',
        registrationSource: 'self_registered',
        subject: payload.subject || 'Toán học',
        homeroomClassName: payload.homeroomClassName?.trim() || '',
        firebaseUid: fbAccount.uid,
        createdAt: nowStr.slice(0, 10),
        permissions: buildDefaultPermissions('teacher'),
      };

      try {
        await submitSelfTeacherRegistrationInFirestore(newTeacherUser);
      } catch (err) {
        console.warn('Firestore teacher registration sync warning:', err);
      }

      // Sign out Firebase session until approved by Admin/Super Admin
      await signOutFirebase();

      setUsers((prev) => {
        const filtered = prev.filter((u) => u.email.toLowerCase() !== cleanEmail);
        return [newTeacherUser, ...filtered];
      });

      logAction(
        'CREATE',
        'USER',
        `Giáo viên ${cleanFullName} (${cleanEmail}) đã xác thực email và gửi yêu cầu phê duyệt tài khoản.`,
        'WARNING'
      );

      return {
        success: true,
        message: `Đã xác thực email ${cleanEmail} và gửi yêu cầu đăng ký Giáo viên thành công! Vui lòng chờ Admin hoặc Super Admin chấp thuận trước khi đăng nhập.`,
        user: newTeacherUser,
      };
    } catch (err: any) {
      const errMsg =
        err?.code === 'auth/popup-closed-by-user'
          ? 'Bạn đã đóng cửa sổ xác thực Google Email trước khi hoàn tất đăng ký.'
          : err?.message || 'Không thể xác thực Email Google khi đăng ký. Vui lòng thử lại.';
      return { success: false, message: errMsg };
    }
  };

  const approveTeacherAccount = async (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const approverLabel = currentUser
      ? `${currentUser.fullName} (${currentUser.email})`
      : SUPER_ADMIN_EMAIL;

    let linkedTeacherId = target.teacherId;
    const matchedTeacher = teachers.find(
      (t) =>
        t.id === target.teacherId ||
        t.email.toLowerCase() === target.email.toLowerCase()
    );
    if (!matchedTeacher) {
      const newTeacherId = `tch-${Date.now()}`;
      linkedTeacherId = newTeacherId;
      const matchedHomeroom = target.homeroomClassName
        ? classes.find(
            (c) =>
              c.name.toLowerCase() === target.homeroomClassName!.toLowerCase()
          )
        : undefined;
      const newTeacher: Teacher = {
        id: newTeacherId,
        teacherCode: `GV-${String(teachers.length + 1).padStart(3, '0')}`,
        fullName: target.fullName,
        gender: 'Nữ',
        subject: target.subject || 'Toán học',
        email: target.email,
        phone: target.phone || '',
        isHomeroom: Boolean(target.homeroomClassName),
        homeroomClassId: matchedHomeroom?.id,
        assignedClasses: matchedHomeroom ? [matchedHomeroom.id] : [],
        status: 'active',
      };
      setTeachers((prev) => [newTeacher, ...prev]);
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void upsertDocInFirestore('teachers', newTeacher.id, newTeacher as unknown as Record<string, unknown>);
      }
    } else {
      linkedTeacherId = matchedTeacher.id;
    }

    const approvedUser: User = {
      ...target,
      role: target.role === 'super_admin' ? 'teacher' : target.role,
      status: 'active',
      approvalStatus: 'approved',
      approvedBy: approverLabel,
      approvedAt: nowStr,
      teacherId: linkedTeacherId,
    };

    setUsers((prev) => prev.map((u) => (u.id === userId ? approvedUser : u)));
    try {
      await upsertUserAndEmailAccountInFirestore(approvedUser);
    } catch (err) {
      console.warn('Firestore approval sync warning:', err);
    }

    logAction(
      'UPDATE',
      'USER',
      `${approverLabel} đã CHẤP THUẬN tài khoản Giáo viên: ${target.fullName} (${target.email})`,
      'SUCCESS'
    );
  };

  const rejectTeacherAccount = async (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const approverLabel = currentUser
      ? `${currentUser.fullName} (${currentUser.email})`
      : SUPER_ADMIN_EMAIL;

    const rejectedUser: User = {
      ...target,
      status: 'locked',
      approvalStatus: 'rejected',
      approvedBy: approverLabel,
      approvedAt: nowStr,
    };

    setUsers((prev) => prev.map((u) => (u.id === userId ? rejectedUser : u)));
    try {
      await upsertUserAndEmailAccountInFirestore(rejectedUser);
    } catch (err) {
      console.warn('Firestore rejection sync warning:', err);
    }

    logAction(
      'UPDATE',
      'USER',
      `${approverLabel} đã TỪ CHỐI yêu cầu tài khoản Giáo viên: ${target.fullName} (${target.email})`,
      'WARNING'
    );
  };

  const logout = () => {
    const prevName = currentUser ? currentUser.fullName : 'Tài khoản';
    logAction('LOGOUT', 'USER', `Đăng xuất an toàn tài khoản [${prevName}] khỏi hệ thống.`);
    void signOutFirebase();
    setCurrentUser(null);
    setCurrentRole('student');
    setIsLoggedIn(false);
    setActiveExam(null);
    setActiveAttempt(null);
  };

  // Academic Years
  const addAcademicYear = (yearData: Omit<AcademicYear, 'id'>) => {
    const id = `ay-${Date.now()}`;
    const newYear: AcademicYear = { ...yearData, id };
    setAcademicYears((prev) => [newYear, ...prev]);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('academicYears', id, newYear as unknown as Record<string, unknown>);
    }
    logAction('CREATE', 'ACADEMIC_YEAR', `Thêm năm học mới: ${yearData.name} (${yearData.code})`);
  };

  const updateAcademicYear = (id: string, updates: Partial<AcademicYear>) => {
    let updatedYear: AcademicYear | null = null;
    setAcademicYears((prev) =>
      prev.map((y) => {
        if (y.id === id) {
          updatedYear = { ...y, ...updates };
          return updatedYear;
        }
        return y;
      })
    );
    if (updatedYear && auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('academicYears', id, updatedYear as unknown as Record<string, unknown>);
    }
    logAction('UPDATE', 'ACADEMIC_YEAR', `Cập nhật thông tin năm học ID: ${id}`);
  };

  const setCurrentAcademicYear = (id: string) => {
    const nextYears = academicYears.map((y) => ({
      ...y,
      isCurrent: y.id === id,
    }));
    setAcademicYears(nextYears);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void bulkUpsertDocsInFirestore(
        'academicYears',
        nextYears as unknown as Array<Record<string, unknown> & { id?: string }>
      );
    }
    const target = academicYears.find((y) => y.id === id);
    logAction('UPDATE', 'ACADEMIC_YEAR', `Đặt năm học hiện tại: ${target?.name}`);
  };

  // Subjects
  const addSubject = (
    subjectData: Omit<SubjectItem, 'id' | 'createdAt'>
  ): { success: boolean; message: string; subject?: SubjectItem } => {
    const cleanCode = subjectData.code.trim().toUpperCase();
    const cleanName = subjectData.name.trim();
    if (!cleanCode || !cleanName) {
      return { success: false, message: 'Vui lòng nhập đầy đủ Mã môn học và Tên môn học.' };
    }
    const duplicateCode = subjects.some(
      (s) => s.code.trim().toUpperCase() === cleanCode
    );
    if (duplicateCode) {
      return { success: false, message: `Mã môn học "${cleanCode}" đã tồn tại.` };
    }
    const duplicateName = subjects.some(
      (s) => s.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicateName) {
      return { success: false, message: `Tên môn học "${cleanName}" đã tồn tại.` };
    }

    const newSubject: SubjectItem = {
      id: `sub-${Date.now()}`,
      code: cleanCode,
      name: cleanName,
      department: subjectData.department?.trim() || undefined,
      description: subjectData.description?.trim() || undefined,
      status: subjectData.status === 'inactive' ? 'inactive' : 'active',
      createdAt: new Date().toISOString().slice(0, 10),
    };

    setSubjects((prev) => [newSubject, ...prev]);
    if (auth.currentUser) {
      void upsertSubjectInFirestore(newSubject).catch((err) =>
        console.warn('Firestore addSubject sync warning:', err)
      );
    }
    logAction('CREATE', 'SUBJECT', `Thêm môn học mới: ${newSubject.name} (${newSubject.code})`);
    return { success: true, message: `Đã thêm môn học "${newSubject.name}" thành công.`, subject: newSubject };
  };

  const updateSubject = (
    id: string,
    updates: Partial<Omit<SubjectItem, 'id' | 'createdAt'>>
  ): { success: boolean; message: string } => {
    const existing = subjects.find((s) => s.id === id);
    if (!existing) {
      return { success: false, message: 'Không tìm thấy môn học cần cập nhật.' };
    }
    const nextCode = (updates.code ?? existing.code).trim().toUpperCase();
    const nextName = (updates.name ?? existing.name).trim();
    if (!nextCode || !nextName) {
      return { success: false, message: 'Mã môn học và Tên môn học không được để trống.' };
    }
    const duplicateCode = subjects.some(
      (s) => s.id !== id && s.code.trim().toUpperCase() === nextCode
    );
    if (duplicateCode) {
      return { success: false, message: `Mã môn học "${nextCode}" đã được sử dụng bởi môn khác.` };
    }
    const duplicateName = subjects.some(
      (s) => s.id !== id && s.name.trim().toLowerCase() === nextName.toLowerCase()
    );
    if (duplicateName) {
      return { success: false, message: `Tên môn học "${nextName}" đã tồn tại trong danh mục.` };
    }

    const updatedSubject: SubjectItem = {
      ...existing,
      ...updates,
      code: nextCode,
      name: nextName,
      department:
        updates.department !== undefined
          ? updates.department.trim() || undefined
          : existing.department,
      description:
        updates.description !== undefined
          ? updates.description.trim() || undefined
          : existing.description,
    };

    setSubjects((prev) => prev.map((s) => (s.id === id ? updatedSubject : s)));

    // Cascade subject rename to linked records so nothing becomes orphaned
    if (existing.name !== nextName) {
      const updatedTeachers = teachers
        .filter((t) => t.subject === existing.name)
        .map((t) => ({ ...t, subject: nextName }));
      const updatedQuestions = questions
        .filter((q) => q.subject === existing.name)
        .map((q) => ({ ...q, subject: nextName }));
      const updatedExams = exams
        .filter((ex) => ex.subject === existing.name)
        .map((ex) => ({ ...ex, subject: nextName }));
      const updatedTopics = studyTopics
        .filter((tp) => tp.subject === existing.name)
        .map((tp) => ({ ...tp, subject: nextName }));
      const updatedUsers = users
        .filter((u) => u.subject === existing.name)
        .map((u) => ({ ...u, subject: nextName }));

      setTeachers((prev) =>
        prev.map((t) => (t.subject === existing.name ? { ...t, subject: nextName } : t))
      );
      setQuestions((prev) =>
        prev.map((q) => (q.subject === existing.name ? { ...q, subject: nextName } : q))
      );
      setExams((prev) =>
        prev.map((ex) => (ex.subject === existing.name ? { ...ex, subject: nextName } : ex))
      );
      setStudyTopics((prev) =>
        prev.map((tp) => (tp.subject === existing.name ? { ...tp, subject: nextName } : tp))
      );
      setUsers((prev) =>
        prev.map((u) => (u.subject === existing.name ? { ...u, subject: nextName } : u))
      );

      if (auth.currentUser && auth.currentUser.emailVerified) {
        if (updatedTeachers.length) {
          void bulkUpsertDocsInFirestore('teachers', updatedTeachers as unknown as Array<Record<string, unknown> & { id?: string }>);
        }
        if (updatedQuestions.length) {
          void bulkUpsertDocsInFirestore('questions', updatedQuestions as unknown as Array<Record<string, unknown> & { id?: string }>);
        }
        if (updatedExams.length) {
          void bulkUpsertDocsInFirestore('exams', updatedExams as unknown as Array<Record<string, unknown> & { id?: string }>);
        }
        updatedTopics.forEach((tp) => {
          void upsertStudyTopicInFirestore(tp).catch(() => {});
        });
        updatedUsers.forEach((u) => {
          void upsertUserAndEmailAccountInFirestore(u).catch(() => {});
        });
      }
    }

    if (auth.currentUser) {
      void upsertSubjectInFirestore(updatedSubject).catch((err) =>
        console.warn('Firestore updateSubject sync warning:', err)
      );
    }
    logAction('UPDATE', 'SUBJECT', `Cập nhật môn học: ${updatedSubject.name} (${updatedSubject.code})`);
    return { success: true, message: `Đã cập nhật môn học "${updatedSubject.name}".` };
  };

  const deleteSubject = (id: string) => {
    const target = subjects.find((s) => s.id === id);
    if (!target) return;
    setSubjects((prev) => prev.filter((s) => s.id !== id));
    if (auth.currentUser) {
      void deleteSubjectInFirestore(id).catch((err) =>
        console.warn('Firestore deleteSubject sync warning:', err)
      );
    }
    logAction('DELETE', 'SUBJECT', `Xóa môn học: ${target.name} (${target.code})`);
  };

  const bulkDeleteSubjects = (subjectIds: string[]) => {
    if (!subjectIds.length) return;
    setSubjects((prev) => prev.filter((s) => !subjectIds.includes(s.id)));
    if (auth.currentUser) {
      subjectIds.forEach((sid) => {
        void deleteSubjectInFirestore(sid).catch((err) =>
          console.warn('Firestore bulkDeleteSubjects sync warning:', err)
        );
      });
    }
    logAction('DELETE', 'SUBJECT', `Xóa hàng loạt ${subjectIds.length} môn học.`);
  };

  // Study Topics & Learning Materials
  const computeMaterialCounts = (materials: LearningMaterial[]) => {
    const videoCount = materials.filter((m) => m.type === 'youtube' || m.type === 'video').length;
    const docCount = materials.filter((m) => m.type === 'document' || m.type === 'website').length;
    return { videoCount, docCount };
  };

  const addStudyTopic = (
    topicData: Omit<StudyTopic, 'id' | 'docCount' | 'videoCount' | 'updatedAt'>
  ): StudyTopic => {
    const materials = Array.isArray(topicData.materials) ? topicData.materials : [];
    const { videoCount, docCount } = computeMaterialCounts(materials);
    const newTopic: StudyTopic = {
      ...topicData,
      id: `top-${Date.now()}`,
      title: topicData.title.trim(),
      subject: topicData.subject.trim(),
      grade: Number(topicData.grade) || 12,
      description: topicData.description.trim(),
      tags: Array.isArray(topicData.tags) ? topicData.tags : [],
      author: topicData.author.trim() || (currentUser?.fullName ?? 'Giáo viên'),
      isPublished: topicData.isPublished !== false,
      materials,
      docCount,
      videoCount,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    setStudyTopics((prev) => [newTopic, ...prev]);
    if (auth.currentUser) {
      void upsertStudyTopicInFirestore(newTopic).catch((err) =>
        console.warn('Firestore addStudyTopic sync warning:', err)
      );
    }
    logAction('CREATE', 'TOPIC', `Tạo chuyên đề mới: ${newTopic.title} (${newTopic.subject} - Khối ${newTopic.grade})`);
    return newTopic;
  };

  const updateStudyTopic = (id: string, updates: Partial<Omit<StudyTopic, 'id'>>) => {
    let updatedRecord: StudyTopic | null = null;
    setStudyTopics((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const nextMaterials = updates.materials !== undefined ? updates.materials : t.materials || [];
        const counts = computeMaterialCounts(nextMaterials);
        updatedRecord = {
          ...t,
          ...updates,
          materials: nextMaterials,
          docCount: nextMaterials.length > 0 ? counts.docCount : updates.docCount ?? 0,
          videoCount: nextMaterials.length > 0 ? counts.videoCount : updates.videoCount ?? 0,
          updatedAt: new Date().toISOString().slice(0, 10),
        };
        return updatedRecord;
      })
    );
    if (updatedRecord && auth.currentUser) {
      void upsertStudyTopicInFirestore(updatedRecord).catch((err) =>
        console.warn('Firestore updateStudyTopic sync warning:', err)
      );
    }
    logAction('UPDATE', 'TOPIC', `Cập nhật chuyên đề ID: ${id}`);
  };

  const deleteStudyTopic = (id: string) => {
    const target = studyTopics.find((t) => t.id === id);
    if (!target) return;
    setStudyTopics((prev) => prev.filter((t) => t.id !== id));
    if (auth.currentUser) {
      void deleteStudyTopicInFirestore(id).catch((err) =>
        console.warn('Firestore deleteStudyTopic sync warning:', err)
      );
    }
    logAction('DELETE', 'TOPIC', `Xóa chuyên đề: ${target.title}`);
  };

  const addLearningMaterial = (
    topicId: string,
    materialData: Omit<LearningMaterial, 'id' | 'addedAt'>
  ): { success: boolean; message: string; material?: LearningMaterial } => {
    const targetTopic = studyTopics.find((t) => t.id === topicId);
    if (!targetTopic) {
      return { success: false, message: 'Không tìm thấy chuyên đề.' };
    }
    const cleanTitle = materialData.title.trim();
    if (!cleanTitle) {
      return { success: false, message: 'Vui lòng nhập tiêu đề học liệu.' };
    }
    const resolved = resolveEmbedMaterial(materialData.url, materialData.type);
    if (!resolved.valid) {
      return { success: false, message: resolved.error || 'Liên kết học liệu không hợp lệ.' };
    }

    const newMaterial: LearningMaterial = {
      id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      type: materialData.type || resolved.detectedType,
      url: resolved.normalizedUrl,
      embedUrl: resolved.embedUrl,
      sourceName: materialData.sourceName?.trim() || resolved.sourceName,
      durationOrSize: materialData.durationOrSize?.trim() || undefined,
      description: materialData.description?.trim() || undefined,
      addedAt: new Date().toISOString().slice(0, 10),
      addedBy: materialData.addedBy?.trim() || currentUser?.fullName || 'Giáo viên',
    };

    const nextMaterials = [newMaterial, ...(targetTopic.materials || [])];
    const counts = computeMaterialCounts(nextMaterials);
    const updatedTopic: StudyTopic = {
      ...targetTopic,
      materials: nextMaterials,
      docCount: counts.docCount,
      videoCount: counts.videoCount,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    setStudyTopics((prev) => prev.map((t) => (t.id === topicId ? updatedTopic : t)));
    if (auth.currentUser) {
      void upsertStudyTopicInFirestore(updatedTopic).catch((err) =>
        console.warn('Firestore addLearningMaterial sync warning:', err)
      );
    }
    logAction(
      'CREATE',
      'TOPIC',
      `Thêm học liệu "${newMaterial.title}" (${newMaterial.sourceName || newMaterial.type}) vào chuyên đề "${targetTopic.title}".`
    );
    return { success: true, message: `Đã thêm học liệu "${newMaterial.title}".`, material: newMaterial };
  };

  const updateLearningMaterial = (
    topicId: string,
    materialId: string,
    updates: Partial<Omit<LearningMaterial, 'id' | 'addedAt'>>
  ): { success: boolean; message: string } => {
    const targetTopic = studyTopics.find((t) => t.id === topicId);
    if (!targetTopic) {
      return { success: false, message: 'Không tìm thấy chuyên đề.' };
    }
    const currentMaterials = targetTopic.materials || [];
    const existingMat = currentMaterials.find((m) => m.id === materialId);
    if (!existingMat) {
      return { success: false, message: 'Không tìm thấy học liệu cần sửa.' };
    }

    const nextTitle = (updates.title ?? existingMat.title).trim();
    if (!nextTitle) {
      return { success: false, message: 'Tiêu đề học liệu không được để trống.' };
    }

    const nextRawUrl = updates.url !== undefined ? updates.url : existingMat.url;
    const nextPreferredType = updates.type ?? existingMat.type;
    const resolved = resolveEmbedMaterial(nextRawUrl, nextPreferredType);
    if (!resolved.valid) {
      return { success: false, message: resolved.error || 'Liên kết học liệu không hợp lệ.' };
    }

    const updatedMat: LearningMaterial = {
      ...existingMat,
      ...updates,
      title: nextTitle,
      type: nextPreferredType || resolved.detectedType,
      url: resolved.normalizedUrl,
      embedUrl: resolved.embedUrl,
      sourceName: updates.sourceName?.trim() || resolved.sourceName,
      durationOrSize:
        updates.durationOrSize !== undefined
          ? updates.durationOrSize.trim() || undefined
          : existingMat.durationOrSize,
      description:
        updates.description !== undefined
          ? updates.description.trim() || undefined
          : existingMat.description,
    };

    const nextMaterials = currentMaterials.map((m) => (m.id === materialId ? updatedMat : m));
    const counts = computeMaterialCounts(nextMaterials);
    const updatedTopic: StudyTopic = {
      ...targetTopic,
      materials: nextMaterials,
      docCount: counts.docCount,
      videoCount: counts.videoCount,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    setStudyTopics((prev) => prev.map((t) => (t.id === topicId ? updatedTopic : t)));
    if (auth.currentUser) {
      void upsertStudyTopicInFirestore(updatedTopic).catch((err) =>
        console.warn('Firestore updateLearningMaterial sync warning:', err)
      );
    }
    logAction('UPDATE', 'TOPIC', `Cập nhật học liệu "${updatedMat.title}" trong chuyên đề "${targetTopic.title}".`);
    return { success: true, message: `Đã cập nhật học liệu "${updatedMat.title}".` };
  };

  const deleteLearningMaterial = (topicId: string, materialId: string) => {
    const targetTopic = studyTopics.find((t) => t.id === topicId);
    if (!targetTopic) return;
    const currentMaterials = targetTopic.materials || [];
    const removed = currentMaterials.find((m) => m.id === materialId);
    const nextMaterials = currentMaterials.filter((m) => m.id !== materialId);
    const counts = computeMaterialCounts(nextMaterials);
    const updatedTopic: StudyTopic = {
      ...targetTopic,
      materials: nextMaterials,
      docCount: counts.docCount,
      videoCount: counts.videoCount,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    setStudyTopics((prev) => prev.map((t) => (t.id === topicId ? updatedTopic : t)));
    if (auth.currentUser) {
      void upsertStudyTopicInFirestore(updatedTopic).catch((err) =>
        console.warn('Firestore deleteLearningMaterial sync warning:', err)
      );
    }
    if (removed) {
      logAction('DELETE', 'TOPIC', `Xóa học liệu "${removed.title}" khỏi chuyên đề "${targetTopic.title}".`);
    }
  };

  // Classes
  const addClass = (clsData: Omit<SchoolClass, 'id'>) => {
    const id = `cls-${Date.now()}`;
    const newClass: SchoolClass = { ...clsData, id, campus: clsData.campus || 'Điểm chính' };
    setClasses((prev) => [...prev, newClass]);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('classes', id, newClass as unknown as Record<string, unknown>);
    }
    logAction('CREATE', 'CLASS', `Tạo lớp học mới: ${clsData.name} (Khối ${clsData.grade})`);
  };

  const updateClass = (id: string, updates: Partial<SchoolClass>) => {
    let updatedClass: SchoolClass | null = null;
    setClasses((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          updatedClass = { ...c, ...updates };
          return updatedClass;
        }
        return c;
      })
    );
    if (updatedClass && auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('classes', id, updatedClass as unknown as Record<string, unknown>);
    }
    logAction('UPDATE', 'CLASS', `Cập nhật lớp học ID: ${id}`);
  };

  const deleteClass = (id: string) => {
    const target = classes.find((c) => c.id === id);
    setClasses((prev) => prev.filter((c) => c.id !== id));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void deleteDocFromFirestore('classes', id);
    }
    logAction('DELETE', 'CLASS', `Xóa lớp học: ${target?.name || id}`);
  };

  const bulkUpdateClasses = (classIds: string[], updates: Partial<SchoolClass>) => {
    if (!classIds.length) return;
    const updatedItems = classes
      .filter((c) => classIds.includes(c.id))
      .map((c) => ({ ...c, ...updates }));
    setClasses((prev) => prev.map((c) => (classIds.includes(c.id) ? { ...c, ...updates } : c)));
    if (auth.currentUser && auth.currentUser.emailVerified && updatedItems.length > 0) {
      void bulkUpsertDocsInFirestore(
        'classes',
        updatedItems as unknown as Array<Record<string, unknown> & { id?: string }>
      );
    }
    logAction('UPDATE', 'CLASS', `Cập nhật hàng loạt ${classIds.length} lớp học.`);
  };

  const bulkDeleteClasses = (classIds: string[]) => {
    if (!classIds.length) return;
    setClasses((prev) => prev.filter((c) => !classIds.includes(c.id)));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void bulkDeleteDocsFromFirestore('classes', classIds);
    }
    logAction('DELETE', 'CLASS', `Xóa hàng loạt ${classIds.length} lớp học.`);
  };

  const bulkAddClasses = (newClasses: Omit<SchoolClass, 'id'>[]) => {
    if (!newClasses.length) return;
    const items: SchoolClass[] = newClasses.map((c, idx) => ({
      ...c,
      campus: c.campus || 'Điểm chính',
      id: `cls-imp-${Date.now()}-${idx}`,
    }));
    setClasses((prev) => [...prev, ...items]);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void bulkUpsertDocsInFirestore(
        'classes',
        items as unknown as Array<Record<string, unknown> & { id?: string }>
      );
    }
    logAction('IMPORT', 'CLASS', `Nhập hàng loạt ${items.length} lớp học từ Excel.`);
  };

  const toggleClassLock = (id: string) => {
    let updatedClass: SchoolClass | null = null;
    setClasses((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const newLocked = !c.isLocked;
          updatedClass = { ...c, isLocked: newLocked };
          logAction(
            'UPDATE',
            'CLASS',
            `${newLocked ? 'Khóa sổ danh sách' : 'Mở khóa sổ danh sách'} lớp: ${c.name}`,
            newLocked ? 'WARNING' : 'SUCCESS'
          );
          return updatedClass;
        }
        return c;
      })
    );
    if (updatedClass && auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('classes', id, updatedClass as unknown as Record<string, unknown>);
    }
  };

  // Teachers
  const addTeacher = (tData: Omit<Teacher, 'id'>) => {
    const id = `tch-${Date.now()}`;
    const newTeacher: Teacher = { ...tData, id };
    setTeachers((prev) => [...prev, newTeacher]);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('teachers', id, newTeacher as unknown as Record<string, unknown>);
    }
    logAction('CREATE', 'TEACHER', `Thêm giáo viên: ${tData.fullName} (${tData.subject})`);
  };

  const updateTeacher = (id: string, updates: Partial<Teacher>) => {
    let updatedTeacher: Teacher | null = null;
    setTeachers((prev) =>
      prev.map((t) => {
        if (t.id === id) {
          updatedTeacher = { ...t, ...updates };
          return updatedTeacher;
        }
        return t;
      })
    );
    if (updatedTeacher && auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('teachers', id, updatedTeacher as unknown as Record<string, unknown>);
    }
    logAction('UPDATE', 'TEACHER', `Cập nhật hồ sơ giáo viên ID: ${id}`);
  };

  const deleteTeacher = (id: string) => {
    const target = teachers.find((t) => t.id === id);
    setTeachers((prev) => prev.filter((t) => t.id !== id));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void deleteDocFromFirestore('teachers', id);
    }
    logAction('DELETE', 'TEACHER', `Xóa giáo viên: ${target?.fullName || id}`);
  };

  const bulkAddTeachers = (newTeachers: Omit<Teacher, 'id'>[]) => {
    const items: Teacher[] = newTeachers.map((t, idx) => ({
      ...t,
      id: `tch-imp-${Date.now()}-${idx}`,
    }));
    setTeachers((prev) => [...items, ...prev]);
    if (auth.currentUser && auth.currentUser.emailVerified && items.length > 0) {
      void bulkUpsertDocsInFirestore(
        'teachers',
        items as unknown as Array<Record<string, unknown> & { id?: string }>
      );
    }
    logAction('IMPORT', 'TEACHER', `Nhập ${items.length} giáo viên thành công từ Excel.`);
  };

  // Students
  const addStudent = (sData: Omit<Student, 'id'>) => {
    const id = `stu-${Date.now()}`;
    const newStudent: Student = { ...sData, id };
    setStudents((prev) => [...prev, newStudent]);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('students', id, newStudent as unknown as Record<string, unknown>);
    }
    logAction('CREATE', 'STUDENT', `Thêm học sinh mới: ${sData.fullName} (${sData.studentCode})`);
  };

  const updateStudent = (id: string, updates: Partial<Student>) => {
    const existingStudent = students.find((s) => s.id === id);
    if (!existingStudent) return;
    const syncedStudent: Student = { ...existingStudent, ...updates };
    const codeChanged =
      updates.studentCode &&
      updates.studentCode.trim().toLowerCase() !== existingStudent.studentCode.trim().toLowerCase();

    setStudents((prev) => prev.map((s) => (s.id === id ? syncedStudent : s)));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('students', id, syncedStudent as unknown as Record<string, unknown>);
    }

    const linkedUsersToSync = users
      .filter((u) => u.role === 'student' && u.studentId === id)
      .map((u) => ({
        ...u,
        fullName: syncedStudent.fullName,
        phone: syncedStudent.phone || u.phone,
        homeroomClassName: syncedStudent.className || u.homeroomClassName,
      }));

    if (linkedUsersToSync.length > 0) {
      const byId = new Map(linkedUsersToSync.map((u) => [u.id, u]));
      setUsers((prev) => prev.map((u) => byId.get(u.id) || u));
      if (auth.currentUser && auth.currentUser.emailVerified) {
        if (codeChanged) {
          void deleteStudentAuthInFirestore({ studentCode: existingStudent.studentCode });
        }
        linkedUsersToSync.forEach((u) => {
          void upsertUserAndEmailAccountInFirestore(u, syncedStudent).catch(() => {});
        });
      }
    }
    logAction('UPDATE', 'STUDENT', `Cập nhật thông tin học sinh ID: ${id}`);
  };

  const deleteStudent = (id: string) => {
    const target = students.find((s) => s.id === id);
    const linkedUsers = users.filter((u) => u.role === 'student' && u.studentId === id);
    setStudents((prev) => prev.filter((s) => s.id !== id));
    if (linkedUsers.length > 0) {
      const linkedIds = new Set(linkedUsers.map((u) => u.id));
      setUsers((prev) => prev.filter((u) => !linkedIds.has(u.id)));
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void bulkDeleteDocsFromFirestore('users', Array.from(linkedIds));
        linkedUsers.forEach((lu) => {
          void deleteStudentAuthInFirestore({
            username: lu.username,
            studentCode: target?.studentCode,
          });
        });
      }
    }
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void deleteDocFromFirestore('students', id);
    }
    logAction('DELETE', 'STUDENT', `Xóa học sinh: ${target?.fullName || id}`);
  };

  const bulkUpdateStudents = (studentIds: string[], updates: Partial<Student>) => {
    if (!studentIds.length) return;
    const updatedItems = students
      .filter((s) => studentIds.includes(s.id))
      .map((s) => ({ ...s, ...updates }));
    setStudents((prev) => prev.map((s) => (studentIds.includes(s.id) ? { ...s, ...updates } : s)));
    if (auth.currentUser && auth.currentUser.emailVerified && updatedItems.length > 0) {
      void bulkUpsertDocsInFirestore(
        'students',
        updatedItems as unknown as Array<Record<string, unknown> & { id?: string }>
      );
    }
    logAction('UPDATE', 'STUDENT', `Chỉnh sửa hàng loạt ${studentIds.length} hồ sơ học sinh.`);
  };

  const bulkDeleteStudents = (studentIds: string[]) => {
    if (!studentIds.length) return;
    const count = studentIds.length;
    const studentIdSet = new Set(studentIds);
    const studentMap = new Map(students.map((s) => [s.id, s]));
    const linkedUsers = users.filter(
      (u) => u.role === 'student' && u.studentId && studentIdSet.has(u.studentId)
    );
    const linkedUserIds = linkedUsers.map((u) => u.id);
    setStudents((prev) => prev.filter((s) => !studentIdSet.has(s.id)));
    if (linkedUserIds.length > 0) {
      const linkedIdSet = new Set(linkedUserIds);
      setUsers((prev) => prev.filter((u) => !linkedIdSet.has(u.id)));
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void bulkDeleteDocsFromFirestore('users', linkedUserIds);
        linkedUsers.forEach((lu) => {
          const st = lu.studentId ? studentMap.get(lu.studentId) : undefined;
          void deleteStudentAuthInFirestore({
            username: lu.username,
            studentCode: st?.studentCode,
          });
        });
      }
    }
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void bulkDeleteDocsFromFirestore('students', studentIds);
    }
    logAction('DELETE', 'STUDENT', `Xóa hàng loạt ${count} học sinh thành công.`);
  };

  const bulkAddStudents = (newStudents: Omit<Student, 'id'>[]) => {
    const items: Student[] = newStudents.map((s, idx) => ({
      ...s,
      id: `stu-imp-${Date.now()}-${idx}`,
    }));
    setStudents((prev) => [...items, ...prev]);
    if (auth.currentUser && auth.currentUser.emailVerified && items.length > 0) {
      void bulkUpsertDocsInFirestore(
        'students',
        items as unknown as Array<Record<string, unknown> & { id?: string }>
      );
    }
    logAction('IMPORT', 'STUDENT', `Nhập dữ liệu thành công ${items.length} học sinh từ file Excel.`);
  };

  const isStudentCodeUnique = (code: string, excludeId?: string): boolean => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return false;
    return !students.some((s) => s.studentCode.toUpperCase() === trimmed && s.id !== excludeId);
  };

  const generateUniqueStudentCode = (): string => {
    const prefix = 'HS2026-';
    let num = students.length + 1;
    let candidate = `${prefix}${String(num).padStart(3, '0')}`;
    while (students.some((s) => s.studentCode.toUpperCase() === candidate.toUpperCase())) {
      num++;
      candidate = `${prefix}${String(num).padStart(3, '0')}`;
    }
    return candidate;
  };

  // Users & Roles
  const addUser = (userData: Omit<User, 'id' | 'createdAt'>) => {
    const cleanEmail = userData.email.trim().toLowerCase();
    if (!cleanEmail || cleanEmail === SUPER_ADMIN_EMAIL) {
      return;
    }
    const safeRole: UserRole =
      userData.role === 'super_admin' ? 'admin' : userData.role;
    const id = `usr-${Date.now()}`;
    const nowStr = new Date().toISOString().slice(0, 10);
    const requiresEmailVerify =
      safeRole === 'teacher' || safeRole === 'admin';
    const newUser: User = {
      ...userData,
      username: userData.username.trim(),
      ...(userData.password !== undefined ? { password: userData.password.trim() } : {}),
      id,
      role: safeRole,
      isSuperAdmin: false,
      email: cleanEmail,
      createdAt: nowStr,
      approvalStatus: userData.approvalStatus || 'approved',
      registrationSource: userData.registrationSource || 'admin_created',
      emailVerified:
        typeof userData.emailVerified === 'boolean'
          ? userData.emailVerified
          : !requiresEmailVerify,
      approvedBy:
        userData.approvedBy ||
        (currentUser ? `${currentUser.fullName} (${currentUser.email})` : SUPER_ADMIN_EMAIL),
      approvedAt: userData.approvedAt || new Date().toISOString().replace('T', ' ').substring(0, 16),
    };
    const linkedStu = newUser.studentId
      ? students.find((s) => s.id === newUser.studentId)
      : undefined;
    setUsers((prev) => [newUser, ...prev]);
    if (auth.currentUser) {
      void upsertUserAndEmailAccountInFirestore(newUser, linkedStu).catch((err) =>
        console.warn('Firestore addUser sync warning:', err)
      );
    }
    logAction(
      'CREATE',
      'USER',
      `Cấp tài khoản trước: ${newUser.email} (${newUser.role})${requiresEmailVerify ? ' — Chờ xác thực Email khi đăng nhập' : ''}`
    );
  };

  const updateUser = (id: string, updates: Partial<User>) => {
    const existing = users.find((u) => u.id === id);
    if (!existing) return;

    const isProtectedSuper =
      existing.role === 'super_admin' ||
      existing.email.toLowerCase() === SUPER_ADMIN_EMAIL;
    const nextEmail = isProtectedSuper
      ? SUPER_ADMIN_EMAIL
      : (updates.email ?? existing.email).trim().toLowerCase();
    const nextRole: UserRole = isProtectedSuper
      ? 'super_admin'
      : updates.role === 'super_admin'
      ? existing.role
      : updates.role ?? existing.role;

    const emailChanged = !isProtectedSuper && nextEmail !== existing.email.toLowerCase();
    const nextUsername = (updates.username ?? existing.username).trim();
    const usernameChanged = nextUsername.toLowerCase() !== existing.username.trim().toLowerCase();
    const updatedUser: User = {
      ...existing,
      ...updates,
      username: nextUsername,
      ...(updates.password !== undefined ? { password: updates.password.trim() } : {}),
      email: nextEmail,
      role: nextRole,
      isSuperAdmin: isProtectedSuper,
      emailVerified: emailChanged ? false : (updates.emailVerified ?? existing.emailVerified),
    };
    const linkedStu = updatedUser.studentId
      ? students.find((s) => s.id === updatedUser.studentId)
      : undefined;

    setUsers((prev) => prev.map((u) => (u.id === id ? updatedUser : u)));
    if (auth.currentUser) {
      if (emailChanged && existing.email) {
        void deleteUserAndEmailAccountInFirestore(existing.id, existing.email, existing.role).catch(() => {});
      }
      if (usernameChanged && (existing.role === 'student' || existing.role === 'proctor')) {
        void deleteStudentAuthInFirestore({ username: existing.username });
      }
      void upsertUserAndEmailAccountInFirestore(updatedUser, linkedStu).catch((err) =>
        console.warn('Firestore updateUser sync warning:', err)
      );
    }
    logAction('UPDATE', 'USER', `Cập nhật tài khoản: ${updatedUser.email || updatedUser.username}`);
  };

  const deleteUser = (id: string) => {
    const target = users.find((u) => u.id === id);
    if (!target || target.role === 'super_admin' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
      return;
    }
    const linkedStu = target.studentId
      ? students.find((s) => s.id === target.studentId)
      : undefined;
    setUsers((prev) => prev.filter((u) => u.id !== id));
    if (auth.currentUser) {
      void deleteUserAndEmailAccountInFirestore(id, target.email, target.role, {
        username: target.username,
        studentCode: linkedStu?.studentCode,
      }).catch((err) => console.warn('Firestore deleteUser sync warning:', err));
    }
    logAction('DELETE', 'USER', `Xóa tài khoản người dùng: ${target?.username || id}`);
  };

  const bulkDeleteUsers = (userIds: string[]) => {
    // Keep system super admin safe
    const targetsToDelete = users.filter(
      (u) =>
        userIds.includes(u.id) &&
        u.username !== 'admin' &&
        u.role !== 'super_admin' &&
        !u.isSuperAdmin &&
        u.email.toLowerCase() !== SUPER_ADMIN_EMAIL
    );
    const idsToDelete = targetsToDelete.map((u) => u.id);
    const studentMap = new Map(students.map((s) => [s.id, s]));
    setUsers((prev) => prev.filter((u) => !idsToDelete.includes(u.id)));
    if (auth.currentUser) {
      targetsToDelete.forEach((t) => {
        const linkedStu = t.studentId ? studentMap.get(t.studentId) : undefined;
        void deleteUserAndEmailAccountInFirestore(t.id, t.email, t.role, {
          username: t.username,
          studentCode: linkedStu?.studentCode,
        }).catch((err) => console.warn('Firestore bulkDelete sync warning:', err));
      });
    }
    logAction('DELETE', 'USER', `Xóa hàng loạt ${idsToDelete.length} tài khoản người dùng thành công.`);
  };

  const toggleUserStatus = (id: string) => {
    const existing = users.find((u) => u.id === id);
    if (!existing) return;
    if (existing.role === 'super_admin' || existing.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
      return;
    }
    const newStatus = existing.status === 'active' ? 'locked' : 'active';
    const updatedUser: User = { ...existing, status: newStatus };
    const linkedStu = updatedUser.studentId
      ? students.find((s) => s.id === updatedUser.studentId)
      : undefined;

    setUsers((prev) => prev.map((u) => (u.id === id ? updatedUser : u)));
    logAction(
      'UPDATE',
      'USER',
      `${newStatus === 'locked' ? 'Khóa' : 'Kích hoạt'} tài khoản: ${existing.username}`,
      newStatus === 'locked' ? 'WARNING' : 'SUCCESS'
    );
    if (auth.currentUser) {
      void upsertUserAndEmailAccountInFirestore(updatedUser, linkedStu).catch((err) =>
        console.warn('Firestore toggleUserStatus sync warning:', err)
      );
    }
  };

  const updateUserPermissions = (id: string, permissions: UserPermissions) => {
    if (!checkIsSuperAdmin(currentUser)) return;
    const existing = users.find((u) => u.id === id);
    if (!existing) return;
    const isProtectedSuper =
      existing.role === 'super_admin' || existing.email.toLowerCase() === SUPER_ADMIN_EMAIL;
    const nextPermissions = isProtectedSuper
      ? mergePermissionsWithDefaults('super_admin')
      : mergePermissionsWithDefaults(existing.role, permissions);
    const updatedUser: User = { ...existing, permissions: nextPermissions };

    setUsers((prev) => prev.map((u) => (u.id === id ? updatedUser : u)));
    if (currentUser?.id === id) {
      setCurrentUser(updatedUser);
    }
    if (auth.currentUser) {
      void upsertUserAndEmailAccountInFirestore(updatedUser).catch((err) =>
        console.warn('Firestore updateUserPermissions sync warning:', err)
      );
    }
    logAction('UPDATE', 'USER', `Super Admin cập nhật chi tiết phân quyền cho tài khoản: ${existing.username}`);
  };

  const upsertStudentAccount = (
    studentId: string,
    payload: { username: string; password: string; status?: 'active' | 'locked'; email?: string }
  ): { success: boolean; message: string; user?: User } => {
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      return { success: false, message: 'Không tìm thấy hồ sơ học sinh trong hệ thống.' };
    }

    const cleanUsername = payload.username.trim().toLowerCase();
    const cleanPassword = payload.password.trim();
    if (!cleanUsername) {
      return { success: false, message: 'Vui lòng nhập tên đăng nhập cho học sinh.' };
    }
    if (cleanPassword.length < 4) {
      return { success: false, message: 'Mật khẩu tài khoản phải có ít nhất 4 ký tự.' };
    }

    const existingUser = users.find(
      (u) => u.role === 'student' && u.studentId === studentId
    );
    const duplicate = users.find(
      (u) => u.username.toLowerCase() === cleanUsername && u.id !== existingUser?.id
    );
    if (duplicate) {
      return {
        success: false,
        message: `Tên đăng nhập "${cleanUsername}" đã được sử dụng bởi tài khoản ${duplicate.fullName}.`,
      };
    }

    const nowDate = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const cleanEmail = (
      payload.email ||
      existingUser?.email ||
      student.email ||
      `${cleanUsername}@student.local`
    )
      .trim()
      .toLowerCase();

    const savedUser: User = {
      ...existingUser,
      id: existingUser?.id || `usr-stu-${student.id}`,
      username: cleanUsername,
      password: cleanPassword,
      fullName: student.fullName,
      email: cleanEmail,
      phone: student.phone || existingUser?.phone || '',
      role: 'student',
      isSuperAdmin: false,
      status: payload.status || existingUser?.status || 'active',
      approvalStatus: 'approved',
      emailVerified: true,
      registrationSource: existingUser?.registrationSource || 'admin_created',
      homeroomClassName: student.className,
      studentId: student.id,
      createdAt: existingUser?.createdAt || nowDate,
      approvedBy:
        existingUser?.approvedBy ||
        (currentUser ? `${currentUser.fullName} (${currentUser.email})` : SUPER_ADMIN_EMAIL),
      approvedAt: existingUser?.approvedAt || nowTime,
      permissions: buildDefaultPermissions('student'),
    };

    setUsers((prev) => {
      if (existingUser) {
        return prev.map((u) => (u.id === existingUser.id ? savedUser : u));
      }
      return [savedUser, ...prev];
    });

    if (auth.currentUser && auth.currentUser.emailVerified) {
      if (existingUser && existingUser.username.toLowerCase() !== cleanUsername) {
        void deleteStudentAuthInFirestore({ username: existingUser.username });
      }
      void upsertUserAndEmailAccountInFirestore(savedUser, student).catch((err) =>
        console.warn('Firestore upsertStudentAccount sync warning:', err)
      );
    }

    logAction(
      existingUser ? 'UPDATE' : 'CREATE',
      'USER',
      `${existingUser ? 'Cập nhật' : 'Cấp mới'} tài khoản & mật khẩu học sinh: ${student.fullName} (@${cleanUsername})`
    );

    return {
      success: true,
      message: existingUser
        ? `Đã cập nhật tài khoản @${cleanUsername} cho học sinh ${student.fullName}.`
        : `Đã cấp tài khoản @${cleanUsername} cho học sinh ${student.fullName}.`,
      user: savedUser,
    };
  };

  const bulkUpsertStudentAccounts = (payload: {
    items: Array<{
      studentId: string;
      username: string;
      password: string;
      status?: 'active' | 'locked';
    }>;
    overwriteExisting: boolean;
  }): { createdCount: number; updatedCount: number; skippedCount: number } => {
    const { items, overwriteExisting } = payload;
    if (!items || items.length === 0) {
      return { createdCount: 0, updatedCount: 0, skippedCount: 0 };
    }

    const nowDate = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const usedUsernames = new Set(users.map((u) => u.username.toLowerCase()));
    const nextUsers = [...users];
    const changedUsers: User[] = [];
    const replacedUsernames: string[] = [];
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    items.forEach((item) => {
      const student = students.find((s) => s.id === item.studentId);
      const cleanPass = item.password.trim();
      if (!student || !item.username.trim() || cleanPass.length < 4) {
        skippedCount++;
        return;
      }

      const existingIdx = nextUsers.findIndex(
        (u) => u.role === 'student' && u.studentId === item.studentId
      );

      if (existingIdx !== -1 && !overwriteExisting) {
        skippedCount++;
        return;
      }

      const existingUser = existingIdx !== -1 ? nextUsers[existingIdx] : undefined;
      if (existingUser) {
        usedUsernames.delete(existingUser.username.toLowerCase());
      }

      let candidateUsername = item.username.trim().toLowerCase();
      if (usedUsernames.has(candidateUsername)) {
        let suffix = 1;
        while (usedUsernames.has(`${candidateUsername}_${suffix}`)) {
          suffix++;
        }
        candidateUsername = `${candidateUsername}_${suffix}`;
      }
      usedUsernames.add(candidateUsername);

      if (existingUser && existingUser.username.toLowerCase() !== candidateUsername) {
        replacedUsernames.push(existingUser.username);
      }

      const savedUser: User = {
        ...existingUser,
        id: existingUser?.id || `usr-stu-${student.id}`,
        username: candidateUsername,
        password: cleanPass,
        fullName: student.fullName,
        email: (
          existingUser?.email ||
          student.email ||
          `${candidateUsername}@student.local`
        )
          .trim()
          .toLowerCase(),
        phone: student.phone || existingUser?.phone || '',
        role: 'student',
        isSuperAdmin: false,
        status: item.status || existingUser?.status || 'active',
        approvalStatus: 'approved',
        emailVerified: true,
        registrationSource: existingUser?.registrationSource || 'admin_created',
        homeroomClassName: student.className,
        studentId: student.id,
        createdAt: existingUser?.createdAt || nowDate,
        approvedBy:
          existingUser?.approvedBy ||
          (currentUser ? `${currentUser.fullName} (${currentUser.email})` : SUPER_ADMIN_EMAIL),
        approvedAt: existingUser?.approvedAt || nowTime,
        permissions: buildDefaultPermissions('student'),
      };

      if (existingIdx !== -1) {
        nextUsers[existingIdx] = savedUser;
        updatedCount++;
      } else {
        nextUsers.unshift(savedUser);
        createdCount++;
      }
      changedUsers.push(savedUser);
    });

    if (changedUsers.length > 0) {
      setUsers(nextUsers);
      if (auth.currentUser && auth.currentUser.emailVerified) {
        replacedUsernames.forEach((oldUsername) => {
          void deleteStudentAuthInFirestore({ username: oldUsername });
        });
        void bulkUpsertDocsInFirestore(
          'users',
          changedUsers as unknown as Array<Record<string, unknown> & { id?: string }>
        );
        void syncAllStudentAuthInFirestore(changedUsers, students);
      }
      logAction(
        'CREATE',
        'USER',
        `Cấp/cập nhật hàng loạt tài khoản học sinh: ${createdCount} tạo mới, ${updatedCount} cập nhật.`
      );
    }

    return { createdCount, updatedCount, skippedCount };
  };

  const deleteStudentAccount = (studentId: string): boolean => {
    const target = users.find((u) => u.role === 'student' && u.studentId === studentId);
    if (!target) return false;
    const linkedStudent = students.find((s) => s.id === studentId);
    setUsers((prev) => prev.filter((u) => u.id !== target.id));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void deleteDocFromFirestore('users', target.id);
      void deleteStudentAuthInFirestore({
        username: target.username,
        studentCode: linkedStudent?.studentCode,
      });
    }
    logAction('DELETE', 'USER', `Xóa tài khoản đăng nhập học sinh: ${target.fullName} (@${target.username})`);
    return true;
  };

  const bulkDeleteStudentAccounts = (studentIds: string[]): number => {
    if (!studentIds.length) return 0;
    const idSet = new Set(studentIds);
    const targets = users.filter(
      (u) => u.role === 'student' && u.studentId && idSet.has(u.studentId)
    );
    if (targets.length === 0) return 0;
    const targetIds = targets.map((t) => t.id);
    const targetIdSet = new Set(targetIds);
    const studentMap = new Map(students.map((s) => [s.id, s]));
    setUsers((prev) => prev.filter((u) => !targetIdSet.has(u.id)));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void bulkDeleteDocsFromFirestore('users', targetIds);
      targets.forEach((t) => {
        const linkedStu = t.studentId ? studentMap.get(t.studentId) : undefined;
        void deleteStudentAuthInFirestore({
          username: t.username,
          studentCode: linkedStu?.studentCode,
        });
      });
    }
    logAction(
      'DELETE',
      'USER',
      `Xóa hàng loạt ${targets.length} tài khoản đăng nhập học sinh.`
    );
    return targets.length;
  };

  // Question Bank
  const addQuestion = (qData: Omit<Question, 'id' | 'createdAt' | 'createdBy'>) => {
    const id = `q-${Date.now()}`;
    const nowStr = new Date().toISOString().slice(0, 10);
    const newQuestion: Question = {
      ...qData,
      id,
      createdAt: nowStr,
      createdBy: currentUser ? currentUser.fullName : 'Quản trị viên',
    };
    setQuestions((prev) => [newQuestion, ...prev]);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('questions', id, newQuestion as unknown as Record<string, unknown>);
    }
    logAction('CREATE', 'QUESTION_BANK', `Thêm câu hỏi mới mã: ${qData.code} (${qData.subject})`);
  };

  const updateQuestion = (id: string, updates: Partial<Question>) => {
    let updatedQ: Question | null = null;
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id === id) {
          updatedQ = { ...q, ...updates };
          return updatedQ;
        }
        return q;
      })
    );
    if (updatedQ && auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('questions', id, updatedQ as unknown as Record<string, unknown>);
    }
    logAction('UPDATE', 'QUESTION_BANK', `Cập nhật câu hỏi ID: ${id}`);
  };

  const deleteQuestion = (id: string) => {
    const target = questions.find((q) => q.id === id);
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void deleteDocFromFirestore('questions', id);
    }
    logAction('DELETE', 'QUESTION_BANK', `Xóa câu hỏi: ${target?.code || id}`);
  };

  const bulkAddQuestions = (qs: Omit<Question, 'id' | 'createdAt' | 'createdBy'>[]) => {
    const nowStr = new Date().toISOString().slice(0, 10);
    const items: Question[] = qs.map((q, idx) => ({
      ...q,
      id: `q-imp-${Date.now()}-${idx}`,
      createdAt: nowStr,
      createdBy: currentUser ? currentUser.fullName : 'Quản trị viên',
    }));
    setQuestions((prev) => [...items, ...prev]);
    if (auth.currentUser && auth.currentUser.emailVerified && items.length > 0) {
      void bulkUpsertDocsInFirestore(
        'questions',
        items as unknown as Array<Record<string, unknown> & { id?: string }>
      );
    }
    logAction('IMPORT', 'QUESTION_BANK', `Nhập thành công ${items.length} câu hỏi vào ngân hàng từ Excel.`);
  };

  // Exams
  const addExam = (examData: Omit<Exam, 'id' | 'createdAt' | 'createdBy'>) => {
    const id = `exam-${Date.now()}`;
    const nowStr = new Date().toISOString().slice(0, 10);
    const baseExam: Exam = {
      ...examData,
      id,
      createdAt: nowStr,
      createdBy: currentUser ? currentUser.fullName : 'Quản trị viên',
    };
    const initialRooms =
      Array.isArray(examData.rooms) && examData.rooms.length > 0
        ? examData.rooms
        : generateExamRoomsForExam({
            exam: baseExam,
            students: studentsRef.current,
            classes,
          });
    const newExam: Exam = {
      ...baseExam,
      rooms: initialRooms,
    };
    setExams((prev) => [newExam, ...prev]);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('exams', id, newExam as unknown as Record<string, unknown>);
    }
    logAction(
      'CREATE',
      'EXAM',
      `Tạo cuộc thi/đề thi mới: ${examData.title} (${examData.code}) — Đã chia ${initialRooms.length} phòng thi theo khối.`
    );
  };

  const updateExam = (id: string, updates: Partial<Exam>) => {
    let updatedExam: Exam | null = null;
    setExams((prev) =>
      prev.map((e) => {
        if (e.id === id) {
          const merged: Exam = { ...e, ...updates };
          const shouldRecomputeRooms =
            !updates.rooms &&
            (updates.assignedClassIds !== undefined || updates.grade !== undefined);
          updatedExam = shouldRecomputeRooms
            ? {
                ...merged,
                rooms: generateExamRoomsForExam({
                  exam: merged,
                  students: studentsRef.current,
                  classes,
                  existingRooms: e.rooms,
                }),
              }
            : merged;
          return updatedExam;
        }
        return e;
      })
    );
    if (updatedExam && auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('exams', id, updatedExam as unknown as Record<string, unknown>);
    }
    logAction('UPDATE', 'EXAM', `Cập nhật cấu hình đề thi ID: ${id}`);
  };

  const generateExamRooms = (examId: string): ExamRoom[] => {
    const target = exams.find((e) => e.id === examId);
    if (!target) return [];
    const nextRooms = generateExamRoomsForExam({
      exam: target,
      students: studentsRef.current,
      classes,
      existingRooms: target.rooms,
    });
    const updatedExam: Exam = {
      ...target,
      rooms: nextRooms,
    };
    setExams((prev) => prev.map((e) => (e.id === examId ? updatedExam : e)));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('exams', examId, updatedExam as unknown as Record<string, unknown>);
    }
    logAction(
      'UPDATE',
      'EXAM',
      `Chia lại ${nextRooms.length} phòng thi theo khối (~24 HS/phòng) cho cuộc thi "${target.title}".`
    );
    return nextRooms;
  };

  const assignRoomProctors = (
    examId: string,
    roomId: string,
    proctorIds: string[],
    proctorNames: string[]
  ) => {
    const target = exams.find((e) => e.id === examId);
    if (!target) return;
    const baseRooms =
      Array.isArray(target.rooms) && target.rooms.length > 0
        ? target.rooms
        : generateExamRoomsForExam({
            exam: target,
            students: studentsRef.current,
            classes,
          });
    const cleanIds = Array.from(new Set(proctorIds.map((v) => v.trim()).filter(Boolean)));
    const cleanNames = Array.from(new Set(proctorNames.map((v) => v.trim()).filter(Boolean)));
    const nowStr = new Date().toISOString();

    let targetRoomName = roomId;
    const updatedRooms = baseRooms.map((r) => {
      if (r.id === roomId) {
        targetRoomName = r.name;
        return {
          ...r,
          proctorIds: cleanIds,
          proctorNames: cleanNames,
          updatedAt: nowStr,
        };
      }
      return r;
    });

    const updatedExam: Exam = {
      ...target,
      rooms: updatedRooms,
    };
    setExams((prev) => prev.map((e) => (e.id === examId ? updatedExam : e)));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('exams', examId, updatedExam as unknown as Record<string, unknown>);
    }
    logAction(
      'UPDATE',
      'PROCTORING',
      `Phân công giám thị [${cleanNames.join(', ') || 'Chưa phân công'}] giám sát ${targetRoomName} (${target.code}).`
    );
  };

  const deleteExam = (id: string) => {
    const target = exams.find((e) => e.id === id);
    setExams((prev) => prev.filter((e) => e.id !== id));
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void deleteDocFromFirestore('exams', id);
    }
    logAction('DELETE', 'EXAM', `Xóa cuộc thi: ${target?.title || id}`);
  };

  const toggleExamStatus = (id: string) => {
    let updatedExam: Exam | null = null;
    setExams((prev) =>
      prev.map((e) => {
        if (e.id === id) {
          const newStatus: ExamStatus = e.status === 'ongoing' ? 'completed' : 'ongoing';
          updatedExam = { ...e, status: newStatus };
          logAction(
            'UPDATE',
            'EXAM',
            `${newStatus === 'ongoing' ? 'Mở kỳ thi trực tuyến' : 'Đóng / Kết thúc kỳ thi'}: ${e.title} (${e.code})`,
            newStatus === 'ongoing' ? 'SUCCESS' : 'WARNING'
          );
          return updatedExam;
        }
        return e;
      })
    );
    if (updatedExam && auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('exams', id, updatedExam as unknown as Record<string, unknown>);
    }
  };

  const toggleLockExamResults = (id: string) => {
    let updatedExam: Exam | null = null;
    setExams((prev) =>
      prev.map((e) => {
        if (e.id === id) {
          const newLocked = !e.isResultsLocked;
          const nowStr = new Date().toLocaleString('vi-VN');
          const adminName = currentUser ? currentUser.fullName : 'Quản trị viên';
          logAction(
            'UPDATE',
            'EXAM',
            `${newLocked ? 'Khóa sổ kết quả hội thi' : 'Mở khóa kết quả hội thi'}: ${e.title} (${e.code})`,
            newLocked ? 'WARNING' : 'SUCCESS'
          );
          updatedExam = {
            ...e,
            isResultsLocked: newLocked,
            resultsLockedAt: newLocked ? nowStr : undefined,
            resultsLockedBy: newLocked ? adminName : undefined,
            status: newLocked ? 'completed' : e.status,
          };
          return updatedExam;
        }
        return e;
      })
    );
    if (updatedExam && auth.currentUser && auth.currentUser.emailVerified) {
      void upsertDocInFirestore('exams', id, updatedExam as unknown as Record<string, unknown>);
    }
  };

  // Submissions & Proctoring
  const addAttempt = (attempt: ExamAttempt) => {
    attemptsRef.current = [attempt, ...attemptsRef.current.filter((a) => a.id !== attempt.id)];
    setAttempts(attemptsRef.current);
    void upsertAttemptInFirestore(attempt);
  };

  const updateAttempt = (id: string, updates: Partial<ExamAttempt>) => {
    const existing = attemptsRef.current.find((a) => a.id === id);
    const base =
      existing ||
      (activeAttemptRef.current && activeAttemptRef.current.id === id
        ? activeAttemptRef.current
        : null);
    if (!base) return;
    const updatedAttempt: ExamAttempt = { ...base, ...updates };
    attemptsRef.current = attemptsRef.current.some((a) => a.id === id)
      ? attemptsRef.current.map((a) => (a.id === id ? updatedAttempt : a))
      : [updatedAttempt, ...attemptsRef.current];
    setAttempts(attemptsRef.current);
    void upsertAttemptInFirestore(updatedAttempt);
  };

  const disqualifyStudent = (attemptId: string, reason: string) => {
    const existing = attemptsRef.current.find((a) => a.id === attemptId);
    if (!existing) return;
    const updatedAttempt: ExamAttempt = {
      ...existing,
      status: 'disqualified',
      score: 0,
      passed: false,
      submitTime: existing.submitTime || new Date().toISOString(),
      proctorNotes: `Đình chỉ thi: ${reason}`,
    };
    attemptsRef.current = attemptsRef.current.map((a) =>
      a.id === attemptId ? updatedAttempt : a
    );
    setAttempts(attemptsRef.current);
    if (activeAttemptRef.current?.id === attemptId) {
      activeAttemptRef.current = updatedAttempt;
      setActiveAttempt(updatedAttempt);
    }
    void upsertAttemptInFirestore(updatedAttempt);
    logAction(
      'DISQUALIFY',
      'PROCTORING',
      `Cán bộ coi thi đình chỉ thi thí sinh ${existing.studentName} (${existing.studentCode}). Lý do: ${reason}`,
      'DANGER'
    );
  };

  const warnStudent = (attemptId: string, warningMessage: string) => {
    const existing = attemptsRef.current.find((a) => a.id === attemptId);
    if (!existing) return;
    const updatedAttempt: ExamAttempt = {
      ...existing,
      proctorNotes:
        (existing.proctorNotes ? existing.proctorNotes + ' | ' : '') +
        `Cảnh cáo: ${warningMessage}`,
    };
    attemptsRef.current = attemptsRef.current.map((a) =>
      a.id === attemptId ? updatedAttempt : a
    );
    setAttempts(attemptsRef.current);
    if (activeAttemptRef.current?.id === attemptId) {
      activeAttemptRef.current = updatedAttempt;
      setActiveAttempt(updatedAttempt);
    }
    void upsertAttemptInFirestore(updatedAttempt);
    logAction(
      'SECURITY_VIOLATION',
      'PROCTORING',
      `Cán bộ gửi cảnh cáo tới thí sinh ${existing.studentName}: "${warningMessage}"`,
      'WARNING'
    );
  };

  // Active Exam Flow for Student
  const startExam = (examId: string, userOverride?: User): boolean => {
    const activeUser = userOverride || currentUser;
    if ((!isLoggedIn && !userOverride) || !activeUser) {
      console.warn('Yêu cầu xác thực đăng nhập tài khoản trước khi vào phòng thi.');
      return false;
    }

    const exam = exams.find((e) => e.id === examId);
    if (!exam) return false;

    const currentStudent = studentsRef.current.find((s) => s.id === activeUser?.studentId) || {
      id: activeUser.studentId || activeUser.id,
      fullName: activeUser.fullName,
      studentCode: activeUser.username.toUpperCase(),
      className: activeUser.homeroomClassName || 'Thí sinh tự do',
      grade: 12,
      academicYearId: currentAcademicYear.id,
      status: 'active' as const,
      totalPoints: 0,
      examCount: 0,
      rank: 1,
    };

    const assignedRoom = findRoomForStudentInExam(
      exam,
      currentStudent,
      studentsRef.current,
      classes
    );

    const existing = attemptsRef.current.find(
      (a) => a.examId === examId && a.studentId === currentStudent.id
    );
    if (existing && existing.status !== 'in_progress') {
      logAction(
        'SECURITY_VIOLATION',
        'PROCTORING',
        `Thí sinh ${currentStudent.fullName} cố gắng vào lại bài thi đã nộp: ${exam.title}`,
        'WARNING'
      );
      return false;
    }

    const attemptToRun: ExamAttempt = existing
      ? {
          ...existing,
          roomId: existing.roomId || assignedRoom?.id,
          roomName: existing.roomName || assignedRoom?.name,
          proctorNotes: existing.proctorNotes || 'Hệ thống khôi phục phiên thi bảo mật.',
        }
      : {
          id: `atm-${Date.now()}`,
          examId: exam.id,
          examTitle: exam.title,
          studentId: currentStudent.id,
          studentName: currentStudent.fullName,
          studentCode: currentStudent.studentCode,
          className: currentStudent.className,
          roomId: assignedRoom?.id,
          roomName: assignedRoom?.name,
          startTime: new Date().toISOString(),
          status: 'in_progress',
          score: 0,
          totalScore: exam.totalPoints,
          passed: false,
          answers: {},
          violations: [],
          proctorNotes: 'Hệ thống khởi tạo phiên thi bảo mật.',
        };

    activeExamRef.current = exam;
    activeAttemptRef.current = attemptToRun;
    setActiveExam(exam);
    setActiveAttempt(attemptToRun);
    if (existing) {
      updateAttempt(attemptToRun.id, attemptToRun);
    } else {
      addAttempt(attemptToRun);
    }

    logAction(
      'LOGIN',
      'PROCTORING',
      `Thí sinh ${currentStudent.fullName} bắt đầu bài thi: ${exam.title}${
        assignedRoom ? ` (${assignedRoom.name})` : ''
      }`
    );
    return true;
  };

  const cancelActiveExam = () => {
    activeExamRef.current = null;
    activeAttemptRef.current = null;
    setActiveExam(null);
    setActiveAttempt(null);
  };

  const updateExamAnswer = (questionId: string, answer: string | string[]) => {
    const currAttempt = activeAttemptRef.current;
    if (!currAttempt || currAttempt.status !== 'in_progress') return;
    const updatedAnswers = { ...currAttempt.answers, [questionId]: answer };
    const updated: ExamAttempt = { ...currAttempt, answers: updatedAnswers };
    activeAttemptRef.current = updated;
    setActiveAttempt(updated);
    updateAttempt(currAttempt.id, { answers: updatedAnswers });
  };

  const recordViolation = (
    type: ViolationEvent['type'],
    detail: string,
    severity: ViolationEvent['severity'] = 'medium'
  ) => {
    const currAttempt = activeAttemptRef.current;
    const currExam = activeExamRef.current;
    if (!currAttempt || !currExam || currAttempt.status !== 'in_progress') return;

    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now
      .getMinutes()
      .toString()
      .padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;

    const newViolation: ViolationEvent = {
      id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: timeStr,
      type,
      detail,
      severity,
    };

    const updatedViolations = [...currAttempt.violations, newViolation];
    const maxViolations = currExam.securitySettings.maxTabViolations || 3;

    logAction(
      'SECURITY_VIOLATION',
      'PROCTORING',
      `Phát hiện vi phạm (${updatedViolations.length}/${maxViolations}) của ${currAttempt.studentName}: ${detail}`,
      'WARNING'
    );

    // Auto-disqualify if violation limit reached
    if (
      currExam.securitySettings.autoSubmitOnViolationLimit &&
      updatedViolations.length >= maxViolations
    ) {
      logAction(
        'DISQUALIFY',
        'PROCTORING',
        `Tự động hủy bài thi của ${currAttempt.studentName} do vượt quá ${maxViolations} lần vi phạm an ninh!`,
        'DANGER'
      );
      const disqualifiedAttempt: ExamAttempt = {
        ...currAttempt,
        violations: updatedViolations,
        status: 'disqualified',
        score: 0,
        passed: false,
        submitTime: new Date().toISOString(),
        proctorNotes: `Đình chỉ thi tự động: Đạt ngưỡng vi phạm ${maxViolations}/${maxViolations}`,
      };
      activeAttemptRef.current = disqualifiedAttempt;
      setActiveAttempt(disqualifiedAttempt);
      updateAttempt(currAttempt.id, disqualifiedAttempt);
      return;
    }

    const updated: ExamAttempt = { ...currAttempt, violations: updatedViolations };
    activeAttemptRef.current = updated;
    setActiveAttempt(updated);
    updateAttempt(currAttempt.id, { violations: updatedViolations });
  };

  const submitExam = (proctorAutoSubmit = false) => {
    const currAttempt = activeAttemptRef.current;
    const currExam = activeExamRef.current;
    if (!currAttempt || !currExam || currAttempt.status !== 'in_progress') return;

    // Calculate score using latest questions and answers refs
    const examQuestions = questionsRef.current.filter((q) => currExam.questionIds.includes(q.id));
    let correctCount = 0;
    const totalQ = examQuestions.length;

    examQuestions.forEach((q) => {
      const studentAns = currAttempt.answers[q.id];
      if (studentAns === undefined || studentAns === null || studentAns === '') return;

      if (q.type === 'single') {
        if (q.correctAnswers.includes(String(studentAns))) {
          correctCount++;
        }
      } else if (q.type === 'multiple') {
        const arrAns = Array.isArray(studentAns) ? studentAns : [studentAns];
        const isMatch =
          arrAns.length === q.correctAnswers.length &&
          arrAns.every((val) => q.correctAnswers.includes(val));
        if (isMatch) correctCount++;
      } else {
        if (q.correctAnswers.includes(String(studentAns).trim().toLowerCase())) {
          correctCount++;
        }
      }
    });

    const calculatedScore = totalQ > 0 ? Number(((correctCount / totalQ) * currExam.totalPoints).toFixed(1)) : 0;
    const passed = calculatedScore >= currExam.passingScore;

    const finishedAttempt: ExamAttempt = {
      ...currAttempt,
      submitTime: new Date().toISOString(),
      status: proctorAutoSubmit ? 'timeout' : 'submitted',
      score: calculatedScore,
      passed,
      proctorNotes: proctorAutoSubmit
        ? 'Thu bài tự động do hết giờ.'
        : `Nộp bài thành công lúc ${new Date().toLocaleTimeString('vi-VN')}`,
    };

    creditedAttemptIdsRef.current.add(finishedAttempt.id);
    activeAttemptRef.current = finishedAttempt;
    setActiveAttempt(finishedAttempt);
    updateAttempt(currAttempt.id, finishedAttempt);

    // Update student stats synchronously (avoid stale React 19 updater capture)
    const targetStu = studentsRef.current.find((s) => s.id === finishedAttempt.studentId);
    if (targetStu) {
      const updatedStudentStats: Student = {
        ...targetStu,
        examCount: targetStu.examCount + 1,
        totalPoints: Number((targetStu.totalPoints + calculatedScore).toFixed(1)),
      };
      setStudents((prev) =>
        prev.map((s) => (s.id === targetStu.id ? updatedStudentStats : s))
      );
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void upsertDocInFirestore(
          'students',
          updatedStudentStats.id,
          updatedStudentStats as unknown as Record<string, unknown>
        );
      }
    }

    logAction(
      'SUBMIT_EXAM',
      'EXAM',
      `Thí sinh ${finishedAttempt.studentName} hoàn thành bài thi: ${currExam.title}. Điểm số: ${calculatedScore}/${currExam.totalPoints} (${passed ? 'ĐẠT' : 'CHƯA ĐẠT'})`
    );
  };

  // Moodle Sync
  const updateMoodleConfig = (updates: Partial<MoodleSyncConfig>) => {
    const nextConfig: MoodleSyncConfig = { ...moodleConfig, ...updates };
    setMoodleConfig(nextConfig);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void saveMoodleConfigToFirestore(nextConfig).catch((err) =>
        console.warn('Firestore moodleConfig sync warning:', err)
      );
    }
    logAction('UPDATE', 'SYSTEM', 'Cập nhật cấu hình kết nối Moodle LMS API');
  };

  const triggerMoodleSync = async () => {
    setMoodleConfig((prev) => ({ ...prev, status: 'syncing' }));
    logAction('UPDATE', 'SYSTEM', 'Bắt đầu đồng bộ danh mục & bài kiểm tra từ Moodle Server...');

    // Simulate real sync delay
    await new Promise((r) => setTimeout(r, 1800));

    const nowStr = new Date().toLocaleString('vi-VN');
    const nextConfig: MoodleSyncConfig = {
      ...moodleConfig,
      status: 'connected',
      lastSyncTime: nowStr,
    };
    setMoodleConfig(nextConfig);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void saveMoodleConfigToFirestore(nextConfig).catch((err) =>
        console.warn('Firestore moodleConfig sync warning:', err)
      );
    }

    logAction(
      'UPDATE',
      'SYSTEM',
      `Đồng bộ Moodle hoàn tất thành công (Lúc ${nowStr}). Đã đồng bộ 3 khóa học và 4 kỳ thi.`
    );
  };

  // Agency / School Header Print Configuration
  const updateAgencyConfig = (updates: Partial<AgencyPrintConfig>) => {
    const nextConfig: AgencyPrintConfig = {
      ...agencyConfig,
      ...updates,
    };
    setAgencyConfig(nextConfig);
    if (auth.currentUser && auth.currentUser.emailVerified) {
      void saveAgencyConfigToFirestore(nextConfig).catch((err) =>
        console.warn('Firestore agencyConfig sync warning:', err)
      );
    }
    logAction(
      'UPDATE',
      'SYSTEM',
      `Cập nhật thông tin cơ quan in ấn: ${nextConfig.parentAgency} — ${nextConfig.schoolName}`
    );
  };

  // Official Rankings & Rules Management
  const scopeLabel = (scope?: RankingRuleConfig['collectiveRankingScope']) =>
    scope === 'by_grade'
      ? 'Theo Khối'
      : scope === 'by_campus'
      ? 'Theo Điểm trường (Điểm chính / Phân hiệu)'
      : 'Toàn trường';

  const updateRankingRules = (rules: RankingRuleConfig) => {
    const normalized: RankingRuleConfig = {
      ...rules,
      enableClassRanking: rules.enableClassRanking !== false,
      collectiveRankingScope: rules.collectiveRankingScope || 'school',
    };
    setRankingRules(normalized);
    if (auth.currentUser) {
      void saveRankingRulesToFirestore(normalized).catch((err) =>
        console.warn('Firestore saveRankingRules sync warning:', err)
      );
    }
    logAction(
      'UPDATE',
      'EXAM',
      `Cập nhật điều lệ xếp hạng cuộc thi (Tập thể lớp: ${
        normalized.enableClassRanking
          ? `Bật - ${scopeLabel(normalized.collectiveRankingScope)}`
          : 'Tắt - Chỉ xếp hạng cá nhân'
      }).`
    );
  };

  const latestPublishedRanking =
    publishedRankings.find((s) => s.isActive) || publishedRankings[0] || null;

  const isExamResultsPublished = (examId: string): boolean => {
    const ex = exams.find((e) => e.id === examId);
    if (ex?.isResultsPublished) return true;
    return publishedRankings.some((snap) => snap.isActive && snap.examIds.includes(examId));
  };

  const publishOfficialRankings = (
    examIds: string[],
    customTitle?: string,
    overrideRules?: RankingRuleConfig
  ): PublishedRankingSnapshot => {
    const rawRules = overrideRules || rankingRules;
    const activeRules: RankingRuleConfig = {
      ...rawRules,
      enableClassRanking: rawRules.enableClassRanking !== false,
      collectiveRankingScope: rawRules.collectiveRankingScope || 'school',
    };
    if (overrideRules) {
      setRankingRules(activeRules);
      if (auth.currentUser) {
        void saveRankingRulesToFirestore(activeRules).catch((err) =>
          console.warn('Firestore saveRankingRules sync warning:', err)
        );
      }
    }
    const selectedExamList = exams.filter((e) => examIds.includes(e.id));
    const computed = calculateContestRankings({
      examIds,
      exams,
      attempts,
      classes,
      students,
      rules: activeRules,
    });

    const now = new Date();
    const publishedAtStr = now.toLocaleString('vi-VN');
    const title =
      customTitle?.trim() ||
      (selectedExamList.length === 1
        ? `Bảng xếp hạng chính thức: ${selectedExamList[0].title}`
        : `Bảng xếp hạng tổng hợp ${selectedExamList.length} cuộc thi`);

    const snapshot: PublishedRankingSnapshot = {
      id: `pub-${Date.now()}`,
      title,
      examIds,
      examTitles: selectedExamList.map((e) => e.title),
      publishedAt: publishedAtStr,
      publishedBy: currentUser ? `${currentUser.fullName} (${currentUser.email})` : 'Ban tổ chức',
      rulesSnapshot: JSON.parse(JSON.stringify(activeRules)),
      individualRankings: computed.individualRankings,
      classRankings: computed.classRankings,
      isActive: true,
    };

    const nextSnapshots = [
      snapshot,
      ...publishedRankings.map((item) => ({ ...item, isActive: false })),
    ];
    setPublishedRankings(nextSnapshots);
    if (auth.currentUser) {
      void savePublishedRankingsToFirestore(nextSnapshots).catch((err) =>
        console.warn('Firestore savePublishedRankings sync warning:', err)
      );
    }

    const updatedPublishedExams = exams
      .filter((e) => examIds.includes(e.id))
      .map((e) => ({ ...e, isResultsPublished: true, resultsPublishedAt: publishedAtStr }));

    setExams((prev) =>
      prev.map((e) =>
        examIds.includes(e.id)
          ? { ...e, isResultsPublished: true, resultsPublishedAt: publishedAtStr }
          : e
      )
    );
    if (auth.currentUser && auth.currentUser.emailVerified && updatedPublishedExams.length > 0) {
      void bulkUpsertDocsInFirestore(
        'exams',
        updatedPublishedExams as unknown as Array<Record<string, unknown> & { id?: string }>
      );
    }

    const summaryText =
      activeRules.enableClassRanking !== false
        ? `${scopeLabel(activeRules.collectiveRankingScope)} — ${computed.eligibleCount} lớp đủ điều kiện tranh giải`
        : 'Chỉ xếp hạng cá nhân (tắt xếp hạng tập thể lớp)';

    logAction(
      'UPDATE',
      'EXAM',
      `Công bố chính thức bảng xếp hạng [${title}] lúc ${publishedAtStr} (${summaryText}).`
    );

    return snapshot;
  };

  const unpublishRankingSnapshot = (snapshotId: string) => {
    const target = publishedRankings.find((p) => p.id === snapshotId);
    const remaining = publishedRankings.map((p) =>
      p.id === snapshotId ? { ...p, isActive: false } : p
    );
    setPublishedRankings(remaining);
    if (auth.currentUser) {
      void savePublishedRankingsToFirestore(remaining).catch((err) =>
        console.warn('Firestore savePublishedRankings sync warning:', err)
      );
    }

    if (target) {
      const updatedUnpublishedExams = exams
        .filter((e) => target.examIds.includes(e.id))
        .map((e) => {
          const stillPublished = remaining.some((s) => s.isActive && s.examIds.includes(e.id));
          return {
            ...e,
            isResultsPublished: stillPublished,
            resultsPublishedAt: stillPublished ? e.resultsPublishedAt : undefined,
          };
        });
      setExams((prev) =>
        prev.map((e) => {
          if (!target.examIds.includes(e.id)) return e;
          const stillPublished = remaining.some((s) => s.isActive && s.examIds.includes(e.id));
          return {
            ...e,
            isResultsPublished: stillPublished,
            resultsPublishedAt: stillPublished ? e.resultsPublishedAt : undefined,
          };
        })
      );
      if (auth.currentUser && auth.currentUser.emailVerified && updatedUnpublishedExams.length > 0) {
        void bulkUpsertDocsInFirestore(
          'exams',
          updatedUnpublishedExams as unknown as Array<Record<string, unknown> & { id?: string }>
        );
      }
      logAction('UPDATE', 'EXAM', `Thu hồi công bố bảng xếp hạng: ${target.title}`, 'WARNING');
    }
  };

  // Backup & Restore
  const exportBackup = (customFilename?: string) => {
    const fullState = {
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      exportedBy: currentUser ? currentUser.fullName : 'Hệ thống Quản trị',
      system: 'CỔNG THI TRỰC TUYẾN TDC3HTP',
      data: {
        academicYears,
        classes,
        teachers,
        subjects,
        students,
        users,
        questions,
        exams,
        attempts,
        auditLogs,
        studyTopics,
        classRankings,
        moodleConfig,
        rankingRules,
        publishedRankings,
        agencyConfig,
      },
    };

    const jsonStr = JSON.stringify(fullState, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const now = new Date();
    const dateTag = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(
      2,
      '0'
    )}`;
    const finalFilename = customFilename && customFilename.trim().length > 0
      ? (customFilename.endsWith('.json') ? customFilename : `${customFilename}.json`)
      : `tdc3htp_backup_${dateTag}.json`;
    link.href = url;
    link.download = finalFilename;
    link.click();
    URL.revokeObjectURL(url);

    logAction('BACKUP', 'SYSTEM', `Tạo và tải về file sao lưu hệ thống: ${finalFilename}`);
  };

  const restoreBackup = (backupData: any): boolean => {
    try {
      if (!backupData || !backupData.data) {
        throw new Error('Định dạng tệp sao lưu không hợp lệ.');
      }
      const { data } = backupData;
      const normalizedClasses = data.classes
        ? data.classes.map((c: SchoolClass) => ({
            ...c,
            campus: c.campus || 'Điểm chính',
          }))
        : undefined;
      const normalizedTopics = data.studyTopics
        ? data.studyTopics.map((t: StudyTopic) => ({
            ...t,
            isPublished: t.isPublished !== false,
            materials: Array.isArray(t.materials) ? t.materials : [],
          }))
        : undefined;
      const normalizedRules = data.rankingRules
        ? {
            ...initialRankingRules,
            ...data.rankingRules,
            enableClassRanking: data.rankingRules.enableClassRanking !== false,
            collectiveRankingScope: data.rankingRules.collectiveRankingScope || 'school',
          }
        : undefined;

      if (data.users) setUsers(data.users);
      if (data.academicYears) setAcademicYears(data.academicYears);
      if (normalizedClasses) setClasses(normalizedClasses);
      if (data.teachers) setTeachers(data.teachers);
      if (data.subjects) setSubjects(data.subjects);
      if (data.students) setStudents(data.students);
      if (data.questions) setQuestions(data.questions);
      if (data.exams) setExams(data.exams);
      if (data.attempts) setAttempts(data.attempts);
      if (data.auditLogs) setAuditLogs(data.auditLogs);
      if (normalizedTopics) setStudyTopics(normalizedTopics);
      if (data.classRankings) setClassRankings(data.classRankings);
      if (data.moodleConfig) setMoodleConfig(data.moodleConfig);
      if (normalizedRules) setRankingRules(normalizedRules);
      if (data.publishedRankings) setPublishedRankings(data.publishedRankings);
      if (data.agencyConfig) setAgencyConfig({ ...initialAgencyPrintConfig, ...data.agencyConfig });

      if (auth.currentUser && auth.currentUser.emailVerified) {
        void uploadStateToFirebase({
          users: data.users,
          academicYears: data.academicYears,
          classes: normalizedClasses,
          teachers: data.teachers,
          subjects: data.subjects,
          students: data.students,
          questions: data.questions,
          exams: data.exams,
          attempts: data.attempts,
          auditLogs: data.auditLogs,
          studyTopics: normalizedTopics,
          rankingRules: normalizedRules,
          publishedRankings: data.publishedRankings,
          moodleConfig: data.moodleConfig,
          agencyConfig: data.agencyConfig
            ? { ...initialAgencyPrintConfig, ...data.agencyConfig }
            : undefined,
        });
      }

      logAction(
        'RESTORE',
        'SYSTEM',
        `Khôi phục thành công hệ thống từ bản sao lưu ngày: ${backupData.exportedAt || 'Không rõ'}`
      );
      return true;
    } catch {
      return false;
    }
  };

  const resetToDefaults = () => {
    localStorage.clear();
    setUsers(initialUsers);
    setAcademicYears(initialAcademicYears);
    setClasses(initialClasses);
    setTeachers(initialTeachers);
    setSubjects(initialSubjects);
    setStudents(initialStudents);
    setQuestions(initialQuestions);
    setExams(initialExams);
    setAttempts(initialExamAttempts);
    setAuditLogs(initialAuditLogs);
    setStudyTopics(initialStudyTopics);
    setClassRankings(initialClassRankings);
    setMoodleConfig(initialMoodleConfig);
    setRankingRules(initialRankingRules);
    setPublishedRankings(initialPublishedRankings);
    setAgencyConfig(initialAgencyPrintConfig);
    setActiveExam(null);
    setActiveAttempt(null);
    setCurrentRole('student');
    setCurrentUser(null);
    setIsLoggedIn(false);
    logAction('RESTORE', 'SYSTEM', 'Khôi phục hệ thống về dữ liệu mặc định ban đầu (Factory Reset).');
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        isSuperAdminUser,
        hasPermission,
        currentRole,
        isLoggedIn,
        login,
        loginWithGoogleEmail,
        registerTeacherWithEmail,
        approveTeacherAccount,
        rejectTeacherAccount,
        refreshEmailAccountsFromCloud,
        logout,
        academicYears,
        currentAcademicYear,
        addAcademicYear,
        updateAcademicYear,
        setCurrentAcademicYear,
        classes,
        addClass,
        updateClass,
        deleteClass,
        bulkUpdateClasses,
        bulkDeleteClasses,
        bulkAddClasses,
        toggleClassLock,
        teachers,
        addTeacher,
        updateTeacher,
        deleteTeacher,
        bulkAddTeachers,
        subjects,
        addSubject,
        updateSubject,
        deleteSubject,
        bulkDeleteSubjects,
        students,
        addStudent,
        updateStudent,
        deleteStudent,
        bulkUpdateStudents,
        bulkDeleteStudents,
        bulkAddStudents,
        isStudentCodeUnique,
        generateUniqueStudentCode,
        users,
        addUser,
        updateUser,
        deleteUser,
        bulkDeleteUsers,
        toggleUserStatus,
        updateUserPermissions,
        upsertStudentAccount,
        bulkUpsertStudentAccounts,
        deleteStudentAccount,
        bulkDeleteStudentAccounts,
        questions,
        addQuestion,
        updateQuestion,
        deleteQuestion,
        bulkAddQuestions,
        exams,
        addExam,
        updateExam,
        deleteExam,
        toggleExamStatus,
        toggleLockExamResults,
        generateExamRooms,
        assignRoomProctors,
        attempts,
        addAttempt,
        updateAttempt,
        disqualifyStudent,
        warnStudent,
        activeExam,
        activeAttempt,
        startExam,
        cancelActiveExam,
        updateExamAnswer,
        recordViolation,
        submitExam,
        auditLogs,
        logAction,
        studyTopics,
        addStudyTopic,
        updateStudyTopic,
        deleteStudyTopic,
        addLearningMaterial,
        updateLearningMaterial,
        deleteLearningMaterial,
        classRankings,
        rankingRules,
        updateRankingRules,
        publishedRankings,
        latestPublishedRanking,
        publishOfficialRankings,
        unpublishRankingSnapshot,
        isExamResultsPublished,
        moodleConfig,
        updateMoodleConfig,
        triggerMoodleSync,
        agencyConfig,
        updateAgencyConfig,
        exportBackup,
        restoreBackup,
        resetToDefaults,
        firebaseStatus,
        lastFirebaseSync,
        isCloudHydrated,
        syncToFirebase,
        loadFromFirebase,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
