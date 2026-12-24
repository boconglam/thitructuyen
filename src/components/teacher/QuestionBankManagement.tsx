import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Question, QuestionDifficulty, QuestionType } from '../../types';
import {
  HelpCircle,
  Plus,
  Search,
  Download,
  Upload,
  Edit2,
  Trash2,
  CheckCircle2,
  Lightbulb,
  FileSpreadsheet,
  RotateCcw,
  AlertCircle,
  X,
  FileDown,
} from 'lucide-react';
import {
  downloadQuestionTemplate,
  exportToExcel,
  formatQuestionCorrectLetters,
  formatQuestionsForExcel,
  parseExcelFile,
  parseQuestionsFromRows,
} from '../../utils/excelHelper';

const DIFFICULTY_OPTIONS: { value: QuestionDifficulty; label: string }[] = [
  { value: 'easy', label: 'Nhận biết' },
  { value: 'medium', label: 'Thông hiểu' },
  { value: 'hard', label: 'Vận dụng' },
  { value: 'expert', label: 'Vận dụng cao' },
];

export const QuestionBankManagement: React.FC = () => {
  const {
    questions,
    subjects: subjectList,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    bulkAddQuestions,
  } = useApp();

  // Search & multi-dimensional filters
  const [searchTerm, setSearchTerm] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');

  // Inline feedback & delete confirm
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Import Excel Modal
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [parsedQuestions, setParsedQuestions] = useState<
    Omit<Question, 'id' | 'createdAt' | 'createdBy'>[]
  >([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [updateExistingOnDuplicate, setUpdateExistingOnDuplicate] = useState<boolean>(true);
  const [isReadingFile, setIsReadingFile] = useState<boolean>(false);

  const defaultSubjectName =
    subjectList.find((s) => s.status === 'active')?.name || subjectList[0]?.name || 'Toán học';

  const [formData, setFormData] = useState({
    code: '',
    subject: defaultSubjectName,
    grade: 12,
    topic: '',
    difficulty: 'medium' as QuestionDifficulty,
    type: 'single' as QuestionType,
    content: '',
    options: ['', '', '', ''],
    correctAnswers: ['0'],
    explanation: '',
    points: 1,
    tags: '',
  });

  // Collect all selectable subjects (active catalog + subjects appearing in questions)
  const subjects = useMemo(
    () =>
      Array.from(
        new Set([
          ...subjectList
            .filter((s) => s.status === 'active' || s.name === formData.subject)
            .map((s) => s.name),
          ...questions.map((q) => q.subject).filter(Boolean),
          ...(formData.subject ? [formData.subject] : []),
        ])
      ),
    [subjectList, questions, formData.subject]
  );

  // Collect all grades (12, 11, 10 plus any grade in existing questions)
  const availableGrades = useMemo(() => {
    const base = new Set<number>([12, 11, 10]);
    questions.forEach((q) => {
      if (q.grade) base.add(Number(q.grade));
    });
    return Array.from(base).sort((a, b) => b - a);
  }, [questions]);

  // Distinct topics scoped by currently selected subject & grade
  const availableTopics = useMemo(() => {
    const topicSet = new Set<string>();
    questions.forEach((q) => {
      const matchSub = subjectFilter === 'all' || q.subject === subjectFilter;
      const matchGrade = gradeFilter === 'all' || q.grade === Number(gradeFilter);
      if (matchSub && matchGrade && q.topic?.trim()) {
        topicSet.add(q.topic.trim());
      }
    });
    return Array.from(topicSet).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [questions, subjectFilter, gradeFilter]);

  // Questions filtered by search + subject + grade + topic (used to compute live difficulty counts)
  const baseScopedQuestions = useMemo(() => {
    const kw = searchTerm.trim().toLowerCase();
    return questions.filter((q) => {
      const matchesSearch =
        !kw ||
        q.content.toLowerCase().includes(kw) ||
        q.code.toLowerCase().includes(kw) ||
        q.topic.toLowerCase().includes(kw) ||
        (q.tags || []).some((t) => t.toLowerCase().includes(kw));
      const matchesSubject = subjectFilter === 'all' || q.subject === subjectFilter;
      const matchesGrade = gradeFilter === 'all' || q.grade === Number(gradeFilter);
      const matchesTopic = topicFilter === 'all' || q.topic.trim() === topicFilter;
      return matchesSearch && matchesSubject && matchesGrade && matchesTopic;
    });
  }, [questions, searchTerm, subjectFilter, gradeFilter, topicFilter]);

  // Live breakdown by difficulty classification
  const difficultyCounts = useMemo(() => {
    const counts: Record<QuestionDifficulty, number> = {
      easy: 0,
      medium: 0,
      hard: 0,
      expert: 0,
    };
    baseScopedQuestions.forEach((q) => {
      if (counts[q.difficulty] !== undefined) {
        counts[q.difficulty] += 1;
      }
    });
    return counts;
  }, [baseScopedQuestions]);

  // Final filtered list
  const filteredQuestions = useMemo(() => {
    if (difficultyFilter === 'all') return baseScopedQuestions;
    return baseScopedQuestions.filter((q) => q.difficulty === difficultyFilter);
  }, [baseScopedQuestions, difficultyFilter]);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    subjectFilter !== 'all' ||
    gradeFilter !== 'all' ||
    difficultyFilter !== 'all' ||
    topicFilter !== 'all';

  const handleResetFilters = () => {
    setSearchTerm('');
    setSubjectFilter('all');
    setGradeFilter('all');
    setDifficultyFilter('all');
    setTopicFilter('all');
  };

  const handleOpenAdd = () => {
    setEditingQuestion(null);
    setFormError(null);
    const nextNum = questions.length + 1;
    setFormData({
      code: `Q-${String(nextNum).padStart(3, '0')}`,
      subject: subjectFilter !== 'all' ? subjectFilter : defaultSubjectName,
      grade: gradeFilter !== 'all' ? Number(gradeFilter) : 12,
      topic: topicFilter !== 'all' ? topicFilter : '',
      difficulty:
        difficultyFilter !== 'all' ? (difficultyFilter as QuestionDifficulty) : 'medium',
      type: 'single',
      content: '',
      options: ['', '', '', ''],
      correctAnswers: ['0'],
      explanation: '',
      points: 1,
      tags: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (q: Question) => {
    setEditingQuestion(q);
    setFormError(null);
    setFormData({
      code: q.code,
      subject: q.subject,
      grade: q.grade,
      topic: q.topic,
      difficulty: q.difficulty,
      type: q.type,
      content: q.content,
      options: q.options && q.options.length === 4 ? q.options : ['', '', '', ''],
      correctAnswers: q.correctAnswers,
      explanation: q.explanation || '',
      points: q.points,
      tags: q.tags?.join(', ') || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formData.content.trim() || !formData.code.trim()) {
      setFormError('Vui lòng điền đầy đủ mã câu hỏi và nội dung câu hỏi.');
      return;
    }

    const tagsArray = formData.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      ...formData,
      code: formData.code.trim(),
      topic: formData.topic.trim() || 'Chung',
      content: formData.content.trim(),
      points: Number(formData.points) > 0 ? Number(formData.points) : 1,
      tags: tagsArray,
    };

    if (editingQuestion) {
      updateQuestion(editingQuestion.id, payload);
      setBanner({ type: 'success', text: `Đã cập nhật câu hỏi ${payload.code}.` });
    } else {
      addQuestion(payload);
      setBanner({ type: 'success', text: `Đã thêm câu hỏi ${payload.code} vào ngân hàng.` });
    }

    setIsModalOpen(false);
  };

  const handleExport = () => {
    if (filteredQuestions.length === 0) {
      setBanner({
        type: 'error',
        text: 'Không có câu hỏi nào khớp với bộ lọc hiện tại để xuất Excel.',
      });
      return;
    }

    const exportData = formatQuestionsForExcel(filteredQuestions);
    exportToExcel(
      exportData,
      `Ngan_Hang_Cau_Hoi_${new Date().toISOString().slice(0, 10)}`,
      'NganHangCauHoi'
    );
    setBanner({
      type: 'success',
      text: `Đã xuất thành công ${filteredQuestions.length} câu hỏi ra tệp Excel (.xlsx).`,
    });
  };

  const handleOpenImportModal = () => {
    setImportFile(null);
    setParsedQuestions([]);
    setImportError(null);
    setIsImportModalOpen(true);
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setImportFile(selectedFile);
    setImportError(null);
    setIsReadingFile(true);

    try {
      const rows = await parseExcelFile(selectedFile);
      const mapped = parseQuestionsFromRows(rows, defaultSubjectName);
      if (mapped.length === 0) {
        setImportError('Tệp không có dòng dữ liệu câu hỏi hợp lệ nào.');
        setParsedQuestions([]);
      } else {
        setParsedQuestions(mapped);
      }
    } catch (err: any) {
      setImportError('Không thể đọc tệp Excel/CSV: ' + (err?.message || 'Lỗi định dạng tệp'));
      setParsedQuestions([]);
    } finally {
      setIsReadingFile(false);
    }
  };

  const existingQuestionByCode = useMemo(() => {
    const map = new Map<string, Question>();
    questions.forEach((q) => {
      map.set(q.code.trim().toLowerCase(), q);
    });
    return map;
  }, [questions]);

  const handleCommitImport = () => {
    if (parsedQuestions.length === 0) {
      setImportError('Chưa có câu hỏi hợp lệ để nhập.');
      return;
    }

    const toInsert: Omit<Question, 'id' | 'createdAt' | 'createdBy'>[] = [];
    let updatedCount = 0;

    parsedQuestions.forEach((item, idx) => {
      const key = item.code.trim().toLowerCase();
      const matched = existingQuestionByCode.get(key);
      if (matched) {
        if (updateExistingOnDuplicate) {
          updateQuestion(matched.id, item);
          updatedCount += 1;
        } else {
          toInsert.push({
            ...item,
            code: `${item.code}-${Date.now().toString().slice(-3)}-${idx + 1}`,
          });
        }
      } else {
        toInsert.push(item);
      }
    });

    if (toInsert.length > 0) {
      bulkAddQuestions(toInsert);
    }

    const parts: string[] = [];
    if (toInsert.length > 0) parts.push(`thêm mới ${toInsert.length} câu`);
    if (updatedCount > 0) parts.push(`cập nhật ${updatedCount} câu trùng mã`);

    setBanner({
      type: 'success',
      text: `Nhập liệu câu hỏi hoàn tất: đã ${parts.join(' và ')}.`,
    });
    setIsImportModalOpen(false);
    setParsedQuestions([]);
    setImportFile(null);
  };

  const getDifficultyBadge = (diff: QuestionDifficulty) => {
    switch (diff) {
      case 'easy':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            Nhận biết
          </span>
        );
      case 'medium':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
            Thông hiểu
          </span>
        );
      case 'hard':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            Vận dụng
          </span>
        );
      case 'expert':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            Vận dụng cao
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header bar */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-indigo-600" />
            Ngân hàng Câu hỏi &amp; Đề cương ({questions.length} câu)
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý kho câu hỏi trắc nghiệm chuẩn hóa, lọc theo môn học, khối lớp, mức độ phân loại và hỗ trợ xuất/nhập Excel
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => downloadQuestionTemplate()}
            className="flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer"
            title="Tải file Excel mẫu nhập câu hỏi"
          >
            <FileDown className="w-4 h-4 text-indigo-600" />
            <span>File mẫu</span>
          </button>

          <button
            type="button"
            onClick={handleOpenImportModal}
            className="flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Nhập câu hỏi (Excel)</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Xuất Excel ({filteredQuestions.length})</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo câu hỏi mới</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Multi-Dimensional Filter Panel (Môn, Khối, Chuyên đề, Mức độ phân loại) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Tìm kiếm câu hỏi
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm nội dung câu hỏi, chuyên đề, từ khóa hoặc mã..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Môn học
            </label>
            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setTopicFilter('all');
              }}
              className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
            >
              <option value="all">Tất cả môn học ({questions.length})</option>
              {subjects.map((s) => {
                const count = questions.filter((q) => q.subject === s).length;
                return (
                  <option key={s} value={s}>
                    {s} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Khối lớp
            </label>
            <select
              value={gradeFilter}
              onChange={(e) => {
                setGradeFilter(e.target.value);
                setTopicFilter('all');
              }}
              className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
            >
              <option value="all">Tất cả khối</option>
              {availableGrades.map((g) => {
                const count = questions.filter(
                  (q) => q.grade === g && (subjectFilter === 'all' || q.subject === subjectFilter)
                ).length;
                return (
                  <option key={g} value={String(g)}>
                    Khối {g} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Chuyên đề
            </label>
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="w-full text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
            >
              <option value="all">Tất cả chuyên đề</option>
              {availableTopics.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Difficulty Classification Filter Bar & Summary */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1.5">
              Mức độ phân loại:
            </span>
            <button
              type="button"
              onClick={() => setDifficultyFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                difficultyFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Tất cả ({baseScopedQuestions.length})
            </button>
            {DIFFICULTY_OPTIONS.map((opt) => {
              const isSelected = difficultyFilter === opt.value;
              const activeColors: Record<QuestionDifficulty, string> = {
                easy: 'bg-emerald-600 text-white',
                medium: 'bg-sky-600 text-white',
                hard: 'bg-amber-600 text-white',
                expert: 'bg-rose-600 text-white',
              };
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDifficultyFilter(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? activeColors[opt.value]
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {opt.label} ({difficultyCounts[opt.value]})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 shrink-0">
            <span>
              Đang hiển thị <strong className="text-slate-900">{filteredQuestions.length}</strong> /{' '}
              {questions.length} câu
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700 font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đặt lại bộ lọc</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Questions List */}
      {filteredQuestions.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <HelpCircle className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            Không tìm thấy câu hỏi nào phù hợp với bộ lọc hiện tại
          </p>
          <p className="text-xs text-slate-500">
            Hãy thay đổi điều kiện môn học, khối, mức độ hoặc nhập thêm câu hỏi mới từ Excel.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Xem tất cả câu hỏi</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredQuestions.map((q, qIndex) => (
            <div
              key={q.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-indigo-200 transition-all space-y-3"
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                    {q.code}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {q.subject} - Khối {q.grade}
                  </span>
                  <span className="text-xs text-slate-500">• {q.topic}</span>
                  {getDifficultyBadge(q.difficulty)}
                  <span className="text-[11px] font-semibold text-slate-500">({q.points} điểm)</span>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(q)}
                    className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                    title="Chỉnh sửa câu hỏi"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  {confirmDeleteId === q.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          deleteQuestion(q.id);
                          setConfirmDeleteId(null);
                          setBanner({ type: 'success', text: `Đã xóa câu hỏi ${q.code}.` });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Xác nhận xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(q.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Xóa câu hỏi"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Question Content */}
              <div className="text-sm font-semibold text-slate-800 leading-relaxed font-sans">
                <span className="text-indigo-600 mr-2">Câu {qIndex + 1}:</span>
                {q.content}
              </div>

              {/* Options */}
              {q.options && q.options.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {q.options.map((opt, oIdx) => {
                    const letter = String.fromCharCode(65 + oIdx);
                    const isCorrect =
                      q.correctAnswers.includes(String(oIdx)) ||
                      q.correctAnswers.includes(letter);
                    return (
                      <div
                        key={oIdx}
                        className={`p-2.5 rounded-lg text-xs font-medium border flex items-center gap-2.5 ${
                          isCorrect
                            ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900 font-semibold'
                            : 'bg-slate-50/70 border-slate-200 text-slate-700'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                            isCorrect ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="flex-1">{opt}</span>
                        {isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Explanation */}
              {q.explanation && (
                <div className="p-3 rounded-lg bg-amber-50/60 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">Hướng dẫn giải: </strong>
                    <span>{q.explanation}</span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Add/Edit Question */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-indigo-600" />
                {editingQuestion
                  ? `Chỉnh sửa câu hỏi ${editingQuestion.code}`
                  : 'Tạo câu hỏi trắc nghiệm mới'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Mã câu hỏi *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Môn học *
                  </label>
                  <select
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    {subjects.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Khối lớp *
                  </label>
                  <select
                    value={formData.grade}
                    onChange={(e) => setFormData({ ...formData, grade: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    {availableGrades.map((g) => (
                      <option key={g} value={g}>
                        Khối {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Chuyên đề kiến thức
                  </label>
                  <input
                    type="text"
                    placeholder="ví dụ: Khảo sát hàm số..."
                    value={formData.topic}
                    onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Mức độ phân loại *
                  </label>
                  <select
                    value={formData.difficulty}
                    onChange={(e) =>
                      setFormData({ ...formData, difficulty: e.target.value as QuestionDifficulty })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="easy">Nhận biết</option>
                    <option value="medium">Thông hiểu</option>
                    <option value="hard">Vận dụng</option>
                    <option value="expert">Vận dụng cao</option>
                  </select>
                </div>
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Điểm số
                  </label>
                  <input
                    type="number"
                    min={0.25}
                    step={0.25}
                    value={formData.points}
                    onChange={(e) =>
                      setFormData({ ...formData, points: Number(e.target.value) || 1 })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Nội dung câu hỏi *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Nhập nội dung đề bài (hỗ trợ công thức f(x), x^2, ký hiệu...)"
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                ></textarea>
              </div>

              {/* Options */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  4 Phương án lựa chọn (Chọn nút tròn để chỉ định đáp án đúng)
                </label>
                {formData.options.map((opt, idx) => {
                  const letter = String.fromCharCode(65 + idx);
                  const isChecked = formData.correctAnswers.includes(String(idx));
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, correctAnswers: [String(idx)] })}
                        className={`w-7 h-7 rounded-full font-bold text-xs shrink-0 cursor-pointer transition-all flex items-center justify-center ${
                          isChecked
                            ? 'bg-emerald-600 text-white ring-2 ring-emerald-400'
                            : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                        }`}
                      >
                        {letter}
                      </button>
                      <input
                        type="text"
                        required
                        placeholder={`Nội dung đáp án ${letter}...`}
                        value={opt}
                        onChange={(e) => {
                          const updated = [...formData.options];
                          updated[idx] = e.target.value;
                          setFormData({ ...formData, options: updated });
                        }}
                        className="flex-1 px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Lời giải chi tiết / Hướng dẫn giải
                </label>
                <textarea
                  rows={2}
                  placeholder="Giải thích chi tiết phương pháp giải cho học sinh xem sau khi hoàn thành bài..."
                  value={formData.explanation}
                  onChange={(e) => setFormData({ ...formData, explanation: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                ></textarea>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs cursor-pointer"
                >
                  {editingQuestion ? 'Lưu thay đổi' : 'Lưu câu hỏi vào ngân hàng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Import Questions from Excel / CSV */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Nhập Câu Hỏi Hàng Loạt Từ Excel / CSV
                  </h3>
                  <p className="text-xs text-slate-500">
                    Hỗ trợ nhập mới hoặc cập nhật lại câu hỏi đã xuất từ hệ thống (.xlsx, .xls, .csv)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-4 flex-1 pr-1">
              {importError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {/* Step 1: Template & Guidelines */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800">
                    Bước 1: Chuẩn bị tệp Excel đúng cấu trúc cột
                  </p>
                  <p>
                    Các cột chuẩn: <strong>Mã câu hỏi</strong>, <strong>Môn học</strong>,{' '}
                    <strong>Khối</strong>, <strong>Chuyên đề</strong>,{' '}
                    <strong>Mức độ</strong> (Nhận biết / Thông hiểu / Vận dụng / Vận dụng cao),{' '}
                    <strong>Nội dung câu hỏi</strong>, <strong>Đáp án A..D</strong>,{' '}
                    <strong>Đáp án đúng</strong> (A/B/C/D), <strong>Lời giải chi tiết</strong>,{' '}
                    <strong>Điểm</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadQuestionTemplate()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold cursor-pointer shrink-0"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Tải file mẫu (.xlsx)</span>
                </button>
              </div>

              {/* Step 2: Upload Dropzone */}
              <div className="border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-xl p-6 text-center bg-slate-50/50 transition-colors">
                <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs sm:text-sm font-semibold text-slate-700 mb-3">
                  Bước 2: Chọn tệp Excel (.xlsx, .xls) hoặc .csv từ máy tính
                </p>
                <label className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>{isReadingFile ? 'Đang đọc tệp...' : 'Chọn tệp câu hỏi'}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleImportFileChange}
                    className="hidden"
                  />
                </label>

                {importFile && (
                  <div className="mt-3 text-xs font-semibold text-indigo-700">
                    Tệp đã chọn: {importFile.name} ({parsedQuestions.length} câu hỏi hợp lệ)
                  </div>
                )}
              </div>

              {/* Step 3: Preview Parsed Questions */}
              {parsedQuestions.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Xem trước dữ liệu nhập ({parsedQuestions.length} câu hỏi)
                    </h4>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={updateExistingOnDuplicate}
                        onChange={(e) => setUpdateExistingOnDuplicate(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Cập nhật nếu trùng Mã câu hỏi hiện có</span>
                    </label>
                  </div>

                  <div className="overflow-x-auto max-h-64 border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs text-slate-600">
                      <thead className="bg-slate-50 text-slate-700 font-semibold sticky top-0 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">STT</th>
                          <th className="py-2 px-3">Mã câu hỏi</th>
                          <th className="py-2 px-3">Môn / Khối</th>
                          <th className="py-2 px-3">Mức độ</th>
                          <th className="py-2 px-3">Nội dung câu hỏi</th>
                          <th className="py-2 px-3">Đáp án</th>
                          <th className="py-2 px-3">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedQuestions.map((item, idx) => {
                          const isDuplicate = existingQuestionByCode.has(
                            item.code.trim().toLowerCase()
                          );
                          return (
                            <tr key={`${item.code}-${idx}`} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                              <td className="py-2 px-3 font-mono font-bold text-indigo-700 whitespace-nowrap">
                                {item.code}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {item.subject} · K{item.grade}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {getDifficultyBadge(item.difficulty)}
                              </td>
                              <td className="py-2 px-3 max-w-xs truncate">{item.content}</td>
                              <td className="py-2 px-3 font-bold text-emerald-700 whitespace-nowrap">
                                {formatQuestionCorrectLetters(item.correctAnswers)}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {isDuplicate ? (
                                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                                    {updateExistingOnDuplicate ? 'Cập nhật' : 'Sinh mã mới'}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                    Thêm mới
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={parsedQuestions.length === 0}
                onClick={handleCommitImport}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Xác nhận nhập ({parsedQuestions.length} câu hỏi)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
