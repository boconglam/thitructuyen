import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  limit,
} from 'firebase/firestore';
import {
  User,
  UserPermissions,
  SubjectItem,
  RankingRuleConfig,
  PublishedRankingSnapshot,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

function clampStr(value: string | undefined, maxLen: number): string {
  return (value || '').trim().slice(0, maxLen);
}

export function buildDefaultPermissions(role: User['role']): UserPermissions {
  const isAdminLevel = role === 'super_admin' || role === 'admin';
  return {
    canManageUsers: isAdminLevel,
    canManageAcademicYears: isAdminLevel,
    canManageClasses: isAdminLevel,
    canManageStudents: isAdminLevel,
    canManageTeachers: isAdminLevel,
    canManageQuestionBank: isAdminLevel || role === 'teacher',
    canCreateExams: isAdminLevel || role === 'teacher',
    canProctorExams: role !== 'student',
    canViewReports: role !== 'student',
    canExportData: isAdminLevel || role === 'teacher',
    canBackupRestore: isAdminLevel,
  };
}

function buildEmailAccountPayload(user: User, syncTimestamp?: string) {
  const emailLower = clampStr(user.email, 160).toLowerCase();
  const payload: Record<string, unknown> = {
    userId: clampStr(user.id, 128),
    email: emailLower,
    fullName: clampStr(user.fullName || emailLower, 160),
    role: user.role,
    status: user.status,
    approvalStatus: user.approvalStatus || 'approved',
    emailVerified: Boolean(user.emailVerified),
    registrationSource: user.registrationSource || 'admin_created',
  };

  if (user.phone) payload.phone = clampStr(user.phone, 32);
  if (user.subject) payload.subject = clampStr(user.subject, 100);
  if (user.homeroomClassName) payload.homeroomClassName = clampStr(user.homeroomClassName, 64);
  if (user.firebaseUid) payload.firebaseUid = clampStr(user.firebaseUid, 128);
  if (user.approvedBy) payload.approvedBy = clampStr(user.approvedBy, 160);
  if (user.approvedAt) payload.approvedAt = clampStr(user.approvedAt, 64);
  if (user.verifiedAt) payload.verifiedAt = clampStr(user.verifiedAt, 64);
  if (user.createdAt) payload.createdAt = clampStr(user.createdAt, 64);
  if (user.lastLogin) payload.lastLogin = clampStr(user.lastLogin, 64);
  if (syncTimestamp) payload._syncedAt = clampStr(syncTimestamp, 64);

  return payload;
}

export async function syncSuperAdminDoc(uid: string, email: string): Promise<void> {
  const cleanEmail = clampStr(email, 160).toLowerCase();
  const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
  const adminPath = `admins/${uid}`;
  try {
    await setDoc(
      doc(db, 'admins', uid),
      {
        uid: clampStr(uid, 128),
        email: cleanEmail,
        role: 'super_admin',
        grantedAt: nowStr,
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, adminPath);
  }

  const emailPath = `emailAccounts/${cleanEmail}`;
  try {
    await setDoc(
      doc(db, 'emailAccounts', cleanEmail),
      {
        userId: 'usr-admin-1',
        email: cleanEmail,
        fullName: 'Super Admin',
        role: 'super_admin',
        status: 'active',
        approvalStatus: 'approved',
        emailVerified: true,
        registrationSource: 'system_seed',
        firebaseUid: clampStr(uid, 128),
        verifiedAt: nowStr,
        lastLogin: nowStr,
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, emailPath);
  }
}

export async function fetchEmailAccountFromFirestore(email: string): Promise<User | null> {
  const cleanEmail = clampStr(email, 160).toLowerCase();
  if (!cleanEmail) return null;
  const docPath = `emailAccounts/${cleanEmail}`;
  try {
    const snap = await getDoc(doc(db, 'emailAccounts', cleanEmail));
    if (!snap.exists()) return null;
    const data = snap.data();
    const role = (data.role || 'teacher') as User['role'];
    return {
      id: String(data.userId || `usr-${cleanEmail}`),
      username: cleanEmail.split('@')[0],
      fullName: String(data.fullName || cleanEmail),
      email: cleanEmail,
      phone: data.phone ? String(data.phone) : '',
      role,
      isSuperAdmin: role === 'super_admin' || cleanEmail === 'boconglam@gmail.com',
      status: (data.status || 'locked') as User['status'],
      emailVerified: Boolean(data.emailVerified),
      verifiedAt: data.verifiedAt ? String(data.verifiedAt) : undefined,
      approvalStatus: (data.approvalStatus || 'pending_approval') as User['approvalStatus'],
      approvedBy: data.approvedBy ? String(data.approvedBy) : undefined,
      approvedAt: data.approvedAt ? String(data.approvedAt) : undefined,
      registrationSource: (data.registrationSource || 'self_registered') as User['registrationSource'],
      subject: data.subject ? String(data.subject) : undefined,
      homeroomClassName: data.homeroomClassName ? String(data.homeroomClassName) : undefined,
      firebaseUid: data.firebaseUid ? String(data.firebaseUid) : undefined,
      createdAt: String(data.createdAt || new Date().toISOString().slice(0, 10)),
      lastLogin: data.lastLogin ? String(data.lastLogin) : undefined,
      permissions: buildDefaultPermissions(role),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
    return null;
  }
}

export async function fetchAllEmailAccountsFromFirestore(): Promise<User[]> {
  const colPath = 'emailAccounts';
  try {
    const q = query(collection(db, colPath), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const email = String(data.email || d.id).toLowerCase();
      const role = (data.role || 'teacher') as User['role'];
      return {
        id: String(data.userId || `usr-${email}`),
        username: email.split('@')[0],
        fullName: String(data.fullName || email),
        email,
        phone: data.phone ? String(data.phone) : '',
        role,
        isSuperAdmin: role === 'super_admin' || email === 'boconglam@gmail.com',
        status: (data.status || 'locked') as User['status'],
        emailVerified: Boolean(data.emailVerified),
        verifiedAt: data.verifiedAt ? String(data.verifiedAt) : undefined,
        approvalStatus: (data.approvalStatus || 'approved') as User['approvalStatus'],
        approvedBy: data.approvedBy ? String(data.approvedBy) : undefined,
        approvedAt: data.approvedAt ? String(data.approvedAt) : undefined,
        registrationSource: (data.registrationSource || 'admin_created') as User['registrationSource'],
        subject: data.subject ? String(data.subject) : undefined,
        homeroomClassName: data.homeroomClassName ? String(data.homeroomClassName) : undefined,
        firebaseUid: data.firebaseUid ? String(data.firebaseUid) : undefined,
        createdAt: String(data.createdAt || new Date().toISOString().slice(0, 10)),
        lastLogin: data.lastLogin ? String(data.lastLogin) : undefined,
        permissions: buildDefaultPermissions(role),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
    return [];
  }
}

export async function submitSelfTeacherRegistrationInFirestore(user: User): Promise<void> {
  const emailLower = clampStr(user.email, 160).toLowerCase();
  const emailPath = `emailAccounts/${emailLower}`;
  const userPath = `users/${user.id}`;
  const emailPayload = buildEmailAccountPayload({
    ...user,
    email: emailLower,
    role: 'teacher',
    status: 'locked',
    approvalStatus: 'pending_approval',
    emailVerified: true,
    registrationSource: 'self_registered',
  });

  try {
    await setDoc(doc(db, 'emailAccounts', emailLower), emailPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, emailPath);
  }

  try {
    await setDoc(doc(db, 'users', user.id), {
      ...user,
      email: emailLower,
      role: 'teacher',
      status: 'locked',
      approvalStatus: 'pending_approval',
      emailVerified: true,
      registrationSource: 'self_registered',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }
}

export async function markPrecreatedEmailVerifiedInFirestore(
  email: string,
  firebaseUid: string,
  verifiedAt: string,
  lastLogin: string
): Promise<void> {
  const emailLower = clampStr(email, 160).toLowerCase();
  const emailPath = `emailAccounts/${emailLower}`;
  try {
    await updateDoc(doc(db, 'emailAccounts', emailLower), {
      emailVerified: true,
      firebaseUid: clampStr(firebaseUid, 128),
      verifiedAt: clampStr(verifiedAt, 64),
      lastLogin: clampStr(lastLogin, 64),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, emailPath);
  }
}

export async function upsertUserAndEmailAccountInFirestore(user: User): Promise<void> {
  const emailLower = clampStr(user.email, 160).toLowerCase();
  if (!emailLower) return;
  const emailPath = `emailAccounts/${emailLower}`;
  const userPath = `users/${user.id}`;
  try {
    await setDoc(
      doc(db, 'emailAccounts', emailLower),
      buildEmailAccountPayload({ ...user, email: emailLower }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, emailPath);
  }

  try {
    await setDoc(
      doc(db, 'users', user.id),
      { ...user, email: emailLower },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function deleteUserAndEmailAccountInFirestore(
  userId: string,
  email: string
): Promise<void> {
  const emailLower = clampStr(email, 160).toLowerCase();
  if (emailLower && emailLower !== 'boconglam@gmail.com') {
    const emailPath = `emailAccounts/${emailLower}`;
    try {
      await deleteDoc(doc(db, 'emailAccounts', emailLower));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, emailPath);
    }
  }
  if (userId && userId !== 'usr-admin-1') {
    const userPath = `users/${userId}`;
    try {
      await deleteDoc(doc(db, 'users', userId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, userPath);
    }
  }
}

function buildSubjectPayload(subject: SubjectItem, syncTimestamp?: string) {
  const payload: Record<string, unknown> = {
    id: clampStr(subject.id, 128),
    code: clampStr(subject.code.toUpperCase(), 32),
    name: clampStr(subject.name, 100),
    status: subject.status === 'inactive' ? 'inactive' : 'active',
  };
  if (subject.department) payload.department = clampStr(subject.department, 100);
  if (subject.description) payload.description = clampStr(subject.description, 300);
  if (subject.createdAt) payload.createdAt = clampStr(subject.createdAt, 64);
  if (syncTimestamp) payload._syncedAt = clampStr(syncTimestamp, 64);
  return payload;
}

export async function upsertSubjectInFirestore(subject: SubjectItem): Promise<void> {
  const docId = clampStr(subject.id, 128);
  if (!docId) return;
  const docPath = `subjects/${docId}`;
  try {
    await setDoc(doc(db, 'subjects', docId), buildSubjectPayload(subject));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteSubjectInFirestore(subjectId: string): Promise<void> {
  const docId = clampStr(subjectId, 128);
  if (!docId) return;
  const docPath = `subjects/${docId}`;
  try {
    await deleteDoc(doc(db, 'subjects', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchSubjectsFromFirestore(): Promise<SubjectItem[]> {
  const colPath = 'subjects';
  try {
    const snap = await getDocs(query(collection(db, colPath), limit(250)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        code: String(data.code || ''),
        name: String(data.name || ''),
        department: data.department ? String(data.department) : undefined,
        description: data.description ? String(data.description) : undefined,
        status: data.status === 'inactive' ? 'inactive' : 'active',
        createdAt: String(data.createdAt || new Date().toISOString().slice(0, 10)),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
    return [];
  }
}

export async function saveRankingRulesToFirestore(rules: RankingRuleConfig): Promise<void> {
  const docPath = 'system/rankingRules';
  try {
    await setDoc(doc(db, 'system', 'rankingRules'), {
      ...rules,
      enableClassRanking: rules.enableClassRanking !== false,
      _syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function savePublishedRankingsToFirestore(
  snapshots: PublishedRankingSnapshot[]
): Promise<void> {
  const docPath = 'system/publishedRankings';
  try {
    await setDoc(doc(db, 'system', 'publishedRankings'), {
      snapshots,
      _syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function uploadStateToFirebase(state: {
  users?: User[];
  subjects?: SubjectItem[];
  academicYears?: any[];
  classes?: any[];
  students?: any[];
  teachers?: any[];
  questions?: any[];
  exams?: any[];
  attempts?: any[];
  auditLogs?: any[];
  rankingRules?: any;
  publishedRankings?: any[];
}) {
  const syncTimestamp = new Date().toISOString();
  try {
    // 1. Sync system metadata snapshot
    await setDoc(doc(db, 'system', 'metadata'), {
      updatedAt: syncTimestamp,
      version: '2.0.0',
      syncedBy: 'boconglam@gmail.com',
      database: 'wise-compiler-761jg',
    });

    if (state.rankingRules) {
      await setDoc(doc(db, 'system', 'rankingRules'), {
        ...state.rankingRules,
        _syncedAt: syncTimestamp,
      });
    }

    if (state.publishedRankings) {
      await setDoc(doc(db, 'system', 'publishedRankings'), {
        snapshots: state.publishedRankings,
        _syncedAt: syncTimestamp,
      });
    }

    if (state.users && state.users.length > 0) {
      for (const u of state.users) {
        if (u.email) {
          const emailLower = clampStr(u.email, 160).toLowerCase();
          await setDoc(
            doc(db, 'emailAccounts', emailLower),
            buildEmailAccountPayload(u, syncTimestamp),
            { merge: true }
          );
        }
        const docId = clampStr(u.id, 128);
        if (docId) {
          await setDoc(doc(db, 'users', docId), { ...u, _syncedAt: syncTimestamp }, { merge: true });
        }
      }
    }

    if (state.subjects && state.subjects.length > 0) {
      for (const s of state.subjects) {
        const docId = clampStr(s.id, 128);
        if (docId) {
          await setDoc(doc(db, 'subjects', docId), buildSubjectPayload(s, syncTimestamp), {
            merge: true,
          });
        }
      }
    }

    // 2. Sync main collections
    const collectionsToSync: Array<{ name: string; items?: any[] }> = [
      { name: 'academicYears', items: state.academicYears },
      { name: 'classes', items: state.classes },
      { name: 'students', items: state.students },
      { name: 'teachers', items: state.teachers },
      { name: 'questions', items: state.questions },
      { name: 'exams', items: state.exams },
      { name: 'attempts', items: state.attempts },
      { name: 'auditLogs', items: state.auditLogs?.slice(0, 50) },
    ];

    for (const col of collectionsToSync) {
      if (col.items && col.items.length > 0) {
        for (const item of col.items) {
          const docId = String(item.id || item.code || Math.random().toString(36).substring(2));
          await setDoc(doc(db, col.name, docId), { ...item, _syncedAt: syncTimestamp }, { merge: true });
        }
      }
    }

    return { success: true, timestamp: syncTimestamp };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'system/metadata');
    return { success: false, error };
  }
}

export async function loadStateFromFirebase() {
  try {
    const results: Record<string, any[]> = {};
    const collectionsToLoad = ['subjects', 'academicYears', 'classes', 'students', 'teachers', 'questions', 'exams', 'attempts', 'auditLogs'];

    for (const colName of collectionsToLoad) {
      const snap = await getDocs(query(collection(db, colName), limit(250)));
      results[colName] = snap.docs.map((d) => d.data());
    }

    return results;
  } catch (error) {
    console.warn('Could not load from Firebase, falling back to local storage:', error);
    return null;
  }
}
