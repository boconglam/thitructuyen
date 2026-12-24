import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { StudyTopic, LearningMaterial, CollectiveRankingScope } from '../../types';
import { formatDurationSeconds, groupClassRankingsByScope } from '../../utils/rankingEngine';
import { findRoomForStudentInExam } from '../../utils/examRoomEngine';
import { EmbeddedMaterialViewer } from '../common/EmbeddedMaterialViewer';
import {
  OfficialPrintModal,
  PrintableDocumentItem,
} from '../common/OfficialPrintModal';
import {
  FileText,
  Award,
  BookOpen,
  PlayCircle,
  Shield,
  GraduationCap,
  Trophy,
  Lock,
  CheckCircle2,
  X,
  Youtube,
  Globe,
  Video,
  Printer,
} from 'lucide-react';

export const StudentPortal: React.FC = () => {
  const {
    exams,
    currentUser,
    students,
    classes,
    attempts,
    startExam,
    studyTopics,
    latestPublishedRanking,
    isExamResultsPublished,
    currentAcademicYear,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'exams' | 'history' | 'rankings' | 'topics'>('exams');
  const [selectedTopic, setSelectedTopic] = useState<StudyTopic | null>(null);
  const [activeMaterial, setActiveMaterial] = useState<LearningMaterial | null>(null);
  const [scoreSlipItem, setScoreSlipItem] = useState<PrintableDocumentItem | null>(null);
  const [classScopeView, setClassScopeView] = useState<CollectiveRankingScope>(
    () => latestPublishedRanking?.rulesSnapshot?.collectiveRankingScope || 'school'
  );

  useEffect(() => {
    setClassScopeView(latestPublishedRanking?.rulesSnapshot?.collectiveRankingScope || 'school');
  }, [latestPublishedRanking?.id, latestPublishedRanking?.rulesSnapshot?.collectiveRankingScope]);

  const visibleStudyTopics = studyTopics.filter((t) => t.isPublished !== false);

  // Find student record for currently logged in student
  const student =
    students.find((s) => s.id === currentUser?.studentId) ||
    (currentUser?.role !== 'student' ? students[0] : undefined);

  const displayName = student?.fullName || currentUser?.fullName || 'Thí sinh';
  const displayCode = student?.studentCode || currentUser?.username || '---';
  const displayClass = student?.className || currentUser?.homeroomClassName || '---';

  // My attempts
  const myStudentIds = new Set(
    [
      student?.id,
      currentUser?.studentId,
      currentUser?.role === 'student' ? currentUser.id : undefined,
    ].filter(Boolean) as string[]
  );
  const myStudentCode = (student?.studentCode || currentUser?.username || '').trim().toLowerCase();
  const myAttempts =
    myStudentIds.size > 0 || myStudentCode
      ? attempts.filter(
          (a) =>
            myStudentIds.has(a.studentId) ||
            (Boolean(myStudentCode) && a.studentCode.trim().toLowerCase() === myStudentCode)
        )
      : [];
  const publishedAttempts = myAttempts.filter((a) => isExamResultsPublished(a.examId));
  const publishedTotalScore = publishedAttempts.reduce((sum, a) => sum + a.score, 0);

  // Official published rank for this student (ONLY when Ban tổ chức published rankings)
  const myOfficialRank =
    latestPublishedRanking && student
      ? latestPublishedRanking.individualRankings.find(
          (r) => r.studentId === student.id || r.studentCode === student.studentCode
        )
      : undefined;

  // Available exams
  const availableExams = exams.filter(
    (e) => e.status === 'ongoing' || e.status === 'scheduled'
  );

  return (
    <div className="space-y-6">
      {/* Student Welcome Banner */}
      <div className="bg-linear-to-r from-indigo-700 via-indigo-800 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-white/10 to-transparent pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center font-black text-2xl text-white shadow-inner">
              {displayName.slice(-1)}
            </div>
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-indigo-200 text-xs font-semibold mb-1 border border-white/10">
                <GraduationCap className="w-3.5 h-3.5" />
                Lớp {displayClass} • Niên khóa 2025 - 2026
              </div>
              <h2 className="text-2xl font-black tracking-tight">{displayName}</h2>
              <p className="text-xs text-indigo-200 font-mono mt-0.5">Mã số: {displayCode}</p>
            </div>
          </div>

          {/* Quick Metrics (Privacy enforced before publication) */}
          <div className="grid grid-cols-3 gap-3 w-full md:w-auto">
            <div className="bg-white/10 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10 text-center">
              <span className="text-[11px] text-indigo-200 font-medium block">Số bài thi</span>
              <span className="text-xl font-black text-white">{myAttempts.length}</span>
            </div>
            <div className="bg-white/10 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10 text-center">
              <span className="text-[11px] text-indigo-200 font-medium block">Điểm đã công bố</span>
              <span className="text-lg font-black text-amber-300">
                {publishedAttempts.length > 0 ? `${publishedTotalScore.toFixed(1)} đ` : 'Chờ công bố'}
              </span>
            </div>
            <div className="bg-white/10 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10 text-center">
              <span className="text-[11px] text-indigo-200 font-medium block">Thứ hạng chính thức</span>
              <span className="text-lg font-black text-emerald-300">
                {myOfficialRank ? `#${myOfficialRank.rank}` : 'Chưa công bố'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('exams')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'exams'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <FileText className="w-4 h-4" />
          Kỳ thi đang mở ({availableExams.length})
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'history'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Award className="w-4 h-4" />
          Lịch sử &amp; Kết quả của tôi ({myAttempts.length})
        </button>

        <button
          onClick={() => setActiveTab('rankings')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'rankings'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Trophy className="w-4 h-4" />
          Bảng xếp hạng chính thức
          {!latestPublishedRanking && <Lock className="w-3.5 h-3.5 opacity-75" />}
        </button>

        <button
          onClick={() => setActiveTab('topics')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'topics'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Chuyên đề ôn tập ({visibleStudyTopics.length})
        </button>
      </div>

      {/* TAB 1: AVAILABLE EXAMS */}
      {activeTab === 'exams' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {availableExams.map((exam) => {
            const hasAttempted = myAttempts.some(
              (a) => a.examId === exam.id && a.status !== 'in_progress'
            );
            const assignedRoom = findRoomForStudentInExam(
              exam,
              {
                id: student?.id || currentUser?.studentId || currentUser?.id,
                studentCode: student?.studentCode || currentUser?.username,
              },
              students,
              classes
            );

            return (
              <div
                key={exam.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs hover:border-indigo-300 hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                        {exam.subject} - Khối {exam.grade}
                      </span>
                      {assignedRoom && (
                        <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {assignedRoom.name}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono text-slate-400">{exam.code}</span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 mb-2 leading-snug">{exam.title}</h3>
                  <p className="text-xs text-slate-500 mb-4 line-clamp-2">{exam.description}</p>

                  <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 text-xs text-slate-600 mb-4 border border-slate-100">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Thời gian:</span>
                      <strong className="text-slate-800">{exam.durationMinutes} phút</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Số câu:</span>
                      <strong className="text-indigo-600">{exam.questionIds.length} câu</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Thang điểm:</span>
                      <strong className="text-slate-800">{exam.totalPoints} đ</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-4">
                    <Shield className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Yêu cầu Camera &amp; Giám sát toàn màn hình</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    Hạn nộp: {exam.endTime.slice(0, 10)}
                  </span>

                  {hasAttempted ? (
                    <span className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600">
                      ✓ Đã hoàn thành
                    </span>
                  ) : (
                    <button
                      onClick={() => startExam(exam.id)}
                      className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
                    >
                      <PlayCircle className="w-4 h-4" />
                      Vào phòng thi bảo mật
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: MY EXAM RESULTS & SUBMISSIONS (Gated until published) */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-start gap-3 text-xs text-indigo-900">
            <Lock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <strong>Quy định bảo mật kết quả:</strong> Học sinh không được xem đáp án chi tiết, điểm của học sinh khác hoặc bảng xếp hạng khi Ban tổ chức chưa công bố chính thức kết quả kỳ thi.
            </div>
          </div>

          {myAttempts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
              <Award className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="font-semibold text-slate-600">Bạn chưa có bài thi nào đã nộp.</p>
              <p className="text-xs mt-1">Hãy tham gia các bài kiểm tra đang mở để tích lũy kết quả dự thi!</p>
            </div>
          ) : (
            myAttempts.map((atm) => {
              const published = isExamResultsPublished(atm.examId);
              return (
                <div
                  key={atm.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-indigo-200 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-slate-500">{atm.startTime.slice(0, 10)}</span>
                      {!published ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800 inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          Chờ công bố kết quả
                        </span>
                      ) : (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            atm.status === 'disqualified'
                              ? 'bg-rose-100 text-rose-800'
                              : atm.passed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {atm.status === 'disqualified' ? 'Đình chỉ' : atm.passed ? 'ĐẠT' : 'CHƯA ĐẠT'}
                        </span>
                      )}
                    </div>
                    <h4 className="text-base font-bold text-slate-900">{atm.examTitle}</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Thời gian nộp: {atm.submitTime || 'Chưa ghi nhận'} • Vi phạm an ninh:{' '}
                      <strong className={atm.violations.length > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                        {atm.violations.length} sự kiện
                      </strong>
                    </p>
                  </div>

                  <div className="text-right sm:self-center flex flex-col items-end gap-2">
                    {published ? (
                      <>
                        <div>
                          <div className="text-3xl font-black text-indigo-600">
                            {atm.score} <span className="text-sm font-normal text-slate-400">/ {atm.totalScore}</span>
                          </div>
                          <span className="text-[11px] text-emerald-600 font-semibold block">
                            Đã công bố chính thức
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const matchedExam = exams.find((e) => e.id === atm.examId);
                            const roomLabel =
                              atm.roomName ||
                              (matchedExam
                                ? findRoomForStudentInExam(
                                    matchedExam,
                                    {
                                      id: student?.id || currentUser?.studentId || currentUser?.id,
                                      studentCode: atm.studentCode,
                                    },
                                    students,
                                    classes
                                  )?.name
                                : undefined);
                            const ratio =
                              atm.totalScore > 0 ? (atm.score / atm.totalScore) * 10 : atm.score;
                            const classification =
                              ratio >= 9
                                ? 'Xuất sắc'
                                : ratio >= 8
                                ? 'Giỏi'
                                : ratio >= 6.5
                                ? 'Khá'
                                : ratio >= 5
                                ? 'Trung bình'
                                : 'Chưa đạt';
                            setScoreSlipItem({
                              id: atm.id,
                              recipientType: 'individual',
                              recipientName: atm.studentName,
                              studentCode: atm.studentCode,
                              className: atm.className,
                              grade: matchedExam?.grade,
                              roomName: roomLabel,
                              examTitle: matchedExam?.title || atm.examTitle,
                              examCode: matchedExam?.code,
                              subject: matchedExam?.subject,
                              academicYearName: currentAcademicYear?.name,
                              score: atm.score,
                              totalScore: atm.totalScore,
                              classification,
                              passed: atm.passed,
                              disqualified: atm.status === 'disqualified',
                              answeredCount: Object.keys(atm.answers || {}).length,
                              totalQuestions: matchedExam?.questionIds.length,
                              violationCount: atm.violations.length,
                              startTime: atm.startTime,
                              submitTime: atm.submitTime,
                              proctorNotes: atm.proctorNotes,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold cursor-pointer transition-colors"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>In Phiếu điểm</span>
                        </button>
                      </>
                    ) : (
                      <div className="px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-center">
                        <div className="text-xs font-bold text-slate-700">Chưa công bố điểm</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Đáp án &amp; điểm đang được niêm phong</div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: OFFICIAL RANKINGS (Strictly gated to latestPublishedRanking) */}
      {activeTab === 'rankings' && (
        <div className="space-y-6">
          {!latestPublishedRanking ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center shadow-xs space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
                <Lock className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-black text-slate-900">
                Bảng xếp hạng chưa được Ban tổ chức công bố
              </h3>
              <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                Theo quy chế khảo thí, học sinh không được xem điểm của học sinh khác hoặc bảng xếp hạng cá nhân / tập thể khi Ban tổ chức chưa hoàn tất chấm và công bố kết quả chính thức.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="bg-linear-to-r from-amber-500 to-indigo-700 rounded-2xl p-5 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full mb-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Công bố chính thức
                  </div>
                  <h3 className="text-lg font-black">{latestPublishedRanking.title}</h3>
                  <p className="text-xs text-amber-100 mt-0.5">
                    Công bố lúc: {new Date(latestPublishedRanking.publishedAt).toLocaleString('vi-VN')} • Bởi {latestPublishedRanking.publishedBy}
                  </p>
                </div>
              </div>

              {/* Class Collective Ranking (only shown when enabled in rules) */}
              {latestPublishedRanking.rulesSnapshot?.enableClassRanking !== false &&
                latestPublishedRanking.classRankings.length > 0 && (() => {
                  const officialScope: CollectiveRankingScope =
                    latestPublishedRanking.rulesSnapshot?.collectiveRankingScope || 'school';
                  const grouped = groupClassRankingsByScope(
                    latestPublishedRanking.classRankings,
                    classScopeView
                  );

                  return (
                    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                      <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm">
                            Bảng Xếp Hạng Tập Thể Lớp
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Phạm vi trao giải chính thức:{' '}
                            <strong>
                              {officialScope === 'by_grade'
                                ? 'Theo Khối'
                                : officialScope === 'by_campus'
                                ? 'Theo Điểm trường (Điểm chính / Phân hiệu)'
                                : 'Toàn trường'}
                            </strong>
                          </p>
                        </div>

                        <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl gap-1">
                          <button
                            type="button"
                            onClick={() => setClassScopeView('school')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              classScopeView === 'school'
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:bg-white'
                            }`}
                          >
                            Toàn trường
                          </button>
                          <button
                            type="button"
                            onClick={() => setClassScopeView('by_grade')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              classScopeView === 'by_grade'
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:bg-white'
                            }`}
                          >
                            Theo Khối
                          </button>
                          <button
                            type="button"
                            onClick={() => setClassScopeView('by_campus')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              classScopeView === 'by_campus'
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:bg-white'
                            }`}
                          >
                            Theo Điểm trường
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-200">
                        {grouped.map((grp) => (
                          <div key={grp.groupKey}>
                            {classScopeView !== 'school' && (
                              <div className="px-4 py-2 bg-indigo-50/70 border-b border-indigo-100 flex items-center justify-between text-xs font-bold text-indigo-900">
                                <span>{grp.groupLabel}</span>
                                <span className="text-[11px] font-semibold text-indigo-700">
                                  {grp.eligibleClasses}/{grp.totalClasses} lớp đủ ĐK • TB {grp.avgCompositeScore.toFixed(2)} đ
                                </span>
                              </div>
                            )}
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs text-slate-600">
                                <thead className="bg-slate-50 uppercase font-semibold text-slate-500 border-b border-slate-200">
                                  <tr>
                                    <th className="py-3 px-4">Hạng / Giải</th>
                                    <th className="py-3 px-4">Lớp / Điểm trường</th>
                                    <th className="py-3 px-4">Tham gia</th>
                                    <th className="py-3 px-4">LT Bình quân</th>
                                    <th className="py-3 px-4">Điểm thưởng</th>
                                    <th className="py-3 px-4 text-right">Điểm tổng hợp</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {grp.classes.map((cls) => {
                                    const dispRank =
                                      classScopeView === 'by_grade'
                                        ? cls.gradeRank
                                        : classScopeView === 'by_campus'
                                        ? cls.campusRank
                                        : cls.schoolRank ?? cls.rank;
                                    return (
                                      <tr
                                        key={cls.classId}
                                        className={!cls.isEligible ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50'}
                                      >
                                        <td className="py-3 px-4 font-bold">
                                          {cls.isEligible ? (
                                            <span className="inline-flex items-center gap-1.5">
                                              <span>#{dispRank}</span>
                                              {cls.awardTitle && officialScope === classScopeView && (
                                                <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-100 text-amber-800 border border-amber-200">
                                                  {cls.awardTitle}
                                                </span>
                                              )}
                                            </span>
                                          ) : (
                                            <span className="text-[11px] text-rose-600 font-semibold">Không đủ điều kiện</span>
                                          )}
                                        </td>
                                        <td className="py-3 px-4 font-bold text-slate-900">
                                          Lớp {cls.className}{' '}
                                          <span className="text-[10px] font-medium text-slate-500">
                                            ({cls.campus || 'Điểm chính'})
                                          </span>
                                        </td>
                                        <td className="py-3 px-4">
                                          {cls.validParticipantCount}/{cls.fixedStudentCount} ({cls.participationRate.toFixed(1)}%)
                                        </td>
                                        <td className="py-3 px-4 font-semibold">{cls.theoreticalAverageScore.toFixed(2)}</td>
                                        <td className="py-3 px-4 text-emerald-700 font-bold">+{cls.participationBonus}</td>
                                        <td className="py-3 px-4 text-right font-black text-indigo-700">
                                          {cls.compositeScore.toFixed(2)} / {latestPublishedRanking.rulesSnapshot.theoreticalMaxScale + Math.max(...latestPublishedRanking.rulesSnapshot.bonusBrackets.map((b) => b.points), 10)}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

              {/* Individual Ranking */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-900 text-sm">Bảng Xếp Hạng Cá Nhân Chính Thức</h4>
                  {latestPublishedRanking.rulesSnapshot?.enableClassRanking === false && (
                    <span className="text-[11px] font-semibold text-slate-500">
                      Chế độ chỉ xếp hạng cá nhân
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 uppercase font-semibold text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Hạng</th>
                        <th className="py-3 px-4">Mã HS</th>
                        <th className="py-3 px-4">Họ và tên</th>
                        <th className="py-3 px-4">Lớp</th>
                        <th className="py-3 px-4">Tổng điểm</th>
                        <th className="py-3 px-4 text-right">Thời gian làm bài</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {latestPublishedRanking.individualRankings.map((ind) => (
                        <tr
                          key={ind.studentId}
                          className={
                            student && ind.studentId === student.id ? 'bg-indigo-50/70 font-semibold' : 'hover:bg-slate-50'
                          }
                        >
                          <td className="py-3 px-4 font-black text-indigo-700">#{ind.rank}</td>
                          <td className="py-3 px-4 font-mono">{ind.studentCode}</td>
                          <td className="py-3 px-4 font-bold text-slate-900">{ind.studentName}</td>
                          <td className="py-3 px-4">{ind.className}</td>
                          <td className="py-3 px-4 font-black text-amber-600">{ind.totalRawScore.toFixed(1)} đ</td>
                          <td className="py-3 px-4 text-right font-mono">{formatDurationSeconds(ind.totalDurationSeconds)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STUDY TOPICS */}
      {activeTab === 'topics' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {visibleStudyTopics.map((topic) => {
            const mats = topic.materials || [];
            return (
              <div
                key={topic.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-indigo-200 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-100 inline-block">
                      {topic.subject} - Khối {topic.grade}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {mats.length} học liệu
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 mb-2 leading-snug">{topic.title}</h3>
                  <p className="text-xs text-slate-500 mb-4 line-clamp-3">{topic.description}</p>

                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {topic.tags.map((tag, tIdx) => (
                      <span key={tIdx} className="px-2 py-0.5 rounded text-[11px] bg-slate-100 text-slate-600">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Tác giả: {topic.author}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTopic(topic);
                      setActiveMaterial((topic.materials && topic.materials[0]) || null);
                    }}
                    className="font-semibold text-indigo-600 cursor-pointer hover:underline"
                  >
                    Xem học liệu ({mats.length}) →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Study Topic Detail & Embedded Material Player Modal */}
      {selectedTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-6">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <span className="text-xs font-bold text-indigo-600">
                  {selectedTopic.subject} • Khối {selectedTopic.grade} • {selectedTopic.author}
                </span>
                <h3 className="text-lg font-bold text-slate-900">{selectedTopic.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTopic(null);
                  setActiveMaterial(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedTopic.description && (
              <p className="text-xs text-slate-600 leading-relaxed">{selectedTopic.description}</p>
            )}

            {/* Learning Material Selector List */}
            {(selectedTopic.materials || []).length > 0 ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(selectedTopic.materials || []).map((mat) => {
                    const isSelected = activeMaterial?.id === mat.id;
                    const IconComp =
                      mat.type === 'youtube'
                        ? Youtube
                        : mat.type === 'video'
                        ? Video
                        : mat.type === 'document'
                        ? FileText
                        : Globe;
                    return (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => setActiveMaterial(mat)}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                          isSelected
                            ? 'bg-indigo-50 border-indigo-400 ring-2 ring-indigo-500/15'
                            : 'bg-slate-50 border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <IconComp
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            mat.type === 'youtube'
                              ? 'text-rose-500'
                              : mat.type === 'video'
                              ? 'text-purple-500'
                              : mat.type === 'document'
                              ? 'text-sky-500'
                              : 'text-emerald-600'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 line-clamp-1">
                            {mat.title}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                            <span>{mat.sourceName || mat.type}</span>
                            {mat.durationOrSize && <span>• {mat.durationOrSize}</span>}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeMaterial && (
                  <div className="space-y-2">
                    {activeMaterial.description && (
                      <p className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                        {activeMaterial.description}
                      </p>
                    )}
                    <EmbeddedMaterialViewer material={activeMaterial} theme="light" />
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                Chuyên đề này hiện chưa có học liệu đính kèm.
              </div>
            )}

            <div className="flex items-center justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setSelectedTopic(null);
                  setActiveMaterial(null);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Score Slip Print Modal (Read-only student view) */}
      {scoreSlipItem && (
        <OfficialPrintModal
          isOpen={true}
          onClose={() => setScoreSlipItem(null)}
          initialMode="score_slip"
          items={[scoreSlipItem]}
          readOnlyStudentView={true}
          allowModeSwitch={false}
          contextTitle={`Phiếu báo điểm: ${scoreSlipItem.examTitle}`}
        />
      )}
    </div>
  );
};

