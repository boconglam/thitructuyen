import React, { useMemo, useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  RankingRuleConfig,
  TieBreakerCriterion,
  PublishedRankingSnapshot,
  CollectiveRankingScope,
} from '../../types';
import { initialRankingRules } from '../../data/initialData';
import {
  calculateContestRankings,
  formatDurationSeconds,
  groupClassRankingsByScope,
} from '../../utils/rankingEngine';
import { exportToExcel } from '../../utils/excelHelper';
import {
  Trophy,
  Award,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  History,
  Download,
  Megaphone,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
  Eye,
  Trash2,
  X,
  Search,
  Lock,
  Clock,
  Sparkles,
  CheckSquare,
  Square,
  School,
  Medal,
  Layers,
  Building2,
  Globe,
  Printer,
  FileText,
} from 'lucide-react';
import {
  OfficialPrintModal,
  OfficialDocumentKind,
  PrintableDocumentItem,
} from '../common/OfficialPrintModal';

interface OfficialRankingBoardProps {
  defaultExamId?: string;
}

const TIE_BREAKER_META: Record<
  TieBreakerCriterion,
  { label: string; desc: string }
> = {
  theoretical_avg: {
    label: 'Điểm lý thuyết bình quân cao hơn',
    desc: 'Tổng điểm quy đổi của học sinh có bài thi hợp lệ / Số HS có bài thi hợp lệ.',
  },
  participation_rate: {
    label: 'Tỷ lệ học sinh tham gia hợp lệ cao hơn',
    desc: 'Số HS có bài thi hợp lệ / Sĩ số chốt cố định của lớp (%).',
  },
  avg_individual_rank: {
    label: 'Thứ hạng bình quân của học sinh thấp hơn',
    desc: 'Tổng thứ hạng cá nhân toàn cuộc thi của HS trong lớp / Số HS hợp lệ (ví dụ (1+2+7)/3 = 3,33 ưu tiên hơn 4,00).',
  },
  avg_completion_time: {
    label: 'Thời gian hoàn thành bài thi bình quân thấp hơn',
    desc: 'Tiêu chí phụ cuối cùng khi mọi tiêu chí chất lượng học tập phía trên bằng nhau.',
  },
};

