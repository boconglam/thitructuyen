import {
  Exam,
  ExamAttempt,
  ExamRoom,
  ExamRoomStudentSummary,
  SchoolClass,
  Student,
  Teacher,
  User,
} from '../types';

export const TARGET_ROOM_CAPACITY = 24;

/**
 * Tính số lượng học sinh mỗi phòng thi (cùng khối) theo quy tắc:
 * - Trung bình mỗi phòng 24 học sinh.
 * - Nếu tổng <= 24: 1 phòng chứa toàn bộ.
 * - Nếu tổng nằm trong khoảng (24, 48), tức 25..47 học sinh: chia đều thành 2 phòng.
 * - Nếu tổng >= 48:
 *   + Lấy q = Math.floor(total / 24), r = total % 24.
 *   + Nếu r === 0: q phòng, mỗi phòng 24 học sinh.
 *   + Nếu r > 0: giữ (q - 1) phòng 24 học sinh; số còn lại = 24 + r (luôn > 24 và < 48)
 *     được chia đều thành 2 phòng cuối!
 */
export function computeRoomSizes(totalStudents: number): number[] {
  const n = Math.max(0, Math.floor(totalStudents));
  if (n === 0) return [];
  if (n <= TARGET_ROOM_CAPACITY) return [n];

  if (n < TARGET_ROOM_CAPACITY * 2) {
    const first = Math.ceil(n / 2);
    const second = Math.floor(n / 2);
    return [first, second];
  }

  const fullRooms = Math.floor(n / TARGET_ROOM_CAPACITY);
  const remainder = n % TARGET_ROOM_CAPACITY;

  if (remainder === 0) {
    return Array.from({ length: fullRooms }, () => TARGET_ROOM_CAPACITY);
  }

  const fixedRoomsCount = fullRooms - 1;
  const tailCombined = TARGET_ROOM_CAPACITY + remainder; // Luôn trong khoảng 25..47 (> 24 và < 48)
  const tailFirst = Math.ceil(tailCombined / 2);
  const tailSecond = Math.floor(tailCombined / 2);

  return [
    ...Array.from({ length: fixedRoomsCount }, () => TARGET_ROOM_CAPACITY),
    tailFirst,
    tailSecond,
  ];
}

export function resolveClassGrade(
  cls?: SchoolClass | null,
  classNameFallback?: string,
  examGradeFallback = 12
): number {
  if (cls && Number.isFinite(cls.grade) && cls.grade >= 1 && cls.grade <= 12) {
    return cls.grade;
  }
  const match = String(classNameFallback || '').match(/^(\d{1,2})/);
  if (match) {
    const parsed = Number(match[1]);
    if (parsed >= 1 && parsed <= 12) return parsed;
  }
  return examGradeFallback || 12;
}

export function getEligibleStudentsForExam(
  exam: Pick<Exam, 'assignedClassIds' | 'grade'>,
  students: Student[],
  classes: SchoolClass[]
): Array<{ student: Student; grade: number }> {
  const classById = new Map(classes.map((c) => [c.id, c]));
  const classByName = new Map(classes.map((c) => [c.name.trim().toLowerCase(), c]));
  const assignedSet = new Set(exam.assignedClassIds || []);

  const activeStudents = students.filter((s) => s.status === 'active');

  const mapped = activeStudents.map((student) => {
    const cls =
      classById.get(student.classId) ||
      classByName.get(student.className.trim().toLowerCase());
    const grade = resolveClassGrade(cls, student.className, exam.grade);
    const inAssignedClass =
      assignedSet.size > 0
        ? assignedSet.has(student.classId) || (cls ? assignedSet.has(cls.id) : false)
        : grade === exam.grade;
    return { student, grade, inAssignedClass };
  });

  const directMatched = mapped.filter((item) => item.inAssignedClass);
  const pool =
    directMatched.length > 0
      ? directMatched
      : assignedSet.size === 0
      ? mapped.filter((item) => item.grade === exam.grade)
      : [];

  return pool.map(({ student, grade }) => ({ student, grade }));
}

