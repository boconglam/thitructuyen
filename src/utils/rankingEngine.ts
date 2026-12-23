import {
  Exam,
  ExamAttempt,
  SchoolClass,
  Student,
  RankingRuleConfig,
  IndividualRankEntry,
  ClassRankResult,
  CollectiveRankingScope,
  SchoolCampus,
} from '../types';

export function parseAttemptDurationSeconds(startTime?: string, submitTime?: string, fallbackMinutes = 45): number {
  if (!startTime || !submitTime) {
    return fallbackMinutes * 60;
  }
  const normalize = (val: string) => {
    const trimmed = val.trim();
    // Convert "YYYY-MM-DD HH:mm" or "YYYY-MM-DD HH:mm:ss" to ISO-parseable string
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
      return trimmed.replace(' ', 'T');
    }
    return trimmed;
  };
  const s = Date.parse(normalize(startTime));
  const e = Date.parse(normalize(submitTime));
  if (!Number.isNaN(s) && !Number.isNaN(e) && e > s) {
    return Math.round((e - s) / 1000);
  }
  return fallbackMinutes * 60;
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface ComputeRankingsInput {
  examIds: string[];
  exams: Exam[];
  attempts: ExamAttempt[];
  classes: SchoolClass[];
  students: Student[];
  rules: RankingRuleConfig;
}

export interface ComputeRankingsOutput {
  individualRankings: IndividualRankEntry[];
  classRankings: ClassRankResult[];
  eligibleCount: number;
  ineligibleCount: number;
  validAttemptCount: number;
}