export const OfficialRankingBoard: React.FC<OfficialRankingBoardProps> = ({
  defaultExamId,
}) => {
  const {
    exams,
    attempts,
    classes,
    students,
    rankingRules,
    updateRankingRules,
    updateClass,
    publishedRankings,
    latestPublishedRanking,
    publishOfficialRankings,
    unpublishRankingSnapshot,
    currentAcademicYear,
    currentUser,
  } = useApp();

  const canManageRankings =
    currentUser?.role === 'super_admin' || currentUser?.role === 'admin';

  // Multi-contest selection state
  const [selectedExamIds, setSelectedExamIds] = useState<string[]>(() => {
    if (defaultExamId) return [defaultExamId];
    return exams[0]?.id ? [exams[0].id] : [];
  });

  useEffect(() => {
    if (selectedExamIds.length === 0 && exams[0]?.id) {
      setSelectedExamIds([exams[0].id]);
    }
  }, [exams, selectedExamIds.length]);

  const [customPublishTitle, setCustomPublishTitle] = useState('');
  const [showRuleEditor, setShowRuleEditor] = useState(false);
  const [draftRules, setDraftRules] = useState<RankingRuleConfig>(() =>
    JSON.parse(JSON.stringify(rankingRules))
  );

  useEffect(() => {
    setDraftRules(JSON.parse(JSON.stringify(rankingRules)));
  }, [rankingRules]);

  // Sub-view & filters
  const [boardView, setBoardView] = useState<'collective' | 'individual' | 'history'>(() =>
    rankingRules.enableClassRanking === false ? 'individual' : 'collective'
  );
  const [individualSearch, setIndividualSearch] = useState('');
  const [individualClassFilter, setIndividualClassFilter] = useState('all');

  // Inline feedback & modals
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [editingDenominatorClassId, setEditingDenominatorClassId] = useState<string | null>(null);
  const [denominatorInput, setDenominatorInput] = useState<number>(0);
  const [confirmUnpublishId, setConfirmUnpublishId] = useState<string | null>(null);
  const [viewingSnapshot, setViewingSnapshot] = useState<PublishedRankingSnapshot | null>(null);
  const [printState, setPrintState] = useState<{
    isOpen: boolean;
    mode: OfficialDocumentKind;
    items: PrintableDocumentItem[];
    initialIndex: number;
  }>({
    isOpen: false,
    mode: 'certificate',
    items: [],
    initialIndex: 0,
  });

  const toggleExamSelection = (examId: string) => {
    setSelectedExamIds((prev) => {
      if (prev.includes(examId)) {
        if (prev.length === 1) return prev; // Keep at least 1 selected
        return prev.filter((id) => id !== examId);
      }
      return [...prev, examId];
    });
  };

  const selectAllExams = () => {
    setSelectedExamIds(exams.map((e) => e.id));
  };

  // Compute live rankings using current draftRules (preview) or saved rules
  const activeRulesForCalc = showRuleEditor ? draftRules : rankingRules;
  const isClassRankingEnabled = activeRulesForCalc.enableClassRanking !== false;
  const activeCollectiveScope: CollectiveRankingScope =
    activeRulesForCalc.collectiveRankingScope || 'school';

  const [collectiveScopeView, setCollectiveScopeView] = useState<CollectiveRankingScope>(
    () => activeRulesForCalc.collectiveRankingScope || 'school'
  );
  const [groupSubFilter, setGroupSubFilter] = useState<string>('all');

  useEffect(() => {
    setCollectiveScopeView(activeCollectiveScope);
    setGroupSubFilter('all');
  }, [activeCollectiveScope]);

  const handleChangeCollectiveScope = (scope: CollectiveRankingScope) => {
    setCollectiveScopeView(scope);
    setGroupSubFilter('all');
    if (showRuleEditor) {
      setDraftRules((prev) => ({ ...prev, collectiveRankingScope: scope }));
    } else {
      const nextRules: RankingRuleConfig = {
        ...rankingRules,
        collectiveRankingScope: scope,
      };
      updateRankingRules(nextRules);
      const label =
        scope === 'by_grade'
          ? 'Theo Khối (10, 11, 12)'
          : scope === 'by_campus'
          ? 'Theo Điểm trường (Điểm chính / Phân hiệu)'
          : 'Toàn trường';
      setFeedbackBanner({
        type: 'success',
        text: `Đã chuyển phạm vi xếp hạng & trao giải tập thể sang chế độ: ${label}.`,
      });
    }
  };

  useEffect(() => {
    if (!isClassRankingEnabled && boardView === 'collective') {
      setBoardView('individual');
    }
  }, [isClassRankingEnabled, boardView]);

  const handleToggleClassRanking = (enabled: boolean) => {
    if (showRuleEditor) {
      setDraftRules((prev) => ({ ...prev, enableClassRanking: enabled }));
    } else {
      const nextRules: RankingRuleConfig = {
        ...rankingRules,
        enableClassRanking: enabled,
      };
      updateRankingRules(nextRules);
      setFeedbackBanner({
        type: 'success',
        text: enabled
          ? 'Đã bật xếp hạng theo tập thể lớp song song với xếp hạng cá nhân.'
          : 'Đã tắt xếp hạng theo tập thể lớp — cuộc thi chỉ xếp hạng cá nhân.',
      });
    }
  };

  const computed = useMemo(
    () =>
      calculateContestRankings({
        examIds: selectedExamIds,
        exams,
        attempts,
        classes,
        students,
        rules: activeRulesForCalc,
      }),
    [selectedExamIds, exams, attempts, classes, students, activeRulesForCalc]
  );

  const groupedCollective = useMemo(
    () => groupClassRankingsByScope(computed.classRankings, collectiveScopeView),
    [computed.classRankings, collectiveScopeView]
  );

  const visibleCollectiveGroups = useMemo(() => {
    if (groupSubFilter === 'all') return groupedCollective;
    return groupedCollective.filter((g) => g.groupKey === groupSubFilter);
  }, [groupedCollective, groupSubFilter]);

  const filteredIndividuals = useMemo(() => {
    return computed.individualRankings.filter((ind) => {
      const matchSearch =
        !individualSearch.trim() ||
        ind.studentName.toLowerCase().includes(individualSearch.toLowerCase()) ||
        ind.studentCode.toLowerCase().includes(individualSearch.toLowerCase());
      const matchClass =
        individualClassFilter === 'all' || ind.className === individualClassFilter;
      return matchSearch && matchClass;
    });
  }, [computed.individualRankings, individualSearch, individualClassFilter]);

  const moveTieBreaker = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= draftRules.tieBreakerOrder.length) return;
    const nextOrder = [...draftRules.tieBreakerOrder];
    const [item] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, item);
    setDraftRules((prev) => ({ ...prev, tieBreakerOrder: nextOrder }));
  };

  const handleSaveRules = () => {
    updateRankingRules(draftRules);
    setFeedbackBanner({
      type: 'success',
      text: 'Đã lưu cấu hình điều lệ xếp hạng & cơ cấu giải thưởng vào hệ thống.',
    });
  };

  const handleResetRules = () => {
    const cloned = JSON.parse(JSON.stringify(initialRankingRules));
    setDraftRules(cloned);
    updateRankingRules(cloned);
    setFeedbackBanner({
      type: 'success',
      text: 'Đã khôi phục điều lệ xếp hạng về quy chuẩn mặc định (> 75% tham gia, tối đa 110 điểm).',
    });
  };

  const handlePublishOfficial = () => {
    if (selectedExamIds.length === 0) {
      setFeedbackBanner({
        type: 'error',
        text: 'Vui lòng chọn ít nhất 1 cuộc thi để công bố bảng xếp hạng.',
      });
      return;
    }
    const snap = publishOfficialRankings(
      selectedExamIds,
      customPublishTitle.trim() || undefined,
      showRuleEditor ? draftRules : undefined
    );
    setFeedbackBanner({
      type: 'success',
      text: `Đã công bố chính thức "${snap.title}" lúc ${snap.publishedAt}. Học sinh & trang tra cứu hiện đã xem được bảng xếp hạng này.`,
    });
    setCustomPublishTitle('');
  };

  const handleSaveDenominator = (classId: string) => {
    const safeVal = Math.max(1, Math.round(denominatorInput));
    updateClass(classId, { lockedStudentCount: safeVal });
    setEditingDenominatorClassId(null);
    setFeedbackBanner({
      type: 'success',
      text: `Đã cập nhật sĩ số chốt cố định làm mẫu số xếp hạng: ${safeVal} học sinh.`,
    });
  };

  const handleExportRankingsExcel = () => {
    const classRows = computed.classRankings.map((c) => ({
      'Phạm Vi Xếp Hạng': c.rankingScopeLabel || 'Toàn trường',
      'Hạng Chính Thức': c.rank ? `Hạng ${c.rank}` : 'Không đủ ĐK',
      'Hạng Toàn Trường': c.schoolRank ? `#${c.schoolRank}` : '---',
      'Hạng Trong Khối': c.gradeRank ? `#${c.gradeRank}` : '---',
      'Hạng Điểm Trường': c.campusRank ? `#${c.campusRank}` : '---',
      'Giải Thưởng': c.awardTitle || '---',
      'Giá Trị Giải': c.awardValue || '---',
      'Lớp': c.className,
      'Khối': c.grade,
      'Điểm Trường': c.campus || 'Điểm chính',
      'GVCN': c.homeroomTeacherName || '',
      'Sĩ Số Chốt (Mẫu số)': c.fixedStudentCount,
      'HS Tham Gia Hợp Lệ': c.validParticipantCount,
      'Tỷ Lệ Tham Gia (%)': c.participationRate,
      'Đủ ĐK Tranh Giải': c.isEligible ? 'Đủ điều kiện' : c.ineligibleReason || 'Không đủ ĐK',
      'Tổng Điểm Bài Thi': c.totalClassScore,
      'Điểm LT Bình Quân (/100)': c.theoreticalAverageScore,
      'Điểm Thưởng Tỷ Lệ': c.participationBonus,
      'Điểm Tổng Hợp (/110)': c.compositeScore,
      'Thứ Hạng TB Cá Nhân': c.validParticipantCount > 0 ? c.averageIndividualRank : '---',
      'TG Hoàn Thành TB': c.validParticipantCount > 0 ? formatDurationSeconds(c.averageCompletionSeconds) : '---',
      'Ghi Chú Phân Định': c.tieBreakNote || '',
    }));

    exportToExcel(
      classRows,
      `Bang_Xep_Hang_Tap_The_${new Date().toISOString().slice(0, 10)}`,
      'XepHangTapThe'
    );
  };

  const handleExportIndividualExcel = () => {
    const indRows = computed.individualRankings.map((ind) => ({
      'Hạng': ind.rank,
      'Mã Học Sinh': ind.studentCode,
      'Họ và Tên': ind.studentName,
      'Lớp': ind.className,
      'Số Bài Hợp Lệ': ind.validExamCount,
      'Tổng Điểm Bài Thi': ind.totalRawScore,
      'Thang Điểm Gốc': ind.totalPossibleScore,
      'Điểm Quy Đổi (/100)': ind.convertedScore100,
      'Thời Gian Làm Bài': formatDurationSeconds(ind.totalDurationSeconds),
    }));

    exportToExcel(
      indRows,
      `Bang_Xep_Hang_Ca_Nhan_${new Date().toISOString().slice(0, 10)}`,
      'XepHangCaNhan'
    );
  };

  const selectedExamTitles = exams
    .filter((e) => selectedExamIds.includes(e.id))
    .map((e) => e.title);

  const openCollectiveCertificates = (targetClassId?: string) => {
    const eligible = computed.classRankings.filter((c) => c.isEligible);
    const sourceList = eligible.length > 0 ? eligible : computed.classRankings;
    if (sourceList.length === 0) return;

    const examNames =
      selectedExamTitles.length === 1
        ? selectedExamTitles[0]
        : `Hội thi tổng hợp (${selectedExamTitles.length} cuộc thi)`;

    const items: PrintableDocumentItem[] = sourceList.map((cls) => ({
      id: `cls-cert-${cls.classId}`,
      recipientType: 'collective',
      recipientName: cls.className,
      className: cls.className,
      grade: cls.grade,
      examTitle: examNames,
      academicYearName: currentAcademicYear?.name,
      score: Number(cls.compositeScore.toFixed(2)),
      totalScore:
        activeRulesForCalc.theoreticalMaxScale +
        Math.max(...activeRulesForCalc.bonusBrackets.map((b) => b.points), 10),
      awardTitle: cls.awardTitle || undefined,
      rankLabel: cls.rank ? `Hạng ${cls.rank}` : undefined,
      customAchievementText: cls.awardTitle
        ? `Đã đạt ${cls.awardTitle} (${cls.rankingScopeLabel || 'Toàn trường'}, Số điểm: ${cls.compositeScore.toFixed(
            2
          )}) trong ${examNames}.`
        : `Đã hoàn thành tốt ${examNames} (${cls.rankingScopeLabel || 'Toàn trường'}, Số điểm: ${cls.compositeScore.toFixed(
            2
          )}).`,
    }));

    const idx = targetClassId
      ? Math.max(
          0,
          sourceList.findIndex((c) => c.classId === targetClassId)
        )
      : 0;
    setPrintState({
      isOpen: true,
      mode: 'certificate',
      items,
      initialIndex: idx,
    });
  };

  const openIndividualPrint = (
    mode: OfficialDocumentKind,
    targetStudentId?: string
  ) => {
    const source =
      filteredIndividuals.length > 0
        ? filteredIndividuals
        : computed.individualRankings;
    if (source.length === 0) return;
    const examNames =
      selectedExamTitles.length === 1
        ? selectedExamTitles[0]
        : `Hội thi tổng hợp (${selectedExamTitles.length} cuộc thi)`;

    // Build official award slots strictly from Organizing Committee prize rules
    const sortedPrizes = [...activeRulesForCalc.prizes].sort((a, b) => a.rank - b.rank);
    const individualPrizeSlots: string[] = [];
    sortedPrizes.forEach((p) => {
      for (let k = 0; k < Math.max(0, p.count); k++) {
        individualPrizeSlots.push(p.title);
      }
    });

    const items: PrintableDocumentItem[] = source.map((ind) => {
      const score10 = Number((ind.convertedScore100 / 10).toFixed(2));
      const matchedPrizeTitle =
        ind.totalRawScore > 0 && ind.rank >= 1 && ind.rank <= individualPrizeSlots.length
          ? `${individualPrizeSlots[ind.rank - 1]} (Hạng ${ind.rank})`
          : undefined;
      return {
        id: `ind-cert-${ind.studentId}`,
        recipientType: 'individual',
        recipientName: ind.studentName,
        studentCode: ind.studentCode,
        className: ind.className,
        examTitle: examNames,
        academicYearName: currentAcademicYear?.name,
        score: ind.totalRawScore,
        totalScore: ind.totalPossibleScore,
        convertedScore100: ind.convertedScore100,
        rankLabel: `Hạng ${ind.rank}`,
        awardTitle: matchedPrizeTitle,
        classification:
          score10 >= 9
            ? 'Xuất sắc'
            : score10 >= 8
            ? 'Giỏi'
            : score10 >= 6.5
            ? 'Khá'
            : score10 >= 5
            ? 'Trung bình'
            : 'Chưa đạt',
        passed: score10 >= 5,
      };
    });

    const idx = targetStudentId
      ? Math.max(
          0,
          source.findIndex((s) => s.studentId === targetStudentId)
        )
      : 0;
    setPrintState({
      isOpen: true,
      mode,
      items,
      initialIndex: idx,
    });
  };

  return (
    <div className="space-y-6">
      {/* Inline Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-semibold ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Multi-Contest Selector & Official Publication Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <h3 className="text-base font-extrabold text-slate-900">
                {isClassRankingEnabled
                  ? 'Xếp Hạng Hội Thi Cá Nhân & Tập Thể (1 hoặc Nhiều Cuộc Thi)'
                  : 'Xếp Hạng Hội Thi Cá Nhân (Không Xếp Hạng Tập Thể Lớp)'}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Chọn một hoặc gộp nhiều cuộc thi để tổng hợp bảng xếp hạng. Ban tổ chức có thể tùy chỉnh điều lệ và công bố chính thức.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageRankings && (
              <button
                type="button"
                onClick={() => setShowRuleEditor((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  showRuleEditor
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>{showRuleEditor ? 'Ẩn cấu hình điều lệ' : 'Điều chỉnh Điều lệ & Giải thưởng'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                boardView === 'collective' && isClassRankingEnabled
                  ? openCollectiveCertificates()
                  : openIndividualPrint('certificate')
              }
              disabled={
                boardView === 'collective' && isClassRankingEnabled
                  ? computed.classRankings.length === 0
                  : computed.individualRankings.length === 0
              }
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white transition-all cursor-pointer disabled:opacity-50"
            >
              <Award className="w-3.5 h-3.5" />
              <span>In Giấy Chứng Nhận</span>
            </button>

            <button
              type="button"
              onClick={
                boardView === 'individual' || !isClassRankingEnabled
                  ? handleExportIndividualExcel
                  : handleExportRankingsExcel
              }
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {boardView === 'individual' || !isClassRankingEnabled
                  ? 'Xuất Excel Cá Nhân'
                  : 'Xuất Excel Tập Thể'}
              </span>
            </button>
          </div>
        </div>

        {/* Collective Class Ranking On/Off + Scope Mode Bar */}
        <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-slate-800 block">
                Xếp hạng theo tập thể lớp
              </span>
              <span className="text-[11px] text-slate-500">
                {isClassRankingEnabled
                  ? 'Đang bật: Tổng hợp cả bảng xếp hạng Cá nhân và Tập thể lớp (tính điểm thưởng tỷ lệ & trao giải lớp).'
                  : 'Đang tắt: Chỉ tính và công bố bảng xếp hạng Cá nhân, không xếp hạng tập thể lớp.'}
              </span>
            </div>

            {canManageRankings ? (
              <div className="inline-flex items-center bg-white p-1 rounded-xl border border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleClassRanking(true)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    isClassRankingEnabled
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Có xếp hạng tập thể lớp
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleClassRanking(false)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    !isClassRankingEnabled
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Không xếp hạng tập thể
                </button>
              </div>
            ) : (
              <span
                className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                  isClassRankingEnabled
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {isClassRankingEnabled ? 'Có xếp hạng tập thể lớp' : 'Chỉ xếp hạng cá nhân'}
              </span>
            )}
          </div>

          {isClassRankingEnabled && (
            <div className="pt-2.5 border-t border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-slate-800 block">
                  Phạm vi xếp hạng &amp; trao giải tập thể chính thức
                </span>
                <span className="text-[11px] text-slate-500">
                  {activeCollectiveScope === 'by_grade'
                    ? 'Xếp hạng và trao bộ giải Nhất/Nhì/Ba riêng cho từng Khối (Khối 12, Khối 11, Khối 10).'
                    : activeCollectiveScope === 'by_campus'
                    ? 'Xếp hạng và trao bộ giải Nhất/Nhì/Ba riêng theo Điểm trường (Điểm chính và Phân hiệu).'
                    : 'Xếp hạng và trao giải chung cho toàn bộ các lớp tham gia trong Toàn trường.'}
                </span>
              </div>

              {canManageRankings ? (
                <div className="inline-flex flex-wrap items-center bg-white p-1 rounded-xl border border-slate-200 shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => handleChangeCollectiveScope('school')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      activeCollectiveScope === 'school'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Toàn trường</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeCollectiveScope('by_grade')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      activeCollectiveScope === 'by_grade'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Theo Khối</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeCollectiveScope('by_campus')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      activeCollectiveScope === 'by_campus'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Theo Điểm trường</span>
                  </button>
                </div>
              ) : (
                <span className="px-3 py-1 rounded-lg text-xs font-bold bg-white text-indigo-700 border border-indigo-200">
                  {activeCollectiveScope === 'by_grade'
                    ? 'Trao giải Theo Khối'
                    : activeCollectiveScope === 'by_campus'
                    ? 'Trao giải Theo Điểm trường'
                    : 'Trao giải Toàn trường'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Multi-Contest Pill Checkboxes */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              Phạm vi cuộc thi tính xếp hạng ({selectedExamIds.length}/{exams.length} đã chọn):
            </span>
            <button
              type="button"
              onClick={selectAllExams}
              className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
            >
              Chọn gộp tất cả cuộc thi
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {exams.map((ex) => {
              const checked = selectedExamIds.includes(ex.id);
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => toggleExamSelection(ex.id)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    checked
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-3.5 h-3.5" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>
                    {ex.code} — {ex.title}
                  </span>
                  {ex.isResultsPublished && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                        checked
                          ? 'bg-emerald-400/20 text-emerald-100'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      Đã công bố
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Official Publish Controls (Admin / Super Admin only) */}
        {canManageRankings && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={customPublishTitle}
                onChange={(e) => setCustomPublishTitle(e.target.value)}
                placeholder={
                  selectedExamTitles.length === 1
                    ? `Tiêu đề công bố (Mặc định: Bảng xếp hạng chính thức: ${selectedExamTitles[0]})`
                    : `Tiêu đề công bố (Mặc định: Bảng xếp hạng tổng hợp ${selectedExamTitles.length} cuộc thi)`
                }
                className="flex-1 px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handlePublishOfficial}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold shadow-xs transition-all cursor-pointer whitespace-nowrap"
              >
                <Megaphone className="w-4 h-4" />
                <span>Công bố Bảng xếp hạng Chính thức</span>
              </button>
            </div>

            {latestPublishedRanking ? (
              <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Đang công bố: <strong>{latestPublishedRanking.publishedAt}</strong>
                </span>
              </div>
            ) : (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Chưa công bố chính thức (Học sinh bị ẩn kết quả & BXH)</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Configurable Rules Editor (Ban tổ chức điều chỉnh) */}
      {showRuleEditor && canManageRankings && (
        <div className="bg-white rounded-2xl border-2 border-indigo-200 p-5 shadow-md space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h4 className="text-sm font-extrabold text-indigo-900 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-600" />
                Cấu Hình Điều Lệ Tính Điểm & Tiêu Chí Xếp Hạng (Ban Tổ Chức)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Thay đổi tại đây cập nhật xem trước ngay lập tức cho bảng xếp hạng bên dưới.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetRules}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Mặc định</span>
              </button>
              <button
                type="button"
                onClick={handleSaveRules}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Lưu điều lệ</span>
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-slate-800 block">
                Áp dụng xếp hạng tập thể lớp cho cuộc thi
              </span>
              <span className="text-[11px] text-slate-500">
                Bỏ chọn nếu hội thi chỉ xét thành tích cá nhân và không xếp hạng theo tập thể lớp.
              </span>
            </div>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={draftRules.enableClassRanking !== false}
                onChange={(e) =>
                  setDraftRules((prev) => ({
                    ...prev,
                    enableClassRanking: e.target.checked,
                  }))
                }
                className="rounded border-slate-300 text-indigo-600 w-4 h-4"
              />
              <span>
                {draftRules.enableClassRanking !== false
                  ? 'Có xếp hạng theo tập thể lớp'
                  : 'Không xếp hạng theo tập thể lớp'}
              </span>
            </label>
          </div>

          {draftRules.enableClassRanking === false && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Chế độ xếp hạng tập thể lớp đang tắt — các tiêu chí tỷ lệ tham gia, điểm thưởng lớp và cơ cấu giải tập thể bên dưới sẽ tạm không áp dụng.
              </span>
            </div>
          )}

          <div
            className={`grid grid-cols-1 lg:grid-cols-2 gap-5 transition-opacity ${
              draftRules.enableClassRanking === false
                ? 'opacity-45 pointer-events-none select-none'
                : ''
            }`}
          >
            {/* Threshold & Scale & Bonus Brackets */}
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Ngưỡng tham gia tối thiểu (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={draftRules.minParticipationRate}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        minParticipationRate: Math.max(
                          0,
                          Math.min(100, Number(e.target.value) || 0)
                        ),
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <label className="flex items-center gap-1.5 mt-2 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftRules.minParticipationStrictGreater}
                      onChange={(e) =>
                        setDraftRules((prev) => ({
                          ...prev,
                          minParticipationStrictGreater: e.target.checked,
                        }))
                      }
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>Bắt buộc lớn hơn hẳn (&gt; {draftRules.minParticipationRate}%)</span>
                  </label>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Thang điểm lý thuyết quy đổi
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={draftRules.theoreticalMaxScale}
                    onChange={(e) =>
                      setDraftRules((prev) => ({
                        ...prev,
                        theoreticalMaxScale: Math.max(10, Number(e.target.value) || 100),
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg"
                  />
                  <p className="text-[10px] text-slate-500 mt-2">
                    Điểm tổng hợp tối đa ={' '}
                    <strong>
                      {draftRules.theoreticalMaxScale +
                        Math.max(...draftRules.bonusBrackets.map((b) => b.points), 0)}
                    </strong>{' '}
                    điểm
                  </p>
                </div>
              </div>

              {/* Participation Bonus Table */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-bold text-slate-800">
                    Bảng điểm thưởng tỷ lệ tham gia (Lớp ≤ {draftRules.minParticipationRate}%: 0đ)
                  </h5>
                </div>
                <div className="space-y-2">
                  {draftRules.bonusBrackets.map((br, idx) => (
                    <div
                      key={br.id}
                      className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200 text-xs"
                    >
                      <div className="col-span-6 font-semibold text-slate-700">
                        {br.label}
                      </div>
                      <div className="col-span-3 flex items-center gap-1">
                        <span className="text-[10px] text-slate-400">Từ</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={br.minRate}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setDraftRules((prev) => ({
                              ...prev,
                              bonusBrackets: prev.bonusBrackets.map((item, i) =>
                                i === idx ? { ...item, minRate: val } : item
                              ),
                            }));
                          }}
                          className="w-14 px-1.5 py-1 border border-slate-200 rounded text-center font-mono"
                        />
                        <span className="text-[10px] text-slate-400">%</span>
                      </div>
                      <div className="col-span-3 flex items-center justify-end gap-1">
                        <span className="text-[10px] text-slate-400">+</span>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={br.points}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setDraftRules((prev) => ({
                              ...prev,
                              bonusBrackets: prev.bonusBrackets.map((item, i) =>
                                i === idx ? { ...item, points: val } : item
                              ),
                            }));
                          }}
                          className="w-14 px-1.5 py-1 border border-indigo-200 rounded text-center font-bold text-indigo-700"
                        />
                        <span className="text-[10px] text-slate-500 font-bold">đ</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Tie-breakers Order & Prize Configuration */}
            <div className="space-y-4">
              {/* Tie Breaker Order */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <h5 className="text-xs font-bold text-slate-800">
                  Thứ tự ưu tiên phân định khi đồng điểm tổng hợp
                </h5>
                <div className="space-y-2">
                  {draftRules.tieBreakerOrder.map((crit, idx) => (
                    <div
                      key={crit}
                      className="flex items-center justify-between gap-2 bg-white p-2.5 rounded-xl border border-slate-200"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-black">
                            Ưu tiên {idx + 1}
                          </span>
                          <span className="truncate">{TIE_BREAKER_META[crit].label}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {TIE_BREAKER_META[crit].desc}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveTieBreaker(idx, -1)}
                          className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Tăng mức ưu tiên"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draftRules.tieBreakerOrder.length - 1}
                          onClick={() => moveTieBreaker(idx, 1)}
                          className="p-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Giảm mức ưu tiên"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Prize Structure */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <h5 className="text-xs font-bold text-slate-800">
                  Cơ cấu & Giá trị Giải thưởng Tập thể (Nhất, Nhì, Ba)
                </h5>
                <div className="space-y-2">
                  {draftRules.prizes.map((pr, idx) => (
                    <div
                      key={pr.rank}
                      className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200 text-xs"
                    >
                      <div className="col-span-3 font-extrabold text-amber-700">
                        {pr.rank === 1 ? '🥇' : pr.rank === 2 ? '🥈' : '🥉'} {pr.title}
                      </div>
                      <div className="col-span-3 flex items-center gap-1">
                        <span className="text-[10px] text-slate-400">SL:</span>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={pr.count}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setDraftRules((prev) => ({
                              ...prev,
                              prizes: prev.prizes.map((item, i) =>
                                i === idx ? { ...item, count: val } : item
                              ),
                            }));
                          }}
                          className="w-14 px-2 py-1 border border-slate-200 rounded font-bold text-center"
                        />
                      </div>
                      <div className="col-span-6">
                        <input
                          type="text"
                          value={pr.rewardValue}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftRules((prev) => ({
                              ...prev,
                              prizes: prev.prizes.map((item, i) =>
                                i === idx ? { ...item, rewardValue: val } : item
                              ),
                            }));
                          }}
                          placeholder="Giá trị / phần thưởng"
                          className="w-full px-2.5 py-1 border border-slate-200 rounded text-xs font-medium text-slate-700"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Bài thi hợp lệ (Phạm vi)
          </span>
          <div className="text-2xl font-black text-indigo-600 mt-1">
            {computed.validAttemptCount} bài
          </div>
          <span className="text-[11px] text-slate-500">
            Trên {computed.individualRankings.length} thí sinh
          </span>
        </div>

        {isClassRankingEnabled ? (
          <>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Lớp đủ ĐK tranh giải
              </span>
              <div className="text-2xl font-black text-emerald-600 mt-1">
                {computed.eligibleCount} lớp
              </div>
              <span className="text-[11px] text-slate-500">
                Tham gia {activeRulesForCalc.minParticipationStrictGreater ? '>' : '≥'}{' '}
                {activeRulesForCalc.minParticipationRate}% sĩ số chốt
              </span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Lớp không đủ điều kiện
              </span>
              <div className="text-2xl font-black text-rose-600 mt-1">
                {computed.ineligibleCount} lớp
              </div>
              <span className="text-[11px] text-slate-500">
                0 điểm thưởng tỷ lệ tham gia
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Chế độ xếp hạng
              </span>
              <div className="text-xl font-black text-slate-800 mt-1">
                Chỉ Cá Nhân
              </div>
              <span className="text-[11px] text-slate-500">
                Đã tắt xếp hạng tập thể lớp
              </span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Điểm cá nhân cao nhất
              </span>
              <div className="text-2xl font-black text-emerald-600 mt-1">
                {computed.individualRankings[0]
                  ? `${computed.individualRankings[0].totalRawScore} đ`
                  : '---'}
              </div>
              <span className="text-[11px] text-slate-500 truncate block">
                {computed.individualRankings[0]
                  ? `${computed.individualRankings[0].studentName} (${computed.individualRankings[0].className})`
                  : 'Chưa có bài thi hợp lệ'}
              </span>
            </div>
          </>
        )}

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Lịch sử công bố chính thức
          </span>
          <div className="text-2xl font-black text-amber-600 mt-1">
            {publishedRankings.length} bản
          </div>
          <span className="text-[11px] text-slate-500">
            {latestPublishedRanking
              ? `Mới nhất: ${latestPublishedRanking.publishedAt}`
              : 'Chưa có bản công bố'}
          </span>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs w-fit">
        {isClassRankingEnabled && (
          <button
            type="button"
            onClick={() => setBoardView('collective')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              boardView === 'collective'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <School className="w-4 h-4" />
            <span>Xếp Hạng Tập Thể Lớp ({computed.classRankings.length})</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setBoardView('individual')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            boardView === 'individual'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Medal className="w-4 h-4" />
          <span>Xếp Hạng Cá Nhân ({computed.individualRankings.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setBoardView('history')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            boardView === 'history'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Lịch Sử Công Bố ({publishedRankings.length})</span>
        </button>
      </div>

      {/* VIEW 1: COLLECTIVE CLASS RANKING TABLE */}
      {boardView === 'collective' && isClassRankingEnabled && (
        <div className="space-y-4">
          {/* Interactive Scope View Switcher (Toàn trường / Theo Khối / Theo Điểm trường) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 mr-1">
                Chế độ xem bảng xếp hạng tập thể:
              </span>
              <button
                type="button"
                onClick={() => {
                  setCollectiveScopeView('school');
                  setGroupSubFilter('all');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  collectiveScopeView === 'school'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Toàn trường</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCollectiveScopeView('by_grade');
                  setGroupSubFilter('all');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  collectiveScopeView === 'by_grade'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Theo Khối</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCollectiveScopeView('by_campus');
                  setGroupSubFilter('all');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  collectiveScopeView === 'by_campus'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Theo Điểm trường (Điểm chính / Phân hiệu)</span>
              </button>
            </div>

            {collectiveScopeView !== 'school' && groupedCollective.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setGroupSubFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    groupSubFilter === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Tất cả ({groupedCollective.length})
                </button>
                {groupedCollective.map((g) => (
                  <button
                    key={g.groupKey}
                    type="button"
                    onClick={() => setGroupSubFilter(g.groupKey)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      groupSubFilter === g.groupKey
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {g.groupLabel} ({g.totalClasses})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Group Comparison Cards when viewing by Grade or by Campus */}
          {collectiveScopeView !== 'school' && groupedCollective.length > 0 && (
            <div
              className={`grid grid-cols-1 ${
                groupedCollective.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
              } gap-4`}
            >
              {groupedCollective.map((grp) => (
                <div
                  key={grp.groupKey}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                        {collectiveScopeView === 'by_campus' ? (
                          <Building2 className="w-4 h-4" />
                        ) : (
                          <Layers className="w-4 h-4" />
                        )}
                      </span>
                      <div>
                        <h5 className="text-sm font-extrabold text-slate-900">
                          {grp.groupLabel}
                        </h5>
                        <span className="text-[11px] text-slate-500">
                          {grp.eligibleClasses}/{grp.totalClasses} lớp đủ ĐK tranh giải
                        </span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-extrabold">
                      {grp.participationRate}% tham gia
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
                    <div>
                      <span className="text-[10px] text-slate-400 block">HS Dự thi</span>
                      <strong className="text-xs font-extrabold text-slate-800">
                        {grp.totalParticipants}/{grp.totalFixedStudents}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">LT TB nhóm</span>
                      <strong className="text-xs font-extrabold text-slate-800">
                        {grp.avgTheoreticalScore.toFixed(2)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Tổng hợp TB</span>
                      <strong className="text-xs font-extrabold text-indigo-700">
                        {grp.avgCompositeScore.toFixed(2)}
                      </strong>
                    </div>
                  </div>

                  {grp.topClass ? (
                    <div className="p-2 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px] flex items-center justify-between">
                      <span className="font-bold text-amber-900">
                        🥇 Dẫn đầu: Lớp {grp.topClass.className}
                      </span>
                      <span className="font-black text-amber-700">
                        {grp.topClass.compositeScore.toFixed(2)} đ
                      </span>
                    </div>
                  ) : (
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500">
                      Chưa có lớp đủ điều kiện xếp hạng trong nhóm
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Podium Cards for Top 3 Awarded Classes (School-wide view) */}
          {collectiveScopeView === 'school' && computed.classRankings.some((c) => c.isEligible) && (
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 text-white shadow-lg border border-indigo-900/50">
              <div className="flex items-center justify-between flex-wrap gap-2 mb-5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-400" />
                  <h4 className="text-base font-black">
                    Vinh Danh Tập Thể Lớp Toàn Trường (Thang Tổng Hợp Tối Đa{' '}
                    {activeRulesForCalc.theoreticalMaxScale + 10} Điểm)
                  </h4>
                </div>
                <span className="text-[11px] font-semibold text-indigo-200">
                  Điểm tổng hợp = Điểm LT bình quân + Điểm thưởng tỷ lệ tham gia
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[...computed.classRankings]
                  .filter((c) => c.isEligible)
                  .sort((a, b) => (a.schoolRank ?? 999) - (b.schoolRank ?? 999))
                  .slice(0, 3)
                  .map((cls, idx) => (
                    <div
                      key={cls.classId}
                      className={`rounded-2xl p-5 border transition-all ${
                        idx === 0
                          ? 'bg-amber-500/15 border-amber-400/70 shadow-lg'
                          : idx === 1
                          ? 'bg-white/10 border-slate-300/40'
                          : 'bg-amber-900/20 border-amber-700/50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-2xl">
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/15 text-indigo-100">
                            {cls.campus || 'Điểm chính'}
                          </span>
                          {cls.awardTitle && activeCollectiveScope === 'school' && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-400 text-slate-950">
                              {cls.awardTitle}
                            </span>
                          )}
                        </div>
                      </div>
                      <h5 className="text-lg font-black text-white">
                        Lớp {cls.className}
                      </h5>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Khối {cls.grade} • GVCN: {cls.homeroomTeacherName || 'Chưa phân công'}
                      </p>
                      <div className="mt-3 grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-center">
                        <div>
                          <span className="text-[10px] text-slate-300 block">
                            Tổng hợp
                          </span>
                          <strong className="text-lg font-black text-amber-300">
                            {cls.compositeScore}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-300 block">
                            LT Bình quân
                          </span>
                          <strong className="text-sm font-bold text-white">
                            {cls.theoreticalAverageScore}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-300 block">
                            Thưởng TL
                          </span>
                          <strong className="text-sm font-bold text-emerald-300">
                            +{cls.participationBonus}đ ({cls.participationRate}%)
                          </strong>
                        </div>
                      </div>
                      {cls.awardValue && activeCollectiveScope === 'school' && (
                        <p className="mt-2.5 text-[11px] font-semibold text-amber-200 bg-black/25 px-2.5 py-1 rounded-lg">
                          Phần thưởng: {cls.awardValue}
                        </p>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Grouped Detailed Collective Table(s) */}
          {visibleCollectiveGroups.map((grp) => (
            <div
              key={grp.groupKey}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs"
            >
              <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>
                      Bảng Xếp Hạng Tập Thể — {grp.groupLabel}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                      {grp.eligibleClasses}/{grp.totalClasses} lớp đủ ĐK
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Chỉ xếp hạng &amp; thưởng điểm đối với lớp có tỷ lệ tham gia{' '}
                    {activeRulesForCalc.minParticipationStrictGreater ? '>' : '≥'}{' '}
                    {activeRulesForCalc.minParticipationRate}% trên sĩ số chốt cố định.
                  </p>
                </div>
                {canManageRankings && (
                  <span className="text-[11px] text-indigo-600 font-semibold">
                    Bấm vào Sĩ số chốt để nhập/chốt lại mẫu số trực tiếp
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50 uppercase font-semibold text-slate-500 border-b border-slate-200 text-[11px]">
                    <tr>
                      <th className="py-3 px-3">Hạng / Giải</th>
                      <th className="py-3 px-3">Lớp / Điểm trường</th>
                      <th className="py-3 px-3">Sĩ số chốt (Mẫu số)</th>
                      <th className="py-3 px-3">HS Hợp lệ / Tỷ lệ</th>
                      <th className="py-3 px-3">Tổng điểm HS</th>
                      <th className="py-3 px-3">LT Bình quân</th>
                      <th className="py-3 px-3">Điểm thưởng</th>
                      <th className="py-3 px-3">Điểm tổng hợp</th>
                      <th className="py-3 px-3">Hạng TB cá nhân</th>
                      <th className="py-3 px-3">TG hoàn thành TB</th>
                      <th className="py-3 px-3">Trạng thái / Phân định</th>
                      <th className="py-3 px-3 text-right">Chứng nhận</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {grp.classes.map((cls) => {
                      const displayRank =
                        collectiveScopeView === 'by_grade'
                          ? cls.gradeRank
                          : collectiveScopeView === 'by_campus'
                          ? cls.campusRank
                          : cls.schoolRank ?? cls.rank;
                      const showOfficialAward =
                        cls.awardTitle && activeCollectiveScope === collectiveScopeView;

                      return (
                        <tr
                          key={cls.classId}
                          className={
                            cls.isEligible
                              ? 'hover:bg-slate-50/80'
                              : 'bg-slate-50/60 text-slate-400'
                          }
                        >
                          <td className="py-3 px-3 whitespace-nowrap">
                            {cls.isEligible && displayRank ? (
                              <div className="space-y-0.5">
                                <span className="font-black text-slate-900">
                                  {displayRank === 1
                                    ? '🥇 Hạng 1'
                                    : displayRank === 2
                                    ? '🥈 Hạng 2'
                                    : displayRank === 3
                                    ? '🥉 Hạng 3'
                                    : `#${displayRank}`}
                                </span>
                                {showOfficialAward && (
                                  <span className="block text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded w-fit">
                                    {cls.awardTitle}
                                  </span>
                                )}
                                <span className="block text-[10px] text-slate-400 font-medium">
                                  {collectiveScopeView === 'school'
                                    ? `Khối ${cls.grade}: #${cls.gradeRank || '-'} • ${
                                        cls.campus === 'Phân hiệu' ? 'PH' : 'ĐC'
                                      }: #${cls.campusRank || '-'}`
                                    : `Toàn trường: #${cls.schoolRank || '-'}`}
                                </span>
                              </div>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                Không xếp hạng
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900">
                                Lớp {cls.className}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                  (cls.campus || 'Điểm chính') === 'Phân hiệu'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-sky-50 text-sky-700 border-sky-200'
                                }`}
                              >
                                {cls.campus || 'Điểm chính'}
                              </span>
                            </div>
                            <span className="block text-[10px] text-slate-400">
                              Khối {cls.grade} • {cls.homeroomTeacherName || 'Chưa phân công GVCN'}
                            </span>
                          </td>

                          <td className="py-3 px-3">
                            {editingDenominatorClassId === cls.classId ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  value={denominatorInput}
                                  onChange={(e) =>
                                    setDenominatorInput(Number(e.target.value) || 0)
                                  }
                                  className="w-14 px-1.5 py-1 border border-indigo-400 rounded text-xs font-bold text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveDenominator(cls.classId)}
                                  className="px-1.5 py-1 bg-indigo-600 text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingDenominatorClassId(null)}
                                  className="px-1.5 py-1 bg-slate-200 text-slate-700 rounded text-[10px] font-bold cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!canManageRankings}
                                onClick={() => {
                                  setEditingDenominatorClassId(cls.classId);
                                  setDenominatorInput(cls.fixedStudentCount);
                                }}
                                className={`font-mono font-bold ${
                                  canManageRankings
                                    ? 'text-indigo-700 hover:underline cursor-pointer'
                                    : 'text-slate-700 cursor-default'
                                }`}
                                title={
                                  canManageRankings
                                    ? 'Bấm để chỉnh sửa sĩ số chốt cố định'
                                    : undefined
                                }
                              >
                                {cls.fixedStudentCount} HS
                              </button>
                            )}
                          </td>

                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-800">
                              {cls.validParticipantCount}/{cls.fixedStudentCount} HS
                            </div>
                            <span
                              className={`text-[11px] font-extrabold ${
                                cls.isEligible ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {cls.participationRate.toFixed(1)}%
                            </span>
                          </td>

                          <td className="py-3 px-3 font-mono font-semibold text-slate-700">
                            {cls.totalClassScore} đ
                          </td>

                          <td className="py-3 px-3 font-bold text-slate-900">
                            {cls.theoreticalAverageScore.toFixed(2)}
                          </td>

                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                cls.participationBonus > 0
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              +{cls.participationBonus} đ
                            </span>
                          </td>

                          <td className="py-3 px-3">
                            <span className="text-sm font-black text-indigo-700">
                              {cls.compositeScore.toFixed(2)}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              /{activeRulesForCalc.theoreticalMaxScale + 10}
                            </span>
                          </td>

                          <td className="py-3 px-3 font-mono font-bold text-slate-700">
                            {cls.validParticipantCount > 0
                              ? cls.averageIndividualRank.toFixed(2)
                              : '---'}
                          </td>

                          <td className="py-3 px-3 font-mono text-slate-600">
                            {cls.validParticipantCount > 0
                              ? formatDurationSeconds(cls.averageCompletionSeconds)
                              : '---'}
                          </td>

                          <td className="py-3 px-3 max-w-52">
                            {!cls.isEligible ? (
                              <span className="text-[11px] font-semibold text-rose-600">
                                Không đủ điều kiện tranh giải ({cls.ineligibleReason})
                              </span>
                            ) : cls.tieBreakNote ? (
                              <span className="text-[11px] font-semibold text-indigo-600">
                                {cls.tieBreakNote}
                              </span>
                            ) : showOfficialAward && cls.awardValue ? (
                              <span className="text-[11px] font-semibold text-amber-700">
                                {cls.awardValue}
                              </span>
                            ) : (
                              <span className="text-[11px] text-emerald-600 font-medium">
                                Đủ điều kiện xếp hạng
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {cls.isEligible && (
                              <button
                                type="button"
                                onClick={() => openCollectiveCertificates(cls.classId)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold cursor-pointer"
                                title="In Giấy chứng nhận tập thể lớp"
                              >
                                <Award className="w-3 h-3" />
                                <span>In GCN</span>
                              </button>
                            )}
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
      )}

      {/* VIEW 2: INDIVIDUAL RANKING TABLE */}
      {boardView === 'individual' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Bảng Xếp Hạng Cá Nhân Toàn Cuộc Thi ({filteredIndividuals.length} thí sinh)
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isClassRankingEnabled
                  ? 'Xếp theo tổng điểm bài thi giảm dần; đồng điểm ưu tiên thời gian làm bài ngắn hơn. Thứ hạng này dùng tính "Thứ hạng bình quân" cho tập thể lớp.'
                  : 'Xếp theo tổng điểm bài thi giảm dần; đồng điểm ưu tiên thời gian làm bài ngắn hơn.'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={individualSearch}
                  onChange={(e) => setIndividualSearch(e.target.value)}
                  placeholder="Tìm mã HS, họ tên..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={individualClassFilter}
                onChange={(e) => setIndividualClassFilter(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-700 cursor-pointer"
              >
                <option value="all">Tất cả lớp</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    Lớp {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 uppercase font-semibold text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Hạng toàn cuộc thi</th>
                  <th className="py-3 px-4">Mã HS</th>
                  <th className="py-3 px-4">Họ và tên</th>
                  <th className="py-3 px-4">Lớp</th>
                  <th className="py-3 px-4">Số bài hợp lệ</th>
                  <th className="py-3 px-4">Tổng điểm</th>
                  <th className="py-3 px-4">Quy đổi (/100)</th>
                  <th className="py-3 px-4">Thời gian làm bài</th>
                  <th className="py-3 px-4 text-right">Chứng nhận &amp; Phiếu điểm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIndividuals.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Chưa có bài thi hợp lệ trong phạm vi cuộc thi đã chọn.
                    </td>
                  </tr>
                ) : (
                  filteredIndividuals.map((ind) => (
                    <tr key={ind.studentId} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-black text-slate-900">
                        {ind.rank === 1
                          ? '🥇 #1'
                          : ind.rank === 2
                          ? '🥈 #2'
                          : ind.rank === 3
                          ? '🥉 #3'
                          : `#${ind.rank}`}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                        {ind.studentCode}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {ind.studentName}
                      </td>
                      <td className="py-3 px-4 font-semibold">Lớp {ind.className}</td>
                      <td className="py-3 px-4">{ind.validExamCount} bài</td>
                      <td className="py-3 px-4 font-black text-indigo-600">
                        {ind.totalRawScore}{' '}
                        <span className="text-[10px] font-normal text-slate-400">
                          / {ind.totalPossibleScore}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-700">
                        {ind.convertedScore100.toFixed(2)} đ
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {formatDurationSeconds(ind.totalDurationSeconds)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openIndividualPrint('score_slip', ind.studentId)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                            title="In Phiếu điểm"
                          >
                            <FileText className="w-3 h-3 text-indigo-600" />
                            <span>Phiếu điểm</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openIndividualPrint('certificate', ind.studentId)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold cursor-pointer"
                            title="In Giấy chứng nhận"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Chứng nhận</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: PUBLICATION HISTORY */}
      {boardView === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100">
            <h4 className="text-sm font-bold text-slate-900">
              Lịch Sử Công Bố Bảng Xếp Hạng Chính Thức ({publishedRankings.length} bản ghi)
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Lưu trữ đầy đủ ảnh chụp kết quả, điều lệ áp dụng và thời điểm công bố chính thức của Ban tổ chức.
            </p>
          </div>

          {publishedRankings.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-xs">
              Chưa có lần công bố chính thức nào. Quản trị viên có thể nhấn nút &quot;Công bố Bảng xếp hạng Chính thức&quot; phía trên để lưu và mở xem công khai.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {publishedRankings.map((snap) => (
                <div
                  key={snap.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {snap.title}
                      </span>
                      {snap.isActive ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Đang công bố công khai
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                          Bản lưu trữ
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      Thời điểm công bố: <strong>{snap.publishedAt}</strong> • Người thực hiện:{' '}
                      <strong>{snap.publishedBy}</strong>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Cuộc thi áp dụng: {snap.examTitles.join(', ')} •{' '}
                      {snap.rulesSnapshot.enableClassRanking === false
                        ? 'Chỉ xếp hạng cá nhân (Tắt tập thể lớp)'
                        : `${
                            snap.rulesSnapshot.collectiveRankingScope === 'by_grade'
                              ? 'Theo Khối'
                              : snap.rulesSnapshot.collectiveRankingScope === 'by_campus'
                              ? 'Theo Điểm trường'
                              : 'Toàn trường'
                          } — ${snap.classRankings.filter((c) => c.isEligible).length} lớp đủ điều kiện`}{' '}
                      • {snap.individualRankings.length} thí sinh
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewingSnapshot(snap)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold border border-indigo-200 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem bản lưu</span>
                    </button>

                    {canManageRankings && snap.isActive && (
                      confirmUnpublishId === snap.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              unpublishRankingSnapshot(snap.id);
                              setConfirmUnpublishId(null);
                              setFeedbackBanner({
                                type: 'success',
                                text: `Đã thu hồi công bố "${snap.title}". Học sinh sẽ không còn thấy bảng xếp hạng này.`,
                              });
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Xác nhận thu hồi
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmUnpublishId(null)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmUnpublishId(snap.id)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Thu hồi công bố</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SNAPSHOT INSPECTOR MODAL */}
      {viewingSnapshot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-bold text-indigo-600 uppercase">
                  Bản lưu Bảng Xếp Hạng Chính Thức
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {viewingSnapshot.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Công bố lúc: {viewingSnapshot.publishedAt} • Bởi: {viewingSnapshot.publishedBy}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingSnapshot(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {viewingSnapshot.rulesSnapshot.enableClassRanking !== false &&
            viewingSnapshot.classRankings.length > 0 ? (
              <div>
                <h4 className="text-xs font-bold uppercase text-slate-600 mb-2 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-500" />
                  Kết quả Xếp hạng Tập thể Lớp đã chốt
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Phạm vi / Hạng</th>
                        <th className="py-2.5 px-3">Lớp / Điểm trường</th>
                        <th className="py-2.5 px-3">Tham gia</th>
                        <th className="py-2.5 px-3">LT Bình quân</th>
                        <th className="py-2.5 px-3">Thưởng</th>
                        <th className="py-2.5 px-3">Tổng hợp</th>
                        <th className="py-2.5 px-3">Hạng TB HS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewingSnapshot.classRankings.map((c) => (
                        <tr key={c.classId}>
                          <td className="py-2 px-3 font-bold">
                            {c.rankingScopeLabel ? `${c.rankingScopeLabel}: ` : ''}
                            {c.rank ? `Hạng ${c.rank}` : 'Không đủ ĐK'}{' '}
                            {c.awardTitle ? `(${c.awardTitle})` : ''}
                          </td>
                          <td className="py-2 px-3 font-bold">
                            Lớp {c.className}{' '}
                            <span className="text-[10px] font-medium text-slate-500">
                              ({c.campus || 'Điểm chính'})
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            {c.validParticipantCount}/{c.fixedStudentCount} ({c.participationRate}%)
                          </td>
                          <td className="py-2 px-3">{c.theoreticalAverageScore}</td>
                          <td className="py-2 px-3">+{c.participationBonus}đ</td>
                          <td className="py-2 px-3 font-black text-indigo-700">
                            {c.compositeScore}
                          </td>
                          <td className="py-2 px-3 font-mono">
                            {c.validParticipantCount > 0 ? c.averageIndividualRank : '---'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 font-semibold">
                Bản công bố này áp dụng chế độ Chỉ xếp hạng Cá nhân (không xếp hạng tập thể lớp).
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold uppercase text-slate-600 mb-2 flex items-center gap-1.5">
                <Medal className="w-4 h-4 text-indigo-600" />
                Kết quả Xếp hạng Cá Nhân đã chốt ({viewingSnapshot.individualRankings.length} thí sinh)
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">Hạng</th>
                      <th className="py-2.5 px-3">Mã HS</th>
                      <th className="py-2.5 px-3">Họ và tên</th>
                      <th className="py-2.5 px-3">Lớp</th>
                      <th className="py-2.5 px-3">Tổng điểm</th>
                      <th className="py-2.5 px-3 text-right">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewingSnapshot.individualRankings.map((ind) => (
                      <tr key={ind.studentId}>
                        <td className="py-2 px-3 font-black text-indigo-700">#{ind.rank}</td>
                        <td className="py-2 px-3 font-mono">{ind.studentCode}</td>
                        <td className="py-2 px-3 font-bold">{ind.studentName}</td>
                        <td className="py-2 px-3">Lớp {ind.className}</td>
                        <td className="py-2 px-3 font-bold text-amber-700">
                          {ind.totalRawScore} / {ind.totalPossibleScore}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatDurationSeconds(ind.totalDurationSeconds)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setViewingSnapshot(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
              >
                Đóng bản lưu
              </button>
            </div>
          </div>
        </div>
      )}

      <OfficialPrintModal
        isOpen={printState.isOpen}
        onClose={() => setPrintState((prev) => ({ ...prev, isOpen: false }))}
        initialMode={printState.mode}
        items={printState.items}
        initialIndex={printState.initialIndex}
        contextTitle={
          selectedExamTitles.length === 1
            ? selectedExamTitles[0]
            : `Tổng hợp ${selectedExamTitles.length} cuộc thi`
        }
      />
    </div>
  );
};
