import {
  Exam,
  ExamAttempt,
  SchoolClass,
  Student,
  RankingRuleConfig,
  IndividualRankEntry,
  ClassRankResult,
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

  // Only valid submitted attempts for selected exams count toward rankings
  const validAttempts = attempts.filter(
    (a) => examIds.includes(a.examId) && a.status === 'submitted'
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

  eligibleClasses.sort((a, b) => {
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

  // Detect ties on compositeScore to annotate tieBreakNote cleanly
  for (let i = 0; i < eligibleClasses.length; i++) {
    const curr = eligibleClasses[i];
    const prev = i > 0 ? eligibleClasses[i - 1] : null;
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

  // 5. Assign Ranks & Awards (Nhất, Nhì, Ba) according to prize configuration
  const sortedPrizes = [...rules.prizes].sort((a, b) => a.rank - b.rank);
  let awardCursor = 0;
  const awardSlots: { title: string; value: string }[] = [];
  sortedPrizes.forEach((p) => {
    for (let k = 0; k < Math.max(0, p.count); k++) {
      awardSlots.push({ title: p.title, value: p.rewardValue });
    }
  });

  eligibleClasses.forEach((cls, idx) => {
    cls.rank = idx + 1;
    if (awardCursor < awardSlots.length) {
      cls.awardTitle = awardSlots[awardCursor].title;
      cls.awardValue = awardSlots[awardCursor].value;
      awardCursor++;
    }
  });

  return {
    individualRankings,
    classRankings: [...eligibleClasses, ...ineligibleClasses],
    eligibleCount: eligibleClasses.length,
    ineligibleCount: ineligibleClasses.length,
    validAttemptCount: validAttempts.length,
  };
}