export function calculateContestRankings({
  examIds,
  exams,
  attempts,
  classes,
  students,
  rules,
}: ComputeRankingsInput): ComputeRankingsOutput {
  const selectedExams = exams.filter((e) => examIds.includes(e.id));
  const selectedExamMap = new Map(selectedExams.map((e) => [e.id, e]));

  // Only valid submitted/timeout attempts for selected exams count toward rankings
  const validAttempts = attempts.filter(
    (a) => examIds.includes(a.examId) && (a.status === 'submitted' || a.status === 'timeout')
  );

  // 1. Aggregate per-student across selected contest(s)
  const studentAggMap = new Map<
    string,
    {
      studentId: string;
      studentCode: string;
      studentName: string;
      classId?: string;
      className: string;
      validExamCount: number;
      totalRawScore: number;
      totalPossibleScore: number;
      sumConverted100: number;
      totalDurationSeconds: number;
      examIdsSeen: Set<string>;
    }
  >();

  validAttempts.forEach((att) => {
    const stuRecord = students.find(
      (s) => s.id === att.studentId || s.studentCode === att.studentCode
    );
    const key = stuRecord?.id || att.studentId || att.studentCode;
    const examObj = selectedExamMap.get(att.examId);
    const maxPts = att.totalScore || examObj?.totalPoints || 10;
    const converted = maxPts > 0 ? (att.score / maxPts) * rules.theoreticalMaxScale : 0;
    const durationSec = parseAttemptDurationSeconds(
      att.startTime,
      att.submitTime,
      examObj?.durationMinutes || 45
    );

    const existing = studentAggMap.get(key);
    if (!existing) {
      studentAggMap.set(key, {
        studentId: key,
        studentCode: stuRecord?.studentCode || att.studentCode,
        studentName: stuRecord?.fullName || att.studentName,
        classId: stuRecord?.classId,
        className: stuRecord?.className || att.className,
        validExamCount: 1,
        totalRawScore: att.score,
        totalPossibleScore: maxPts,
        sumConverted100: converted,
        totalDurationSeconds: durationSec,
        examIdsSeen: new Set([att.examId]),
      });
    } else {
      // If multiple attempts exist for same exam by same student, keep aggregating cleanly
      existing.validExamCount += 1;
      existing.totalRawScore += att.score;
      existing.totalPossibleScore += maxPts;
      existing.sumConverted100 += converted;
      existing.totalDurationSeconds += durationSec;
      existing.examIdsSeen.add(att.examId);
    }
  });

  // Sort individuals: higher total score -> shorter completion time
  const rawIndividuals: Omit<IndividualRankEntry, 'rank'>[] = Array.from(studentAggMap.values()).map(
    (entry) => ({
      studentId: entry.studentId,
      studentCode: entry.studentCode,
      studentName: entry.studentName,
      classId: entry.classId,
      className: entry.className,
      validExamCount: entry.validExamCount,
      totalRawScore: Number(entry.totalRawScore.toFixed(2)),
      totalPossibleScore: Number(entry.totalPossibleScore.toFixed(2)),
      convertedScore100:
        entry.validExamCount > 0
          ? Number((entry.sumConverted100 / entry.validExamCount).toFixed(2))
          : 0,
      totalDurationSeconds: entry.totalDurationSeconds,
      avgDurationSeconds:
        entry.validExamCount > 0
          ? Math.round(entry.totalDurationSeconds / entry.validExamCount)
          : 0,
    })
  );

  rawIndividuals.sort((a, b) => {
    const scoreDiff = b.totalRawScore - a.totalRawScore;
    if (Math.abs(scoreDiff) > 0.0001) return scoreDiff;
    const convDiff = b.convertedScore100 - a.convertedScore100;
    if (Math.abs(convDiff) > 0.0001) return convDiff;
    // Shorter time ranks higher
    return a.totalDurationSeconds - b.totalDurationSeconds;
  });

  const individualRankings: IndividualRankEntry[] = rawIndividuals.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));

  if (rules.enableClassRanking === false) {
    return {
      individualRankings,
      classRankings: [],
      eligibleCount: 0,
      ineligibleCount: 0,
      validAttemptCount: validAttempts.length,
    };
  }

  const individualRankByStudentId = new Map(
    individualRankings.map((r) => [r.studentId, r])
  );

  // 2. Determine participating classes for the selected exam(s)
  const hasExplicitAssignedClasses = selectedExams.some(
    (e) => e.assignedClassIds && e.assignedClassIds.length > 0
  );
  const assignedClassIdSet = new Set<string>();
  selectedExams.forEach((e) => {
    (e.assignedClassIds || []).forEach((cid) => assignedClassIdSet.add(cid));
  });

  const participatingClasses = hasExplicitAssignedClasses
    ? classes.filter((c) => assignedClassIdSet.has(c.id))
    : classes;

  // Helper to compute bonus points from bracket rules
  const computeBonusPoints = (rate: number, isEligible: boolean): number => {
    if (!isEligible) return 0;
    // Sort brackets by minRate ascending
    const sortedBrackets = [...rules.bonusBrackets].sort((a, b) => a.minRate - b.minRate);
    for (const br of sortedBrackets) {
      const lowerOk =
        br.minRate === rules.minParticipationRate && rules.minParticipationStrictGreater
          ? rate > br.minRate
          : rate >= br.minRate;
      const upperOk = br.includeMax ? rate <= br.maxRate : rate < br.maxRate;
      if (lowerOk && upperOk) {
        return br.points;
      }
    }
    // Fallback if rate === 100 and last bracket didn't set includeMax
    if (rate >= 100 && sortedBrackets.length > 0) {
      return sortedBrackets[sortedBrackets.length - 1].points;
    }
    return 0;
  };

  // 3. Build class metrics
  const rawClassResults: ClassRankResult[] = participatingClasses.map((cls) => {
    // Fixed denominator: lockedStudentCount > studentCount > roster count
    const rosterCount = students.filter((s) => s.classId === cls.id).length;
    const fixedStudentCount =
      cls.lockedStudentCount && cls.lockedStudentCount > 0
        ? cls.lockedStudentCount
        : cls.studentCount > 0
        ? cls.studentCount
        : rosterCount;

    const validClassStudents = individualRankings.filter(
      (ind) => ind.classId === cls.id || ind.className.toLowerCase() === cls.name.toLowerCase()
    );

    const validParticipantCount = validClassStudents.length;
    const participationRate =
      fixedStudentCount > 0
        ? Math.min(100, Number(((validParticipantCount / fixedStudentCount) * 100).toFixed(2)))
        : 0;

    const isEligible =
      validParticipantCount > 0 &&
      (rules.minParticipationStrictGreater
        ? participationRate > rules.minParticipationRate
        : participationRate >= rules.minParticipationRate);

    const ineligibleReason = isEligible
      ? undefined
      : validParticipantCount === 0
      ? 'Chưa có bài thi hợp lệ'
      : `Tỷ lệ tham gia ${participationRate.toFixed(1)}% (${
          rules.minParticipationStrictGreater ? '≤' : '<'
        } ${rules.minParticipationRate}%)`;

    const totalClassScore = Number(
      validClassStudents.reduce((sum, s) => sum + s.totalRawScore, 0).toFixed(2)
    );

    const theoreticalAverageScore =
      validParticipantCount > 0
        ? Number(
            (
              validClassStudents.reduce((sum, s) => sum + s.convertedScore100, 0) /
              validParticipantCount
            ).toFixed(2)
          )
        : 0;

    const participationBonus = computeBonusPoints(participationRate, isEligible);
    const maxPossibleComposite = rules.theoreticalMaxScale + 10;
    const compositeScore = Math.min(
      maxPossibleComposite,
      Number((theoreticalAverageScore + participationBonus).toFixed(2))
    );

    const sumIndividualRanks = validClassStudents.reduce((sum, s) => {
      const rankObj = individualRankByStudentId.get(s.studentId);
      return sum + (rankObj ? rankObj.rank : s.rank);
    }, 0);
    const averageIndividualRank =
      validParticipantCount > 0
        ? Number((sumIndividualRanks / validParticipantCount).toFixed(2))
        : 9999;

    const averageCompletionSeconds =
      validParticipantCount > 0
        ? Math.round(
            validClassStudents.reduce((sum, s) => sum + s.avgDurationSeconds, 0) /
              validParticipantCount
          )
        : 0;

    return {
      classId: cls.id,
      className: cls.name,
      grade: cls.grade,
      campus: cls.campus || 'Điểm chính',
      homeroomTeacherName: cls.homeroomTeacherName,
      fixedStudentCount,
      validParticipantCount,
      participationRate,
      isEligible,
      ineligibleReason,
      totalClassScore,
      theoreticalAverageScore,
      participationBonus,
      compositeScore,
      averageIndividualRank,
      averageCompletionSeconds,
      rank: null,
      schoolRank: null,
      gradeRank: null,
      campusRank: null,
      awardTitle: null,
      awardValue: null,
    };
  });

  // 4. Sort eligible classes using compositeScore + sequential tie-breakers
  const eligibleClasses = rawClassResults.filter((c) => c.isEligible);
  const ineligibleClasses = rawClassResults.filter((c) => !c.isEligible);

  const compareTieBreaker = (
    a: ClassRankResult,
    b: ClassRankResult,
    criterion: RankingRuleConfig['tieBreakerOrder'][number]
  ): number => {
    switch (criterion) {
      case 'theoretical_avg':
        return b.theoreticalAverageScore - a.theoreticalAverageScore;
      case 'participation_rate':
        return b.participationRate - a.participationRate;
      case 'avg_individual_rank':
        return a.averageIndividualRank - b.averageIndividualRank;
      case 'avg_completion_time':
        return a.averageCompletionSeconds - b.averageCompletionSeconds;
      default:
        return 0;
    }
  };

  const tieLabel = (criterion: RankingRuleConfig['tieBreakerOrder'][number]) => {
    switch (criterion) {
      case 'theoretical_avg':
        return 'Ưu tiên 1: Điểm LT bình quân cao hơn';
      case 'participation_rate':
        return 'Ưu tiên 2: Tỷ lệ tham gia cao hơn';
      case 'avg_individual_rank':
        return 'Ưu tiên 3: Thứ hạng bình quân HS thấp hơn';
      case 'avg_completion_time':
        return 'Ưu tiên 4: TG hoàn thành bình quân ngắn hơn';
    }
  };

  const sortGroup = (list: ClassRankResult[]) => {
    return [...list].sort((a, b) => {
      const compDiff = b.compositeScore - a.compositeScore;
      if (Math.abs(compDiff) > 0.005) return compDiff;

      for (const crit of rules.tieBreakerOrder) {
        const diff = compareTieBreaker(a, b, crit);
        if (Math.abs(diff) > 0.005) {
          return diff;
        }
      }
      return a.className.localeCompare(b.className);
    });
  };

  const annotateTies = (sortedList: ClassRankResult[]) => {
    for (let i = 0; i < sortedList.length; i++) {
      const curr = sortedList[i];
      const prev = i > 0 ? sortedList[i - 1] : null;
      if (prev && Math.abs(prev.compositeScore - curr.compositeScore) <= 0.005) {
        for (const crit of rules.tieBreakerOrder) {
          const diff = compareTieBreaker(prev, curr, crit);
          if (Math.abs(diff) > 0.005) {
            prev.tieBreakNote = prev.tieBreakNote || `Phân định bằng ${tieLabel(crit)}`;
            curr.tieBreakNote = `Phân định bằng ${tieLabel(crit)}`;
            break;
          }
        }
      }
    }
  };

  // School-wide ranking
  const sortedSchoolEligible = sortGroup(eligibleClasses);
  sortedSchoolEligible.forEach((cls, idx) => {
    cls.schoolRank = idx + 1;
  });

  // Grade-level ranking
  const distinctGrades = Array.from(new Set(eligibleClasses.map((c) => c.grade))).sort(
    (a, b) => b - a
  );
  distinctGrades.forEach((g) => {
    const gradeGroup = sortGroup(eligibleClasses.filter((c) => c.grade === g));
    gradeGroup.forEach((cls, idx) => {
      cls.gradeRank = idx + 1;
    });
  });

  // Campus-level ranking (Điểm chính / Phân hiệu)
  const campusOrder: SchoolCampus[] = ['Điểm chính', 'Phân hiệu'];
  campusOrder.forEach((camp) => {
    const campusGroup = sortGroup(
      eligibleClasses.filter((c) => (c.campus || 'Điểm chính') === camp)
    );
    campusGroup.forEach((cls, idx) => {
      cls.campusRank = idx + 1;
    });
  });

  // 5. Assign official Ranks & Awards according to collectiveRankingScope
  const sortedPrizes = [...rules.prizes].sort((a, b) => a.rank - b.rank);
  const awardSlots: { title: string; value: string }[] = [];
  sortedPrizes.forEach((p) => {
    for (let k = 0; k < Math.max(0, p.count); k++) {
      awardSlots.push({ title: p.title, value: p.rewardValue });
    }
  });

  const distributeAwardsToGroup = (
    group: ClassRankResult[],
    scopeLabel: string,
    rankSelector: (c: ClassRankResult) => number | null | undefined
  ) => {
    annotateTies(group);
    group.forEach((cls, idx) => {
      cls.rank = rankSelector(cls) ?? idx + 1;
      cls.rankingScopeLabel = scopeLabel;
      if (idx < awardSlots.length) {
        cls.awardTitle = awardSlots[idx].title;
        cls.awardValue = awardSlots[idx].value;
      }
    });
  };

  const scope: CollectiveRankingScope = rules.collectiveRankingScope || 'school';
  let orderedEligible: ClassRankResult[] = [];

  if (scope === 'by_grade') {
    distinctGrades.forEach((g) => {
      const gradeGroup = sortGroup(eligibleClasses.filter((c) => c.grade === g));
      distributeAwardsToGroup(gradeGroup, `Khối ${g}`, (c) => c.gradeRank);
      orderedEligible.push(...gradeGroup);
    });
  } else if (scope === 'by_campus') {
    campusOrder.forEach((camp) => {
      const campusGroup = sortGroup(
        eligibleClasses.filter((c) => (c.campus || 'Điểm chính') === camp)
      );
      distributeAwardsToGroup(campusGroup, camp, (c) => c.campusRank);
      orderedEligible.push(...campusGroup);
    });
  } else {
    distributeAwardsToGroup(sortedSchoolEligible, 'Toàn trường', (c) => c.schoolRank);
    orderedEligible = sortedSchoolEligible;
  }

  // Ensure ineligible classes also carry clean scope label
  ineligibleClasses.forEach((cls) => {
    cls.rankingScopeLabel =
      scope === 'by_grade'
        ? `Khối ${cls.grade}`
        : scope === 'by_campus'
        ? cls.campus || 'Điểm chính'
        : 'Toàn trường';
  });

  return {
    individualRankings,
    classRankings: [...orderedEligible, ...ineligibleClasses],
    eligibleCount: eligibleClasses.length,
    ineligibleCount: ineligibleClasses.length,
    validAttemptCount: validAttempts.length,
  };
}