export function generateExamRoomsForExam(params: {
  exam: Exam;
  students: Student[];
  classes: SchoolClass[];
  existingRooms?: ExamRoom[];
}): ExamRoom[] {
  const { exam, students, classes, existingRooms } = params;
  const eligible = getEligibleStudentsForExam(exam, students, classes);
  if (eligible.length === 0) return [];

  // Group strictly by grade (cùng khối)
  const gradeBuckets = new Map<number, Student[]>();
  eligible.forEach(({ student, grade }) => {
    const bucket = gradeBuckets.get(grade) || [];
    bucket.push(student);
    gradeBuckets.set(grade, bucket);
  });

  const sortedGrades = Array.from(gradeBuckets.keys()).sort((a, b) => b - a);
  const prevRooms = existingRooms || exam.rooms || [];
  const nowStr = new Date().toISOString();

  const generated: ExamRoom[] = [];
  let globalRoomSeq = 1;

  sortedGrades.forEach((grade) => {
    const gradeStudents = [...(gradeBuckets.get(grade) || [])].sort((a, b) => {
      const classCmp = a.className.localeCompare(b.className, 'vi');
      if (classCmp !== 0) return classCmp;
      const codeCmp = a.studentCode.localeCompare(b.studentCode, 'vi');
      if (codeCmp !== 0) return codeCmp;
      return a.fullName.localeCompare(b.fullName, 'vi');
    });

    const sizes = computeRoomSizes(gradeStudents.length);
    let offset = 0;

    sizes.forEach((size) => {
      const chunk = gradeStudents.slice(offset, offset + size);
      offset += size;

      const roomNum = globalRoomSeq++;
      const roomId = `${exam.id}-room-${String(roomNum).padStart(2, '0')}`;
      const matchedPrev =
        prevRooms.find((r) => r.id === roomId) ||
        prevRooms.find((r) => r.roomNumber === roomNum && r.grade === grade);

      const roster: ExamRoomStudentSummary[] = chunk.map((s) => ({
        id: s.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        classId: s.classId,
        className: s.className,
        grade,
      }));

      generated.push({
        id: roomId,
        examId: exam.id,
        roomNumber: roomNum,
        name: `Phòng ${String(roomNum).padStart(2, '0')} - Khối ${grade}`,
        grade,
        studentIds: chunk.map((s) => s.id),
        studentCodes: chunk.map((s) => s.studentCode),
        roster,
        proctorIds: matchedPrev ? [...matchedPrev.proctorIds] : [],
        proctorNames: matchedPrev ? [...matchedPrev.proctorNames] : [],
        capacity: size,
        updatedAt: nowStr,
      });
    });
  });

  return generated;
}

export function getEffectiveExamRooms(
  exam: Exam,
  students: Student[],
  classes: SchoolClass[]
): ExamRoom[] {
  if (Array.isArray(exam.rooms) && exam.rooms.length > 0) {
    return exam.rooms;
  }
  return generateExamRoomsForExam({ exam, students, classes });
}

export function getSupervisorIdentityKeys(
  user: User | null | undefined,
  teachers: Teacher[] = []
): Set<string> {
  const keys = new Set<string>();
  if (!user) return keys;

  if (user.id) keys.add(user.id.trim().toLowerCase());
  if (user.teacherId) keys.add(user.teacherId.trim().toLowerCase());
  if (user.email) keys.add(user.email.trim().toLowerCase());
  if (user.username) keys.add(user.username.trim().toLowerCase());

  const userEmailLower = (user.email || '').trim().toLowerCase();
  teachers.forEach((t) => {
    const tEmail = (t.email || '').trim().toLowerCase();
    if (
      (user.teacherId && t.id === user.teacherId) ||
      (userEmailLower && tEmail && tEmail === userEmailLower)
    ) {
      keys.add(t.id.trim().toLowerCase());
      if (t.teacherCode) keys.add(t.teacherCode.trim().toLowerCase());
      if (tEmail) keys.add(tEmail);
    }
  });

  return keys;
}

export function canSuperviseRoom(
  user: User | null | undefined,
  room: ExamRoom | null | undefined,
  teachers: Teacher[] = []
): boolean {
  if (!user || !room) return false;
  if (user.role === 'super_admin' || user.role === 'admin') return true;
  if (user.role !== 'teacher' && user.role !== 'proctor') return false;

  const userKeys = getSupervisorIdentityKeys(user, teachers);
  const proctorIds = Array.isArray(room.proctorIds) ? room.proctorIds : [];
  return proctorIds.some((pid) => userKeys.has(String(pid || '').trim().toLowerCase()));
}

export function findRoomForStudentInExam(
  exam: Exam,
  student: { id?: string; studentCode?: string },
  students: Student[],
  classes: SchoolClass[]
): ExamRoom | undefined {
  const rooms = getEffectiveExamRooms(exam, students, classes);
  const cleanId = (student.id || '').trim();
  const cleanCode = (student.studentCode || '').trim().toLowerCase();

  return rooms.find((room) => {
    if (cleanId && room.studentIds.includes(cleanId)) return true;
    if (
      cleanCode &&
      Array.isArray(room.studentCodes) &&
      room.studentCodes.some((c) => c.trim().toLowerCase() === cleanCode)
    ) {
      return true;
    }
    return false;
  });
}

export function doesAttemptBelongToRoom(
  attempt: ExamAttempt,
  room: ExamRoom
): boolean {
  if (attempt.examId !== room.examId) return false;
  if (attempt.roomId && attempt.roomId === room.id) return true;
  if (room.studentIds.includes(attempt.studentId)) return true;
  const attCode = (attempt.studentCode || '').trim().toLowerCase();
  if (
    attCode &&
    Array.isArray(room.studentCodes) &&
    room.studentCodes.some((c) => c.trim().toLowerCase() === attCode)
  ) {
    return true;
  }
  return false;
}
