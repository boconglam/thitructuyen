import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ExamAttempt, ExamRoom, ExamRoomStudentSummary } from '../../types';
import {
  canSuperviseRoom,
  doesAttemptBelongToRoom,
  findRoomForStudentInExam,
  getEffectiveExamRooms,
} from '../../utils/examRoomEngine';
import {
  ShieldAlert,
  AlertTriangle,
  UserX,
  Send,
  CheckCircle2,
  Clock,
  Radio,
  Search,
  VideoOff,
  Award,
  X,
  DoorOpen,
  Users,
  Lock,
  UserCheck,
} from 'lucide-react';

export const LiveProctorMonitor: React.FC = () => {
  const {
    attempts,
    exams,
    students,
    classes,
    teachers,
    currentUser,
    disqualifyStudent,
    warnStudent,
  } = useApp();

  const isAdminViewer =
    currentUser?.role === 'super_admin' || currentUser?.role === 'admin';

  const [selectedAttempt, setSelectedAttempt] = useState<ExamAttempt | null>(null);
  const [warningMessage, setWarningMessage] = useState('');
  const [isWarnModalOpen, setIsWarnModalOpen] = useState(false);
  const [disqualifyTarget, setDisqualifyTarget] = useState<ExamAttempt | null>(null);
  const [disqualifyReason, setDisqualifyReason] = useState('');
  const [actionNotice, setActionNotice] = useState<{
    type: 'success' | 'danger';
    text: string;
  } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Sort exams so ongoing exams appear first
  const orderedExams = useMemo(() => {
    const rankWeight: Record<string, number> = {
      ongoing: 0,
      scheduled: 1,
      completed: 2,
      draft: 3,
      cancelled: 4,
    };
    return [...exams].sort(
      (a, b) => (rankWeight[a.status] ?? 9) - (rankWeight[b.status] ?? 9)
    );
  }, [exams]);

  // Map each exam to its effective rooms and supervised rooms for the current user
  const examRoomCatalog = useMemo(() => {
    return orderedExams.map((exam) => {
      const allRooms = getEffectiveExamRooms(exam, students, classes);
      const accessibleRooms = isAdminViewer
        ? allRooms
        : allRooms.filter((room) => canSuperviseRoom(currentUser, room, teachers));
      return { exam, allRooms, accessibleRooms };
    });
  }, [orderedExams, students, classes, isAdminViewer, currentUser, teachers]);

  const visibleExamEntries = useMemo(() => {
    if (isAdminViewer) return examRoomCatalog;
    return examRoomCatalog.filter((entry) => entry.accessibleRooms.length > 0);
  }, [examRoomCatalog, isAdminViewer]);

  const [selectedExamId, setSelectedExamId] = useState<string>(
    () => visibleExamEntries[0]?.exam.id || ''
  );

  // Sync selectedExamId whenever visible exams change
  useEffect(() => {
    if (visibleExamEntries.length === 0) {
      if (selectedExamId !== '') setSelectedExamId('');
      return;
    }
    if (!visibleExamEntries.some((entry) => entry.exam.id === selectedExamId)) {
      setSelectedExamId(visibleExamEntries[0].exam.id);
    }
  }, [visibleExamEntries, selectedExamId]);

  const selectedEntry = useMemo(
    () =>
      visibleExamEntries.find((entry) => entry.exam.id === selectedExamId) ||
      visibleExamEntries[0] ||
      null,
    [visibleExamEntries, selectedExamId]
  );

  const accessibleRooms: ExamRoom[] = selectedEntry?.accessibleRooms || [];
  const [selectedRoomId, setSelectedRoomId] = useState<string>('first');

  // Keep selectedRoomId valid when exam or accessible rooms change
  useEffect(() => {
    if (!selectedEntry) {
      setSelectedRoomId('');
      return;
    }
    if (selectedRoomId === 'all' && isAdminViewer) return;
    if (
      selectedRoomId &&
      selectedRoomId !== 'first' &&
      accessibleRooms.some((r) => r.id === selectedRoomId)
    ) {
      return;
    }
    if (accessibleRooms.length > 0) {
      setSelectedRoomId(accessibleRooms[0].id);
    } else if (isAdminViewer) {
      setSelectedRoomId('all');
    } else {
      setSelectedRoomId('');
    }
  }, [selectedEntry?.exam.id, accessibleRooms, isAdminViewer, selectedRoomId]);

  const selectedRoom: ExamRoom | null =
    selectedRoomId === 'all'
      ? null
      : accessibleRooms.find((r) => r.id === selectedRoomId) ||
        accessibleRooms[0] ||
        null;

  // Resolve full student roster for the active room (when viewing a specific room)
  const roomRoster: ExamRoomStudentSummary[] = useMemo(() => {
    if (!selectedRoom || !selectedEntry) return [];
    if (selectedRoom.roster && selectedRoom.roster.length > 0) {
      return selectedRoom.roster;
    }
    return students
      .filter((s) => selectedRoom.studentIds.includes(s.id))
      .map((s) => ({
        id: s.id,
        studentCode: s.studentCode,
        fullName: s.fullName,
        classId: s.classId,
        className: s.className,
        grade: selectedRoom.grade,
      }));
  }, [selectedRoom, selectedEntry, students]);

  // Scoped attempts (STRICTLY limited to supervised rooms for teachers/proctors)
  const scopedAttempts = useMemo(() => {
    if (!selectedEntry) return [];
    const examAttempts = attempts.filter((a) => a.examId === selectedEntry.exam.id);

    if (selectedRoom) {
      return examAttempts.filter((a) => doesAttemptBelongToRoom(a, selectedRoom));
    }

    if (isAdminViewer) {
      return examAttempts;
    }

    // Teacher / proctor cannot see unassigned rooms
    return examAttempts.filter((a) =>
      accessibleRooms.some((room) => doesAttemptBelongToRoom(a, room))
    );
  }, [attempts, selectedEntry, selectedRoom, isAdminViewer, accessibleRooms]);

  // Filter & sort attempts (in_progress first, then newest)
  const filteredAttempts = useMemo(() => {
    if (statusFilter === 'not_started') return [];
    return scopedAttempts
      .filter((a) => {
        const q = searchTerm.trim().toLowerCase();
        const matchesSearch =
          !q ||
          a.studentName.toLowerCase().includes(q) ||
          a.studentCode.toLowerCase().includes(q) ||
          a.className.toLowerCase().includes(q);
        const matchesStatus =
          statusFilter === 'all' ||
          (statusFilter === 'submitted'
            ? a.status === 'submitted' || a.status === 'timeout'
            : a.status === statusFilter);
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        if (a.status === 'in_progress' && b.status !== 'in_progress') return -1;
        if (a.status !== 'in_progress' && b.status === 'in_progress') return 1;
        return String(b.startTime || '').localeCompare(String(a.startTime || ''));
      });
  }, [scopedAttempts, searchTerm, statusFilter]);

  // Students in the selected room who haven't joined yet
  const waitingStudentsInRoom = useMemo(() => {
    if (!selectedRoom) return [];
    if (statusFilter !== 'all' && statusFilter !== 'not_started') return [];
    const attemptStudentIds = new Set(scopedAttempts.map((a) => a.studentId));
    const attemptCodes = new Set(
      scopedAttempts.map((a) => a.studentCode.trim().toLowerCase())
    );
    const q = searchTerm.trim().toLowerCase();

    return roomRoster.filter((st) => {
      const hasAttempt =
        attemptStudentIds.has(st.id) ||
        attemptCodes.has(st.studentCode.trim().toLowerCase());
      if (hasAttempt) return false;
      if (!q) return true;
      return (
        st.fullName.toLowerCase().includes(q) ||
        st.studentCode.toLowerCase().includes(q) ||
        st.className.toLowerCase().includes(q)
      );
    });
  }, [selectedRoom, roomRoster, scopedAttempts, searchTerm, statusFilter]);

  const handleSendWarning = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAttempt || !warningMessage.trim()) return;
    warnStudent(selectedAttempt.id, warningMessage.trim());
    setActionNotice({
      type: 'success',
      text: `Đã truyền tín hiệu cảnh báo đến màn hình thí sinh ${selectedAttempt.studentName}.`,
    });
    setIsWarnModalOpen(false);
    setWarningMessage('');
  };

  const handleConfirmDisqualify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disqualifyTarget || !disqualifyReason.trim()) return;
    disqualifyStudent(disqualifyTarget.id, disqualifyReason.trim());
    setActionNotice({
      type: 'danger',
      text: `Đã đình chỉ bài thi của thí sinh ${disqualifyTarget.studentName} (${disqualifyTarget.studentCode}).`,
    });
    setDisqualifyTarget(null);
    setDisqualifyReason('');
  };

  const liveCount = scopedAttempts.filter((a) => a.status === 'in_progress').length;
  const violationTotal = scopedAttempts.reduce((acc, curr) => acc + curr.violations.length, 0);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"></span>
            <span className="text-xs font-bold uppercase tracking-wider text-rose-400">
              Phòng Giám sát Trực tiếp theo Phòng thi (Live Proctoring Center)
            </span>
          </div>
          <h2 className="text-xl font-extrabold tracking-tight">
            Giám thị &amp; Theo dõi Phòng Thi Trực Tiếp
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {isAdminViewer
              ? 'Super Admin / Admin có thể tùy chọn bất kỳ cuộc thi và phòng thi nào để kiểm tra giám sát trực tiếp'
              : 'Giáo viên / Giám thị chỉ theo dõi các thí sinh thuộc phòng thi được Ban tổ chức phân công giám sát'}
          </p>
        </div>

        <div className="flex items-center gap-4 bg-slate-800/80 px-4 py-2.5 rounded-xl border border-slate-700 text-xs">
          <div>
            <span className="text-slate-400 block">
              {selectedRoom ? `${selectedRoom.name}:` : 'Thí sinh đang thi:'}
            </span>
            <span className="text-emerald-400 font-bold text-sm">
              {liveCount} đang kết nối
            </span>
          </div>
          <div className="w-px h-8 bg-slate-700"></div>
          <div>
            <span className="text-slate-400 block">Cảnh báo vi phạm:</span>
            <span className="text-rose-400 font-bold text-sm">
              {violationTotal} sự kiện
            </span>
          </div>
        </div>
      </div>

      {/* Inline action feedback banner */}
      {actionNotice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            actionNotice.type === 'danger'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{actionNotice.text}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Teacher / Proctor Empty Permission State */}
      {!isAdminViewer && visibleExamEntries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Bạn chưa được phân công giám sát phòng thi nào
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Theo quy chế bảo mật, giáo viên/giám thị chỉ được xem và theo dõi thí sinh trong phòng thi mà Ban tổ chức đã phân công. Vui lòng liên hệ Quản trị viên để được phân công phòng thi.
          </p>
        </div>
      ) : (
        <>
          {/* Exam & Room Selection Panel */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Chọn cuộc thi ({visibleExamEntries.length} kỳ thi khả dụng)
                </label>
                <select
                  value={selectedEntry?.exam.id || ''}
                  onChange={(e) => {
                    setSelectedExamId(e.target.value);
                    setSelectedRoomId('first');
                  }}
                  className="w-full text-sm bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
                >
                  {visibleExamEntries.map(({ exam, accessibleRooms: roomsForEx }) => (
                    <option key={exam.id} value={exam.id}>
                      [{exam.code}] {exam.title} ({roomsForEx.length} phòng)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  {isAdminViewer
                    ? `Tùy chọn phòng thi kiểm tra (${accessibleRooms.length} phòng)`
                    : `Phòng thi bạn giám sát (${accessibleRooms.length} phòng)`}
                </label>
                <select
                  value={selectedRoom ? selectedRoom.id : selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  className="w-full text-sm bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
                >
                  {isAdminViewer && (
                    <option value="all">
                      Tất cả phòng trong cuộc thi ({accessibleRooms.length} phòng)
                    </option>
                  )}
                  {accessibleRooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name} ({room.studentIds.length} HS
                      {room.proctorNames.length > 0
                        ? ` • GT: ${room.proctorNames.join(', ')}`
                        : ' • Chưa phân GT'}
                      )
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Room Switcher Pills */}
            {accessibleRooms.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-1">
                  <DoorOpen className="w-3.5 h-3.5 text-indigo-600" />
                  Chuyển nhanh phòng:
                </span>
                {isAdminViewer && (
                  <button
                    type="button"
                    onClick={() => setSelectedRoomId('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                      selectedRoomId === 'all'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Tất cả phòng
                  </button>
                )}
                {accessibleRooms.map((room) => {
                  const isActiveRoom = selectedRoom?.id === room.id;
                  const roomLive = attempts.filter(
                    (a) =>
                      a.examId === selectedEntry?.exam.id &&
                      a.status === 'in_progress' &&
                      doesAttemptBelongToRoom(a, room)
                  ).length;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => setSelectedRoomId(room.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border flex items-center gap-1.5 ${
                        isActiveRoom
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <span>{room.name}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                          isActiveRoom
                            ? 'bg-white/20 text-white'
                            : roomLive > 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {roomLive}/{room.studentIds.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Room Info Summary */}
            {selectedRoom && (
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 font-extrabold text-indigo-950 text-sm">
                    <DoorOpen className="w-4 h-4 text-indigo-600" />
                    <span>{selectedRoom.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] bg-white border border-indigo-200 text-indigo-700">
                      Sĩ số: {selectedRoom.studentIds.length} HS cùng khối {selectedRoom.grade}
                    </span>
                  </div>
                  <div className="text-[11px] text-indigo-800 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      Giám thị phụ trách:{' '}
                      <strong>
                        {selectedRoom.proctorNames.length > 0
                          ? selectedRoom.proctorNames.join(', ')
                          : 'Chưa phân công'}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Đang thi: {scopedAttempts.filter((a) => a.status === 'in_progress').length}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 border border-indigo-200">
                    Đã nộp:{' '}
                    {
                      scopedAttempts.filter(
                        (a) => a.status === 'submitted' || a.status === 'timeout'
                      ).length
                    }
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white text-slate-600 border border-slate-200">
                    Chưa vào thi:{' '}
                    {
                      roomRoster.filter(
                        (st) =>
                          !scopedAttempts.some(
                            (a) =>
                              a.studentId === st.id ||
                              a.studentCode.toLowerCase() === st.studentCode.toLowerCase()
                          )
                      ).length
                    }
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Filter and Search */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm thí sinh trong phòng theo họ tên, mã số, lớp..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            >
              <option value="all">Tất cả thí sinh trong phòng</option>
              <option value="in_progress">Đang làm bài (Live)</option>
              <option value="submitted">Đã nộp bài (Submitted)</option>
              <option value="disqualified">Đã đình chỉ thi (Disqualified)</option>
              {selectedRoom && <option value="not_started">Chưa vào phòng thi</option>}
            </select>
          </div>

          {/* Empty results notice */}
          {filteredAttempts.length === 0 && waitingStudentsInRoom.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2 shadow-xs">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                Không có thí sinh nào phù hợp trong phòng thi đang chọn
              </p>
              <p className="text-xs text-slate-500">
                Hãy kiểm tra bộ lọc trạng thái hoặc chọn phòng thi khác để theo dõi.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Live & Submitted Candidates Grid */}
              {filteredAttempts.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredAttempts.map((attempt) => {
                    const violationCount = attempt.violations.length;
                    const isFinished =
                      attempt.status === 'submitted' || attempt.status === 'timeout';
                    const isDisqualified = attempt.status === 'disqualified';
                    const isLive = attempt.status === 'in_progress';
                    const isDanger = isDisqualified || violationCount >= 3;
                    const isWarning = violationCount > 0 && !isDanger;

                    const resolvedRoomName =
                      selectedRoom?.name ||
                      attempt.roomName ||
                      (selectedEntry
                        ? findRoomForStudentInExam(
                            selectedEntry.exam,
                            {
                              id: attempt.studentId,
                              studentCode: attempt.studentCode,
                            },
                            students,
                            classes
                          )?.name
                        : undefined);

                    return (
                      <div
                        key={attempt.id}
                        className={`bg-white rounded-xl border overflow-hidden shadow-xs transition-all flex flex-col justify-between ${
                          isDanger
                            ? 'border-rose-400 ring-2 ring-rose-500/20'
                            : isWarning
                            ? 'border-amber-400 ring-2 ring-amber-500/20'
                            : 'border-slate-200 hover:border-indigo-200'
                        }`}
                      >
                        <div>
                          {/* Webcam Feeds Container */}
                          <div className="relative aspect-video bg-slate-900 flex items-center justify-center overflow-hidden">
                            <div className="absolute inset-0 bg-linear-to-b from-transparent via-emerald-500/5 to-transparent pointer-events-none"></div>

                            <div className="text-center p-4">
                              <div className="w-16 h-16 rounded-full bg-slate-800 border-2 border-slate-700 flex items-center justify-center mx-auto mb-2 text-slate-300 font-bold text-lg">
                                {attempt.studentName.slice(-1)}
                              </div>
                              {isLive ? (
                                <div className="text-xs text-emerald-400 font-mono flex items-center justify-center gap-1.5">
                                  <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
                                  LIVE FEED • ĐANG THI
                                </div>
                              ) : isFinished ? (
                                <div className="text-xs text-sky-300 font-mono flex items-center justify-center gap-1.5">
                                  <VideoOff className="w-3.5 h-3.5 text-slate-400" />
                                  ĐÃ NỘP BÀI • CAMERA ĐÃ TẮT
                                </div>
                              ) : (
                                <div className="text-xs text-rose-400 font-mono flex items-center justify-center gap-1.5">
                                  <VideoOff className="w-3.5 h-3.5 text-rose-400" />
                                  ĐÌNH CHỈ • CAMERA ĐÃ TẮT
                                </div>
                              )}
                            </div>

                            {/* Top overlay badge */}
                            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2 py-0.5 rounded bg-black/60 backdrop-blur-xs text-[11px] font-mono text-white">
                              {isLive ? (
                                <>
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                                  <span>REC • {attempt.className}</span>
                                </>
                              ) : (
                                <>
                                  <Award className="w-3 h-3 text-amber-400" />
                                  <span>
                                    {attempt.score}/{attempt.totalScore}đ • {attempt.className}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="absolute top-2.5 right-2.5">
                              {isDisqualified ? (
                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-600 text-white shadow-xs">
                                  ĐÃ ĐÌNH CHỈ
                                </span>
                              ) : isFinished ? (
                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-600 text-white flex items-center gap-1 shadow-xs">
                                  <CheckCircle2 className="w-3 h-3" />
                                  ĐÃ NỘP BÀI
                                </span>
                              ) : violationCount > 0 ? (
                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500 text-white flex items-center gap-1 shadow-xs">
                                  <AlertTriangle className="w-3 h-3" />
                                  {violationCount} vi phạm
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-600 text-white flex items-center gap-1 shadow-xs">
                                  <CheckCircle2 className="w-3 h-3" />
                                  An toàn
                                </span>
                              )}
                            </div>

                            {/* Watermark bar on video */}
                            <div className="absolute bottom-1 inset-x-2 text-[10px] text-slate-400 font-mono truncate bg-black/40 px-1.5 py-0.5 rounded">
                              ID: {attempt.studentCode} • Đã trả lời:{' '}
                              {Object.keys(attempt.answers || {}).length} câu
                            </div>
                          </div>

                          {/* Candidate Info */}
                          <div className="p-4">
                            <div className="flex items-start justify-between mb-1">
                              <div>
                                <h4 className="font-bold text-slate-900 text-sm">
                                  {attempt.studentName}
                                </h4>
                                <p className="text-xs font-mono text-indigo-600 font-medium">
                                  {attempt.studentCode} • Lớp {attempt.className}
                                </p>
                              </div>
                              <span className="text-xs text-slate-400 font-medium">
                                {attempt.startTime.slice(11, 16)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 mb-3">
                              {resolvedRoomName && (
                                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                                  {resolvedRoomName}
                                </span>
                              )}
                              <span className="text-xs text-slate-600 line-clamp-1 font-medium">
                                {attempt.examTitle}
                              </span>
                            </div>

                            {/* Violation log snippet */}
                            {attempt.violations.length > 0 ? (
                              <div className="p-2.5 rounded-lg bg-rose-50/70 border border-rose-200 text-xs text-rose-900 space-y-1 mb-2">
                                <div className="font-bold flex items-center gap-1 text-rose-700">
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                  Nhật ký vi phạm gần nhất:
                                </div>
                                <div className="text-[11px] line-clamp-2">
                                  {attempt.violations[attempt.violations.length - 1].detail} (Lúc{' '}
                                  {attempt.violations[attempt.violations.length - 1].timestamp})
                                </div>
                              </div>
                            ) : (
                              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-500 mb-2 flex items-center gap-2">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                Không ghi nhận hành vi bất thường.
                              </div>
                            )}

                            {attempt.proctorNotes && (
                              <div className="text-[11px] text-slate-500 italic mb-2">
                                Ghi chú: {attempt.proctorNotes}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Proctor Action Buttons */}
                        <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center gap-2">
                          <button
                            onClick={() => {
                              setSelectedAttempt(attempt);
                              setIsWarnModalOpen(true);
                            }}
                            disabled={attempt.status !== 'in_progress'}
                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                          >
                            <Send className="w-3 h-3" />
                            Cảnh báo
                          </button>

                          <button
                            onClick={() => {
                              setDisqualifyTarget(attempt);
                              setDisqualifyReason('');
                            }}
                            disabled={attempt.status !== 'in_progress'}
                            className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                            title="Đình chỉ thi ngay lập tức"
                          >
                            <UserX className="w-3 h-3" />
                            Đình chỉ
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Same-Room Waiting Roster (Students in the selected room who haven't started yet) */}
              {selectedRoom && waitingStudentsInRoom.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-500" />
                        Thí sinh cùng {selectedRoom.name} chưa vào phòng thi (
                        {waitingStudentsInRoom.length} HS)
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Danh sách học sinh thuộc phòng này nhưng chưa bấm bắt đầu làm bài
                      </p>
                    </div>
                  </div>
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                    {waitingStudentsInRoom.map((st) => (
                      <div
                        key={st.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">
                            {st.fullName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {st.studentCode} • Lớp {st.className}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-600 shrink-0">
                          Chờ vào thi
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Warning Message Modal */}
      {isWarnModalOpen && selectedAttempt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <h3 className="text-lg font-bold text-slate-900 mb-2 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Gửi thông điệp cảnh báo tới thí sinh
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Thí sinh:{' '}
              <strong className="text-slate-800">{selectedAttempt.studentName}</strong> (
              {selectedAttempt.studentCode})
            </p>

            <form onSubmit={handleSendWarning} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Chọn mẫu cảnh báo nhanh:
                </label>
                <div className="space-y-1.5 mb-3">
                  {[
                    'Yêu cầu thí sinh giữ khuôn mặt trong khung hình camera!',
                    'Hệ thống phát hiện bạn vừa chuyển tab hoặc thu nhỏ màn hình!',
                    'Nghiêm cấm hành vi mở tài liệu bên ngoài hoặc dùng phím tắt!',
                    'Cảnh báo lần cuối: Tái phạm sẽ bị đình chỉ thi và 0 điểm!',
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setWarningMessage(preset)}
                      className="w-full text-left p-2 rounded-lg text-xs bg-slate-50 hover:bg-indigo-50 border border-slate-200 text-slate-700 transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Hoặc soạn nội dung cảnh báo:
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="Nhập thông báo cảnh báo xuất hiện trên màn hình thí sinh..."
                  value={warningMessage}
                  onChange={(e) => setWarningMessage(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsWarnModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs cursor-pointer"
                >
                  Phát cảnh báo ngay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Disqualify Confirmation Modal */}
      {disqualifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <h3 className="text-lg font-bold text-slate-900 mb-2 flex items-center gap-2">
              <UserX className="w-5 h-5 text-rose-600" />
              Xác nhận đình chỉ bài thi
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Thí sinh:{' '}
              <strong className="text-slate-800">{disqualifyTarget.studentName}</strong> (
              {disqualifyTarget.studentCode})
            </p>

            <form onSubmit={handleConfirmDisqualify} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Lý do đình chỉ:
                </label>
                <div className="space-y-1.5 mb-3">
                  {[
                    'Chuyển tab hoặc sử dụng tài liệu trái phép nhiều lần',
                    'Phát hiện có người hỗ trợ trong khung hình camera',
                    'Cố tình thoát chế độ toàn màn hình và can thiệp trình duyệt',
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setDisqualifyReason(preset)}
                      className="w-full text-left p-2 rounded-lg text-xs bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-700 transition-colors cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  required
                  placeholder="Nhập lý do đình chỉ thi..."
                  value={disqualifyReason}
                  onChange={(e) => setDisqualifyReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setDisqualifyTarget(null);
                    setDisqualifyReason('');
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs cursor-pointer"
                >
                  Xác nhận đình chỉ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