export interface CollectiveGroupSummary {
  groupKey: string;
  groupLabel: string;
  totalClasses: number;
  eligibleClasses: number;
  totalFixedStudents: number;
  totalParticipants: number;
  participationRate: number;
  avgCompositeScore: number;
  avgTheoreticalScore: number;
  topClass: ClassRankResult | null;
  classes: ClassRankResult[];
}

function buildGroupSummary(
  groupKey: string,
  groupLabel: string,
  rawList: ClassRankResult[],
  viewScope: CollectiveRankingScope
): CollectiveGroupSummary {
  const rankValue = (c: ClassRankResult): number => {
    if (!c.isEligible) return 99999;
    if (viewScope === 'by_grade') return c.gradeRank ?? c.rank ?? 9999;
    if (viewScope === 'by_campus') return c.campusRank ?? c.rank ?? 9999;
    return c.schoolRank ?? c.rank ?? 9999;
  };

  const sorted = [...rawList].sort((a, b) => {
    if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1;
    const rDiff = rankValue(a) - rankValue(b);
    if (rDiff !== 0) return rDiff;
    return b.compositeScore - a.compositeScore;
  });

  // Backfill sequential display rank for eligible items if snapshot predates multi-scope fields
  let fallbackCounter = 1;
  const normalizedClasses = sorted.map((cls) => {
    if (!cls.isEligible) return cls;
    const existingRank =
      viewScope === 'by_grade'
        ? cls.gradeRank
        : viewScope === 'by_campus'
        ? cls.campusRank
        : cls.schoolRank ?? cls.rank;
    const effectiveRank = existingRank ?? fallbackCounter;
    fallbackCounter++;
    return {
      ...cls,
      ...(viewScope === 'by_grade' ? { gradeRank: effectiveRank } : {}),
      ...(viewScope === 'by_campus' ? { campusRank: effectiveRank } : {}),
      ...(viewScope === 'school' ? { schoolRank: effectiveRank } : {}),
    };
  });

  const eligible = normalizedClasses.filter((c) => c.isEligible);
  const withParticipants = normalizedClasses.filter((c) => c.validParticipantCount > 0);
  const totalFixedStudents = normalizedClasses.reduce((s, c) => s + c.fixedStudentCount, 0);
  const totalParticipants = normalizedClasses.reduce((s, c) => s + c.validParticipantCount, 0);
  const participationRate =
    totalFixedStudents > 0
      ? Number(((totalParticipants / totalFixedStudents) * 100).toFixed(1))
      : 0;
  const avgCompositeScore =
    withParticipants.length > 0
      ? Number(
          (
            withParticipants.reduce((s, c) => s + c.compositeScore, 0) /
            withParticipants.length
          ).toFixed(2)
        )
      : 0;
  const avgTheoreticalScore =
    withParticipants.length > 0
      ? Number(
          (
            withParticipants.reduce((s, c) => s + c.theoreticalAverageScore, 0) /
            withParticipants.length
          ).toFixed(2)
        )
      : 0;

  return {
    groupKey,
    groupLabel,
    totalClasses: normalizedClasses.length,
    eligibleClasses: eligible.length,
    totalFixedStudents,
    totalParticipants,
    participationRate,
    avgCompositeScore,
    avgTheoreticalScore,
    topClass: eligible[0] || null,
    classes: normalizedClasses,
  };
}

export function groupClassRankingsByScope(
  classRankings: ClassRankResult[],
  viewScope: CollectiveRankingScope
): CollectiveGroupSummary[] {
  if (viewScope === 'by_grade') {
    const grades = Array.from(new Set(classRankings.map((c) => c.grade))).sort((a, b) => b - a);
    return grades.map((g) =>
      buildGroupSummary(
        `grade-${g}`,
        `Khối ${g}`,
        classRankings.filter((c) => c.grade === g),
        'by_grade'
      )
    );
  }

  if (viewScope === 'by_campus') {
    const campuses: SchoolCampus[] = ['Điểm chính', 'Phân hiệu'];
    return campuses
      .map((camp) => ({
        camp,
        items: classRankings.filter((c) => (c.campus || 'Điểm chính') === camp),
      }))
      .filter((entry) => entry.items.length > 0)
      .map((entry) =>
        buildGroupSummary(
          entry.camp === 'Điểm chính' ? 'campus-main' : 'campus-branch',
          entry.camp,
          entry.items,
          'by_campus'
        )
      );
  }

  return [buildGroupSummary('school', 'Toàn trường', classRankings, 'school')];
}
