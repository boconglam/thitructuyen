import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  where,
  limit,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import {
  User,
  UserRole,
  UserPermissions,
  SubjectItem,
  RankingRuleConfig,
  PublishedRankingSnapshot,
  StudyTopic,
  LearningMaterial,
  MoodleSyncConfig,
  Student,
  Exam,
  ExamAttempt,
  Question,
  SchoolClass,
  AcademicYear,
  AgencyPrintConfig,
} from '../types';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function clampStr(value: string | undefined, maxLen: number): string {
  return (value || '').trim().slice(0, maxLen);
}

export function sanitizeDocId(rawId: string): string {
  return String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
}

export function buildStudentAuthKey(prefix: 'u' | 'c', rawValue: string): string {
  const clean = String(rawValue || '').trim().toLowerCase();
  if (!clean) return '';
  let encoded = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (/^[a-z0-9_-]$/.test(ch)) {
      encoded += ch;
    } else {
      encoded += `_x${clean.charCodeAt(i).toString(16)}_`;
    }
  }
  return `${prefix}_${encoded}`.slice(0, 128);
}

function sha256HexFallback(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const rotr = (v: number, n: number) => (v >>> n) | (v << (32 - n));
  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

async function hashPasswordWithSalt(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  return sha256HexFallback(input);
}

function generateSaltHex(): string {
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const bytes = new Uint8Array(8);
      crypto.getRandomValues(bytes);
      return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`.slice(0, 16).padEnd(16, '0');
}

export interface StudentAuthRecord {
  authKey: string;
  userId: string;
  username: string;
  passwordHash: string;
  passwordSalt: string;
  role: 'student' | 'proctor';
  status: 'active' | 'locked';
  fullName: string;
  studentId?: string;
  studentCode?: string;
  classId?: string;
  className?: string;
  updatedAt?: string;
}

export async function upsertStudentAuthInFirestore(
  user: User,
  linkedStudent?: Student,
  syncTimestamp?: string
): Promise<void> {
  if (user.role !== 'student' && user.role !== 'proctor') return;
  const cleanUsername = clampStr(user.username, 128).toLowerCase();
  if (!cleanUsername) return;

  const passwordToHash = (user.password ?? '123456').trim();
  const passwordSalt = generateSaltHex();
  const passwordHash = await hashPasswordWithSalt(passwordToHash, passwordSalt);
  const nowStr = syncTimestamp || new Date().toISOString();

  const buildPayload = (authKey: string): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      authKey,
      userId: clampStr(user.id, 128),
      username: cleanUsername,
      passwordHash,
      passwordSalt,
      role: user.role,
      status: user.status === 'locked' ? 'locked' : 'active',
      fullName: clampStr(linkedStudent?.fullName || user.fullName || cleanUsername, 160),
      updatedAt: clampStr(nowStr, 64),
    };
    const effectiveStudentId = user.studentId || linkedStudent?.id;
    const effectiveStudentCode = linkedStudent?.studentCode;
    const effectiveClassId = linkedStudent?.classId;
    const effectiveClassName = linkedStudent?.className || user.homeroomClassName;
    if (effectiveStudentId) payload.studentId = clampStr(effectiveStudentId, 128);
    if (effectiveStudentCode) payload.studentCode = clampStr(effectiveStudentCode, 64);
    if (effectiveClassId) payload.classId = clampStr(effectiveClassId, 128);
    if (effectiveClassName) payload.className = clampStr(effectiveClassName, 64);
    if (syncTimestamp) payload._syncedAt = clampStr(syncTimestamp, 64);
    return payload;
  };

  const keysToWrite = new Set<string>();
  const usernameKey = buildStudentAuthKey('u', cleanUsername);
  if (usernameKey) keysToWrite.add(usernameKey);

  if (user.role === 'student' && linkedStudent?.studentCode) {
    const codeKey = buildStudentAuthKey('c', linkedStudent.studentCode);
    if (codeKey) keysToWrite.add(codeKey);
  }

  for (const key of keysToWrite) {
    try {
      await setDoc(doc(db, 'studentAuth', key), buildPayload(key));
    } catch (err) {
      console.warn(`Firestore studentAuth (${key}) sync warning:`, err);
    }
  }
}

export async function deleteStudentAuthInFirestore(params: {
  username?: string;
  studentCode?: string;
}): Promise<void> {
  const keysToDelete: string[] = [];
  if (params.username) {
    const uk = buildStudentAuthKey('u', params.username);
    if (uk) keysToDelete.push(uk);
  }
  if (params.studentCode) {
    const ck = buildStudentAuthKey('c', params.studentCode);
    if (ck) keysToDelete.push(ck);
  }
  for (const key of keysToDelete) {
    try {
      await deleteDoc(doc(db, 'studentAuth', key));
    } catch (err) {
      console.warn(`Firestore studentAuth delete (${key}) warning:`, err);
    }
  }
}

export async function syncAllStudentAuthInFirestore(
  users: User[],
  students: Student[],
  syncTimestamp?: string
): Promise<void> {
  const studentById = new Map<string, Student>();
  students.forEach((s) => studentById.set(s.id, s));

  for (const u of users) {
    if (u.role === 'student' || u.role === 'proctor') {
      const linked = u.studentId ? studentById.get(u.studentId) : undefined;
      await upsertStudentAuthInFirestore(u, linked, syncTimestamp);
    }
  }
}

export async function verifyStudentAuthFromFirestore(
  identifier: string,
  password: string
): Promise<{
  found: boolean;
  matched?: boolean;
  locked?: boolean;
  record?: StudentAuthRecord;
}> {
  const cleanId = identifier.trim().toLowerCase();
  if (!cleanId) return { found: false };

  const candidateKeys = [
    buildStudentAuthKey('u', cleanId),
    buildStudentAuthKey('c', cleanId),
  ].filter(Boolean);

  for (const key of candidateKeys) {
    try {
      const snap = await getDoc(doc(db, 'studentAuth', key));
      if (!snap.exists()) continue;
      const data = snap.data() as StudentAuthRecord;
      if (data.status === 'locked') {
        return { found: true, matched: false, locked: true, record: data };
      }
      const rawPass = password ?? '';
      const trimmedPass = rawPass.trim();
      const rawHash = await hashPasswordWithSalt(rawPass, data.passwordSalt);
      const trimmedHash =
        trimmedPass !== rawPass ? await hashPasswordWithSalt(trimmedPass, data.passwordSalt) : rawHash;
      const matched = rawHash === data.passwordHash || trimmedHash === data.passwordHash;
      return { found: true, matched, locked: false, record: data };
    } catch {
      // Ignore network/offline error and check next candidate or fallback
    }
  }

  return { found: false };
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function stripSyncField<T extends Record<string, any>>(data: T): T {
  const { _syncedAt, ...rest } = data || {};
  return rest as T;
}

export function buildDefaultPermissions(role: User['role']): UserPermissions {
  const isSuper = role === 'super_admin';
  const isAdminLevel = isSuper || role === 'admin';
  return {
    canManageUsers: isAdminLevel,
    canManageAcademicYears: isAdminLevel,
    canManageClasses: isAdminLevel,
    canManageStudents: isAdminLevel,
    canManageTeachers: isAdminLevel,
    canManageSubjects: isAdminLevel,
    canManageStudyTopics: isAdminLevel || role === 'teacher',
    canManageQuestionBank: isAdminLevel || role === 'teacher',
    canCreateExams: isAdminLevel || role === 'teacher',
    canProctorExams: role !== 'student',
    canViewReports: role !== 'student',
    canExportData: isAdminLevel || role === 'teacher',
    canImportData: isAdminLevel,
    canBackupRestore: isAdminLevel,
    canViewAuditLogs: isAdminLevel,
    canManageMoodle: isAdminLevel,
  };
}

export function mergePermissionsWithDefaults(
  role: User['role'],
  existing?: Partial<UserPermissions> | null
): UserPermissions {
  if (role === 'super_admin') {
    return {
      canManageUsers: true,
      canManageAcademicYears: true,
      canManageClasses: true,
      canManageStudents: true,
      canManageTeachers: true,
      canManageSubjects: true,
      canManageStudyTopics: true,
      canManageQuestionBank: true,
      canCreateExams: true,
      canProctorExams: true,
      canViewReports: true,
      canExportData: true,
      canImportData: true,
      canBackupRestore: true,
      canViewAuditLogs: true,
      canManageMoodle: true,
    };
  }
  const defaults = buildDefaultPermissions(role);
  if (!existing) return defaults;
  return {
    canManageUsers: existing.canManageUsers ?? defaults.canManageUsers,
    canManageAcademicYears: existing.canManageAcademicYears ?? defaults.canManageAcademicYears,
    canManageClasses: existing.canManageClasses ?? defaults.canManageClasses,
    canManageStudents: existing.canManageStudents ?? defaults.canManageStudents,
    canManageTeachers: existing.canManageTeachers ?? defaults.canManageTeachers,
    canManageSubjects: existing.canManageSubjects ?? defaults.canManageSubjects,
    canManageStudyTopics: existing.canManageStudyTopics ?? defaults.canManageStudyTopics,
    canManageQuestionBank: existing.canManageQuestionBank ?? defaults.canManageQuestionBank,
    canCreateExams: existing.canCreateExams ?? defaults.canCreateExams,
    canProctorExams: existing.canProctorExams ?? defaults.canProctorExams,
    canViewReports: existing.canViewReports ?? defaults.canViewReports,
    canExportData: existing.canExportData ?? defaults.canExportData,
    canImportData: existing.canImportData ?? defaults.canImportData,
    canBackupRestore: existing.canBackupRestore ?? defaults.canBackupRestore,
    canViewAuditLogs: existing.canViewAuditLogs ?? defaults.canViewAuditLogs,
    canManageMoodle: existing.canManageMoodle ?? defaults.canManageMoodle,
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

export async function upsertUserAndEmailAccountInFirestore(
  user: User,
  linkedStudent?: Student
): Promise<void> {
  const emailLower = clampStr(user.email, 160).toLowerCase();
  const usesEmailAuth =
    user.role === 'super_admin' || user.role === 'admin' || user.role === 'teacher';

  if (usesEmailAuth && emailLower) {
    const emailPath = `emailAccounts/${emailLower}`;
    try {
      await setDoc(
        doc(db, 'emailAccounts', emailLower),
        buildEmailAccountPayload({ ...user, email: emailLower }),
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, emailPath);
    }
  }

  const userDocId = sanitizeDocId(user.id);
  if (!userDocId) return;
  const userPath = `users/${userDocId}`;
  try {
    await setDoc(
      doc(db, 'users', userDocId),
      stripUndefinedDeep({ ...user, email: emailLower || `${user.username}@student.local` }),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  if (user.role === 'student' || user.role === 'proctor') {
    await upsertStudentAuthInFirestore(user, linkedStudent);
  }
}

export async function deleteUserAndEmailAccountInFirestore(
  userId: string,
  email: string,
  role?: UserRole,
  studentAuthHint?: { username?: string; studentCode?: string }
): Promise<void> {
  const emailLower = clampStr(email, 160).toLowerCase();
  const usesEmailAuth = !role || role === 'super_admin' || role === 'admin' || role === 'teacher';
  if (usesEmailAuth && emailLower && emailLower !== 'boconglam@gmail.com') {
    const emailPath = `emailAccounts/${emailLower}`;
    try {
      await deleteDoc(doc(db, 'emailAccounts', emailLower));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, emailPath);
    }
  }
  const userDocId = sanitizeDocId(userId);
  if (userDocId && userDocId !== 'usr-admin-1') {
    const userPath = `users/${userDocId}`;
    try {
      await deleteDoc(doc(db, 'users', userDocId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, userPath);
    }
  }
  if (studentAuthHint && (role === 'student' || role === 'proctor')) {
    await deleteStudentAuthInFirestore(studentAuthHint);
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
    await setDoc(
      doc(db, 'system', 'rankingRules'),
      stripUndefinedDeep({
        ...rules,
        enableClassRanking: rules.enableClassRanking !== false,
        collectiveRankingScope: rules.collectiveRankingScope || 'school',
        _syncedAt: new Date().toISOString(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function savePublishedRankingsToFirestore(
  snapshots: PublishedRankingSnapshot[]
): Promise<void> {
  const docPath = 'system/publishedRankings';
  try {
    await setDoc(
      doc(db, 'system', 'publishedRankings'),
      stripUndefinedDeep({
        snapshots,
        _syncedAt: new Date().toISOString(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function saveMoodleConfigToFirestore(config: MoodleSyncConfig): Promise<void> {
  const docPath = 'system/moodleConfig';
  try {
    await setDoc(
      doc(db, 'system', 'moodleConfig'),
      stripUndefinedDeep({
        ...config,
        _syncedAt: new Date().toISOString(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function saveAgencyConfigToFirestore(config: AgencyPrintConfig): Promise<void> {
  const docPath = 'system/agencyConfig';
  try {
    await setDoc(
      doc(db, 'system', 'agencyConfig'),
      stripUndefinedDeep({
        parentAgency: clampStr(config.parentAgency, 200),
        schoolName: clampStr(config.schoolName, 200),
        locationName: clampStr(config.locationName, 120),
        defaultSignerTitle: clampStr(config.defaultSignerTitle, 120),
        defaultSignerName: clampStr(config.defaultSignerName, 160),
        scoreSlipDocPrefix: clampStr(config.scoreSlipDocPrefix, 64),
        certificateDocPrefix: clampStr(config.certificateDocPrefix, 64),
        _syncedAt: new Date().toISOString(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function upsertDocInFirestore(
  colName: string,
  rawDocId: string,
  data: Record<string, unknown>
): Promise<void> {
  const docId = sanitizeDocId(rawDocId);
  if (!docId) return;
  try {
    await setDoc(
      doc(db, colName, docId),
      stripUndefinedDeep({
        ...data,
        _syncedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
  } catch (err) {
    console.warn(`Firestore upsert (${colName}/${docId}) warning:`, err);
  }
}

export async function deleteDocFromFirestore(
  colName: string,
  rawDocId: string
): Promise<void> {
  const docId = sanitizeDocId(rawDocId);
  if (!docId) return;
  try {
    await deleteDoc(doc(db, colName, docId));
  } catch (err) {
    console.warn(`Firestore delete (${colName}/${docId}) warning:`, err);
  }
}

export async function bulkUpsertDocsInFirestore(
  colName: string,
  items: Array<Record<string, unknown> & { id?: string; code?: string }>
): Promise<void> {
  if (!items || items.length === 0) return;
  const syncTimestamp = new Date().toISOString();
  for (const item of items) {
    const rawId = String(item.id || item.code || '');
    const docId = sanitizeDocId(rawId);
    if (!docId) continue;
    try {
      await setDoc(
        doc(db, colName, docId),
        stripUndefinedDeep({ ...item, _syncedAt: syncTimestamp }),
        { merge: true }
      );
    } catch (err) {
      console.warn(`Firestore bulkUpsert (${colName}/${docId}) warning:`, err);
    }
  }
}

export async function bulkDeleteDocsFromFirestore(
  colName: string,
  ids: string[]
): Promise<void> {
  if (!ids || ids.length === 0) return;
  for (const rawId of ids) {
    await deleteDocFromFirestore(colName, rawId);
  }
}

function sanitizeMaterialsForFirestore(materials?: LearningMaterial[]): Record<string, unknown>[] {
  if (!Array.isArray(materials)) return [];
  return materials.slice(0, 50).map((m) => {
    const clean: Record<string, unknown> = {
      id: clampStr(m.id, 128),
      title: clampStr(m.title, 200),
      type: m.type || 'website',
      url: clampStr(m.url, 1000),
      addedAt: clampStr(m.addedAt || new Date().toISOString().slice(0, 10), 64),
    };
    if (m.embedUrl) clean.embedUrl = clampStr(m.embedUrl, 1000);
    if (m.sourceName) clean.sourceName = clampStr(m.sourceName, 120);
    if (m.durationOrSize) clean.durationOrSize = clampStr(m.durationOrSize, 80);
    if (m.description) clean.description = clampStr(m.description, 400);
    if (m.addedBy) clean.addedBy = clampStr(m.addedBy, 160);
    return clean;
  });
}

function buildStudyTopicPayload(topic: StudyTopic, syncTimestamp?: string) {
  const materials = Array.isArray(topic.materials) ? topic.materials : [];
  const videoCount = Math.min(
    100,
    Math.trunc(
      materials.length > 0
        ? materials.filter((m) => m.type === 'youtube' || m.type === 'video').length
        : Number(topic.videoCount || 0)
    )
  );
  const docCount = Math.min(
    100,
    Math.trunc(
      materials.length > 0
        ? materials.filter((m) => m.type === 'document' || m.type === 'website').length
        : Number(topic.docCount || 0)
    )
  );

  const payload: Record<string, unknown> = {
    id: clampStr(topic.id, 128),
    title: clampStr(topic.title, 240),
    subject: clampStr(topic.subject, 100),
    grade: Math.max(1, Math.min(12, Math.trunc(Number(topic.grade) || 12))),
    description: clampStr(topic.description || '', 1000),
    docCount: Math.max(0, docCount),
    videoCount: Math.max(0, videoCount),
    tags: Array.isArray(topic.tags)
      ? topic.tags.slice(0, 20).map((t) => clampStr(String(t), 50)).filter(Boolean)
      : [],
    updatedAt: clampStr(topic.updatedAt || new Date().toISOString().slice(0, 10), 64),
    author: clampStr(topic.author || 'Giáo viên', 160),
    isPublished: topic.isPublished !== false,
    materials: sanitizeMaterialsForFirestore(materials),
  };
  if (syncTimestamp) payload._syncedAt = clampStr(syncTimestamp, 64);
  return payload;
}

export async function upsertStudyTopicInFirestore(topic: StudyTopic): Promise<void> {
  const docId = clampStr(topic.id, 128);
  if (!docId) return;
  const docPath = `studyTopics/${docId}`;
  try {
    await setDoc(doc(db, 'studyTopics', docId), buildStudyTopicPayload(topic));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteStudyTopicInFirestore(topicId: string): Promise<void> {
  const docId = clampStr(topicId, 128);
  if (!docId) return;
  const docPath = `studyTopics/${docId}`;
  try {
    await deleteDoc(doc(db, 'studyTopics', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchStudyTopicsFromFirestore(
  includeUnpublished = false
): Promise<StudyTopic[]> {
  const colPath = 'studyTopics';
  try {
    const q = includeUnpublished
      ? query(collection(db, colPath), limit(150))
      : query(collection(db, colPath), where('isPublished', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const materials: LearningMaterial[] = Array.isArray(data.materials)
        ? data.materials.map((m: any) => ({
            id: String(m.id || `mat-${Math.random().toString(36).slice(2, 8)}`),
            title: String(m.title || 'Học liệu'),
            type: (m.type || 'website') as LearningMaterial['type'],
            url: String(m.url || ''),
            embedUrl: m.embedUrl ? String(m.embedUrl) : undefined,
            sourceName: m.sourceName ? String(m.sourceName) : undefined,
            durationOrSize: m.durationOrSize ? String(m.durationOrSize) : undefined,
            description: m.description ? String(m.description) : undefined,
            addedAt: String(m.addedAt || new Date().toISOString().slice(0, 10)),
            addedBy: m.addedBy ? String(m.addedBy) : undefined,
          }))
        : [];
      return {
        id: String(data.id || d.id),
        title: String(data.title || ''),
        subject: String(data.subject || 'Toán học'),
        grade: Number(data.grade || 12),
        description: String(data.description || ''),
        docCount: Number(data.docCount || 0),
        videoCount: Number(data.videoCount || 0),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        updatedAt: String(data.updatedAt || new Date().toISOString().slice(0, 10)),
        author: String(data.author || 'Giáo viên'),
        isPublished: data.isPublished !== false,
        materials,
      };
    });
  } catch {
    return [];
  }
}

export async function uploadStateToFirebase(state: {
  users?: User[];
  subjects?: SubjectItem[];
  studyTopics?: StudyTopic[];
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
  moodleConfig?: MoodleSyncConfig;
  agencyConfig?: AgencyPrintConfig;
}) {
  const syncTimestamp = new Date().toISOString();
  try {
    // 1. Sync system metadata snapshot
    await setDoc(
      doc(db, 'system', 'metadata'),
      {
        initialized: true,
        updatedAt: syncTimestamp,
        version: '2.5.0',
        syncedBy: auth.currentUser?.email || 'boconglam@gmail.com',
        database: firebaseConfig.firestoreDatabaseId || 'default',
        syncedCollections: {
          academicYears: true,
          classes: true,
          teachers: true,
          subjects: true,
          students: true,
          questions: true,
          exams: true,
          attempts: true,
          studyTopics: true,
          users: true,
          auditLogs: true,
          rankingRules: true,
          publishedRankings: true,
          moodleConfig: true,
          agencyConfig: true,
        },
      },
      { merge: true }
    );

    if (state.rankingRules) {
      await setDoc(
        doc(db, 'system', 'rankingRules'),
        stripUndefinedDeep({
          ...state.rankingRules,
          enableClassRanking: state.rankingRules.enableClassRanking !== false,
          collectiveRankingScope: state.rankingRules.collectiveRankingScope || 'school',
          _syncedAt: syncTimestamp,
        })
      );
    }

    if (state.publishedRankings) {
      await setDoc(
        doc(db, 'system', 'publishedRankings'),
        stripUndefinedDeep({
          snapshots: state.publishedRankings,
          _syncedAt: syncTimestamp,
        })
      );
    }

    if (state.moodleConfig) {
      await setDoc(
        doc(db, 'system', 'moodleConfig'),
        stripUndefinedDeep({
          ...state.moodleConfig,
          _syncedAt: syncTimestamp,
        })
      );
    }

    if (state.agencyConfig) {
      await setDoc(
        doc(db, 'system', 'agencyConfig'),
        stripUndefinedDeep({
          ...state.agencyConfig,
          _syncedAt: syncTimestamp,
        })
      );
    }

    if (state.users && state.users.length > 0) {
      for (const u of state.users) {
        if (u.email && (u.role === 'super_admin' || u.role === 'admin' || u.role === 'teacher')) {
          const emailLower = clampStr(u.email, 160).toLowerCase();
          await setDoc(
            doc(db, 'emailAccounts', emailLower),
            stripUndefinedDeep(buildEmailAccountPayload(u, syncTimestamp)),
            { merge: true }
          );
        }
        const docId = sanitizeDocId(u.id);
        if (docId) {
          await setDoc(
            doc(db, 'users', docId),
            stripUndefinedDeep({ ...u, _syncedAt: syncTimestamp }),
            { merge: true }
          );
        }
      }
      await syncAllStudentAuthInFirestore(
        state.users,
        (state.students as Student[]) || [],
        syncTimestamp
      );
    }

    if (state.subjects && state.subjects.length > 0) {
      for (const s of state.subjects) {
        const docId = sanitizeDocId(s.id);
        if (docId) {
          await setDoc(
            doc(db, 'subjects', docId),
            stripUndefinedDeep(buildSubjectPayload(s, syncTimestamp)),
            { merge: true }
          );
        }
      }
    }

    if (state.studyTopics && state.studyTopics.length > 0) {
      for (const t of state.studyTopics) {
        const docId = sanitizeDocId(t.id);
        if (docId) {
          await setDoc(
            doc(db, 'studyTopics', docId),
            stripUndefinedDeep(buildStudyTopicPayload(t, syncTimestamp)),
            { merge: true }
          );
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
      { name: 'auditLogs', items: state.auditLogs?.slice(0, 100) },
    ];

    for (const col of collectionsToSync) {
      if (col.items && col.items.length > 0) {
        for (const item of col.items) {
          const docId = sanitizeDocId(
            String(item.id || item.code || Math.random().toString(36).substring(2))
          );
          if (!docId) continue;
          await setDoc(
            doc(db, col.name, docId),
            stripUndefinedDeep({ ...item, _syncedAt: syncTimestamp }),
            { merge: true }
          );
        }
      }
    }

    if (state.attempts && state.attempts.length > 0) {
      for (const att of state.attempts as ExamAttempt[]) {
        const sanitized = sanitizeAttemptForFirestore(att, syncTimestamp);
        const docId = String(sanitized.id || '');
        if (!docId) continue;
        await setDoc(doc(db, 'attempts', docId), sanitized);
      }
    }

    return { success: true, timestamp: syncTimestamp };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'system/metadata');
    return { success: false, error };
  }
}

export interface LoadedFirebaseState {
  metadata?: {
    initialized?: boolean;
    updatedAt?: string;
    syncedCollections?: Record<string, boolean>;
  } | null;
  collections: Record<string, any[]>;
  emailAccounts?: User[];
  rankingRules?: RankingRuleConfig | null;
  publishedRankings?: PublishedRankingSnapshot[] | null;
  moodleConfig?: MoodleSyncConfig | null;
  agencyConfig?: AgencyPrintConfig | null;
}

export async function loadPublicDataFromFirestore(): Promise<{
  publishedRankings: PublishedRankingSnapshot[] | null;
  studyTopics: StudyTopic[];
  agencyConfig: AgencyPrintConfig | null;
}> {
  let publishedRankings: PublishedRankingSnapshot[] | null = null;
  let agencyConfig: AgencyPrintConfig | null = null;
  try {
    const pubSnap = await getDoc(doc(db, 'system', 'publishedRankings'));
    if (pubSnap.exists()) {
      const data = pubSnap.data();
      if (Array.isArray(data.snapshots)) {
        publishedRankings = data.snapshots as PublishedRankingSnapshot[];
      }
    }
  } catch {
    // Public fallback gracefully ignored
  }

  try {
    const agencySnap = await getDoc(doc(db, 'system', 'agencyConfig'));
    if (agencySnap.exists()) {
      agencyConfig = stripSyncField(agencySnap.data() as AgencyPrintConfig);
    }
  } catch {
    // Public fallback gracefully ignored
  }

  const studyTopics = await fetchStudyTopicsFromFirestore(false);
  return { publishedRankings, studyTopics, agencyConfig };
}

export async function loadStateFromFirebase(
  role: UserRole = 'teacher'
): Promise<LoadedFirebaseState | null> {
  if (!auth.currentUser) return null;
  const isAdminLevel = role === 'super_admin' || role === 'admin';

  try {
    const collections: Record<string, any[]> = {};
    let metadata: LoadedFirebaseState['metadata'] = null;
    let rankingRules: RankingRuleConfig | null = null;
    let publishedRankings: PublishedRankingSnapshot[] | null = null;
    let moodleConfig: MoodleSyncConfig | null = null;
    let agencyConfig: AgencyPrintConfig | null = null;
    let emailAccounts: User[] | undefined = undefined;

    if (isAdminLevel) {
      try {
        const metaSnap = await getDoc(doc(db, 'system', 'metadata'));
        if (metaSnap.exists()) {
          metadata = metaSnap.data() as LoadedFirebaseState['metadata'];
        }
      } catch {
        // Ignore
      }
      try {
        const moodleSnap = await getDoc(doc(db, 'system', 'moodleConfig'));
        if (moodleSnap.exists()) {
          moodleConfig = stripSyncField(moodleSnap.data() as any);
        }
      } catch {
        // Ignore
      }
    }

    try {
      const agencySnap = await getDoc(doc(db, 'system', 'agencyConfig'));
      if (agencySnap.exists()) {
        agencyConfig = stripSyncField(agencySnap.data() as AgencyPrintConfig);
      }
    } catch {
      // Ignore
    }

    try {
      const rulesSnap = await getDoc(doc(db, 'system', 'rankingRules'));
      if (rulesSnap.exists()) {
        rankingRules = stripSyncField(rulesSnap.data() as any);
      }
    } catch {
      // Ignore
    }

    try {
      const pubSnap = await getDoc(doc(db, 'system', 'publishedRankings'));
      if (pubSnap.exists()) {
        const data = pubSnap.data();
        if (Array.isArray(data.snapshots)) {
          publishedRankings = data.snapshots as PublishedRankingSnapshot[];
        }
      }
    } catch {
      // Ignore
    }

    const collectionLimits: Array<{ name: string; maxDocs: number; adminOnly?: boolean }> = [
      { name: 'subjects', maxDocs: 300 },
      { name: 'studyTopics', maxDocs: 200 },
      { name: 'academicYears', maxDocs: 100 },
      { name: 'classes', maxDocs: 300 },
      { name: 'teachers', maxDocs: 300 },
      { name: 'students', maxDocs: 1000 },
      { name: 'questions', maxDocs: 1000 },
      { name: 'exams', maxDocs: 300 },
      { name: 'attempts', maxDocs: 1000 },
      { name: 'users', maxDocs: 1000, adminOnly: true },
      { name: 'auditLogs', maxDocs: 150, adminOnly: true },
    ];

    for (const colCfg of collectionLimits) {
      if (colCfg.adminOnly && !isAdminLevel) continue;
      try {
        if (colCfg.name === 'subjects') {
          collections[colCfg.name] = await fetchSubjectsFromFirestore();
        } else if (colCfg.name === 'studyTopics') {
          collections[colCfg.name] = await fetchStudyTopicsFromFirestore(true);
        } else {
          const snap = await getDocs(query(collection(db, colCfg.name), limit(colCfg.maxDocs)));
          collections[colCfg.name] = snap.docs.map((d) => stripSyncField(d.data()));
        }
      } catch (err) {
        console.warn(`Could not load collection ${colCfg.name}:`, err);
      }
    }

    if (isAdminLevel) {
      try {
        emailAccounts = await fetchAllEmailAccountsFromFirestore();
      } catch {
        // Ignore
      }
    }

    return {
      metadata,
      collections,
      emailAccounts,
      rankingRules,
      publishedRankings,
      moodleConfig,
      agencyConfig,
    };
  } catch (error) {
    console.warn('Could not load from Firebase, falling back to local storage:', error);
    return null;
  }
}

export function sanitizeAttemptForFirestore(
  attempt: ExamAttempt,
  syncTimestamp?: string
): Record<string, unknown> {
  const safeId = sanitizeDocId(attempt.id || `atm-${Date.now()}`);
  const safeExamId = sanitizeDocId(attempt.examId || 'exam-unknown');
  const safeStudentId = sanitizeDocId(attempt.studentId || 'stu-unknown');
  const safeStatus: ExamAttempt['status'] =
    attempt.status === 'submitted' ||
    attempt.status === 'disqualified' ||
    attempt.status === 'timeout'
      ? attempt.status
      : 'in_progress';

  const rawScore = Number(attempt.score);
  const safeScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(1000, rawScore)) : 0;
  const rawTotal = Number(attempt.totalScore);
  const safeTotal = Number.isFinite(rawTotal) ? Math.max(0, Math.min(1000, rawTotal)) : 10;

  const cleanAnswers: Record<string, string | string[]> = {};
  if (attempt.answers && typeof attempt.answers === 'object') {
    for (const [qId, val] of Object.entries(attempt.answers)) {
      if (val === undefined || val === null) continue;
      if (Array.isArray(val)) {
        cleanAnswers[String(qId).slice(0, 128)] = val.map((v) => String(v).slice(0, 500));
      } else {
        cleanAnswers[String(qId).slice(0, 128)] = String(val).slice(0, 2000);
      }
    }
  }

  const cleanViolations = Array.isArray(attempt.violations)
    ? attempt.violations.slice(0, 200).map((v) => ({
        id: clampStr(v.id || `v-${Date.now()}`, 128),
        timestamp: clampStr(v.timestamp || '', 64),
        type: clampStr(v.type || 'tab_switch', 64),
        detail: clampStr(v.detail || '', 400),
        severity: v.severity === 'high' || v.severity === 'low' ? v.severity : 'medium',
      }))
    : [];

  const payload: Record<string, unknown> = {
    id: safeId,
    examId: safeExamId,
    examTitle: clampStr(attempt.examTitle || 'Bài thi trực tuyến', 300),
    studentId: safeStudentId,
    studentName: clampStr(attempt.studentName || 'Thí sinh', 160),
    studentCode: clampStr(attempt.studentCode || 'HS', 64),
    className: clampStr(attempt.className || '---', 64),
    startTime: clampStr(attempt.startTime || new Date().toISOString(), 64),
    status: safeStatus,
    score: safeScore,
    totalScore: safeTotal,
    passed: Boolean(attempt.passed),
    answers: cleanAnswers,
    violations: cleanViolations,
  };

  if (attempt.roomId) payload.roomId = clampStr(attempt.roomId, 128);
  if (attempt.roomName) payload.roomName = clampStr(attempt.roomName, 160);
  if (attempt.submitTime) payload.submitTime = clampStr(attempt.submitTime, 64);
  if (attempt.proctorNotes) payload.proctorNotes = clampStr(attempt.proctorNotes, 1000);
  if (attempt.gradedBy) payload.gradedBy = clampStr(attempt.gradedBy, 160);
  if (attempt.feedback) payload.feedback = clampStr(attempt.feedback, 1000);
  if (attempt.webcamSnapshotUrl) payload.webcamSnapshotUrl = clampStr(attempt.webcamSnapshotUrl, 1000);
  if (syncTimestamp) payload._syncedAt = clampStr(syncTimestamp, 64);

  return payload;
}

function normalizeAttemptFromDoc(data: Record<string, unknown>, docId: string): ExamAttempt {
  const clean = stripSyncField(data);
  return {
    id: String(clean.id || docId),
    examId: String(clean.examId || ''),
    examTitle: String(clean.examTitle || ''),
    studentId: String(clean.studentId || ''),
    studentName: String(clean.studentName || ''),
    studentCode: String(clean.studentCode || ''),
    className: String(clean.className || ''),
    roomId: clean.roomId ? String(clean.roomId) : undefined,
    roomName: clean.roomName ? String(clean.roomName) : undefined,
    startTime: String(clean.startTime || ''),
    submitTime: clean.submitTime ? String(clean.submitTime) : undefined,
    status: (clean.status || 'in_progress') as ExamAttempt['status'],
    score: Number(clean.score || 0),
    totalScore: Number(clean.totalScore || 10),
    passed: Boolean(clean.passed),
    answers:
      clean.answers && typeof clean.answers === 'object'
        ? (clean.answers as Record<string, string | string[]>)
        : {},
    violations: Array.isArray(clean.violations) ? clean.violations : [],
    proctorNotes: clean.proctorNotes ? String(clean.proctorNotes) : undefined,
    gradedBy: clean.gradedBy ? String(clean.gradedBy) : undefined,
    feedback: clean.feedback ? String(clean.feedback) : undefined,
    webcamSnapshotUrl: clean.webcamSnapshotUrl ? String(clean.webcamSnapshotUrl) : undefined,
  };
}

export async function upsertAttemptInFirestore(attempt: ExamAttempt): Promise<boolean> {
  const payload = sanitizeAttemptForFirestore(attempt, new Date().toISOString());
  const docId = String(payload.id || '');
  if (!docId) return false;
  try {
    await setDoc(doc(db, 'attempts', docId), payload);
    return true;
  } catch (err) {
    console.warn(`Firestore attempt sync (${docId}) warning:`, err);
    return false;
  }
}

export async function loadStudentSessionDataFromFirestore(options: {
  role: 'student' | 'proctor';
  studentIds?: string[];
}): Promise<{
  exams?: Exam[];
  questions?: Question[];
  subjects?: SubjectItem[];
  classes?: SchoolClass[];
  academicYears?: AcademicYear[];
  studyTopics?: StudyTopic[];
  publishedRankings?: PublishedRankingSnapshot[] | null;
  attempts?: ExamAttempt[];
}> {
  const result: {
    exams?: Exam[];
    questions?: Question[];
    subjects?: SubjectItem[];
    classes?: SchoolClass[];
    academicYears?: AcademicYear[];
    studyTopics?: StudyTopic[];
    publishedRankings?: PublishedRankingSnapshot[] | null;
    attempts?: ExamAttempt[];
  } = {};

  await Promise.all([
    (async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'exams'),
            where('status', 'in', ['ongoing', 'scheduled', 'completed']),
            limit(300)
          )
        );
        result.exams = snap.docs.map((d) => stripSyncField(d.data()) as Exam);
      } catch (err) {
        console.warn('Could not hydrate active exams for session:', err);
      }
    })(),
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'questions'), limit(1000)));
        result.questions = snap.docs.map((d) => stripSyncField(d.data()) as Question);
      } catch (err) {
        console.warn('Could not hydrate questions for session:', err);
      }
    })(),
    (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'subjects'), where('status', '==', 'active'), limit(300))
        );
        result.subjects = snap.docs.map((d) => stripSyncField(d.data()) as SubjectItem);
      } catch {
        // Ignore gracefully
      }
    })(),
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'classes'), limit(300)));
        result.classes = snap.docs.map((d) => {
          const c = stripSyncField(d.data()) as SchoolClass;
          return { ...c, campus: c.campus || 'Điểm chính' };
        });
      } catch {
        // Ignore gracefully
      }
    })(),
    (async () => {
      try {
        const snap = await getDocs(query(collection(db, 'academicYears'), limit(100)));
        result.academicYears = snap.docs.map((d) => stripSyncField(d.data()) as AcademicYear);
      } catch {
        // Ignore gracefully
      }
    })(),
    (async () => {
      try {
        const pub = await loadPublicDataFromFirestore();
        result.publishedRankings = pub.publishedRankings;
        result.studyTopics = pub.studyTopics;
      } catch {
        // Ignore gracefully
      }
    })(),
    (async () => {
      try {
        if (options.role === 'proctor') {
          const snap = await getDocs(query(collection(db, 'attempts'), limit(500)));
          result.attempts = snap.docs.map((d) =>
            normalizeAttemptFromDoc(d.data() as Record<string, unknown>, d.id)
          );
        } else {
          const cleanIds = Array.from(
            new Set((options.studentIds || []).map(sanitizeDocId).filter(Boolean))
          ).slice(0, 10);
          if (cleanIds.length === 0) return;
          const q =
            cleanIds.length === 1
              ? query(collection(db, 'attempts'), where('studentId', '==', cleanIds[0]), limit(200))
              : query(collection(db, 'attempts'), where('studentId', 'in', cleanIds), limit(200));
          const snap = await getDocs(q);
          result.attempts = snap.docs.map((d) =>
            normalizeAttemptFromDoc(d.data() as Record<string, unknown>, d.id)
          );
        }
      } catch (err) {
        console.warn('Could not hydrate attempts for session:', err);
      }
    })(),
  ]);

  return result;
}

export function subscribeToAttemptsInFirestore(
  options: { mode: 'all' | 'student'; studentIds?: string[]; maxDocs?: number },
  onUpdate: (attempts: ExamAttempt[]) => void
): Unsubscribe {
  try {
    let q;
    if (options.mode === 'all') {
      q = query(collection(db, 'attempts'), limit(options.maxDocs || 500));
    } else {
      const cleanIds = Array.from(
        new Set((options.studentIds || []).map(sanitizeDocId).filter(Boolean))
      ).slice(0, 10);
      if (cleanIds.length === 0) {
        return () => {};
      }
      q =
        cleanIds.length === 1
          ? query(collection(db, 'attempts'), where('studentId', '==', cleanIds[0]), limit(200))
          : query(collection(db, 'attempts'), where('studentId', 'in', cleanIds), limit(200));
    }

    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => normalizeAttemptFromDoc(d.data() as Record<string, unknown>, d.id))
          .sort((a, b) => String(b.startTime || '').localeCompare(String(a.startTime || '')));
        onUpdate(list);
      },
      (err) => {
        console.warn('Firestore attempts subscription warning:', err);
      }
    );
  } catch (err) {
    console.warn('Could not subscribe to attempts:', err);
    return () => {};
  }
}

export function subscribeToExamsInFirestore(
  includeAllStatuses: boolean,
  onUpdate: (exams: Exam[]) => void
): Unsubscribe {
  try {
    const q = includeAllStatuses
      ? query(collection(db, 'exams'), limit(300))
      : query(
          collection(db, 'exams'),
          where('status', 'in', ['ongoing', 'scheduled', 'completed']),
          limit(300)
        );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => stripSyncField(d.data()) as Exam);
        onUpdate(list);
      },
      (err) => {
        console.warn('Firestore exams subscription warning:', err);
      }
    );
  } catch {
    return () => {};
  }
}

export function subscribeToPublishedRankingsInFirestore(
  onUpdate: (snapshots: PublishedRankingSnapshot[]) => void
): Unsubscribe {
  try {
    return onSnapshot(
      doc(db, 'system', 'publishedRankings'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data.snapshots)) {
            onUpdate(data.snapshots as PublishedRankingSnapshot[]);
          }
        }
      },
      () => {
        // Ignore transient permission/offline warning
      }
    );
  } catch {
    return () => {};
  }
}

export function subscribeToAgencyConfigInFirestore(
  onUpdate: (config: AgencyPrintConfig) => void
): Unsubscribe {
  try {
    return onSnapshot(
      doc(db, 'system', 'agencyConfig'),
      (snap) => {
        if (snap.exists()) {
          onUpdate(stripSyncField(snap.data() as AgencyPrintConfig));
        }
      },
      () => {
        // Ignore transient permission/offline warning
      }
    );
  } catch {
    return () => {};
  }
}

