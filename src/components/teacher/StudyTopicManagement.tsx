import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { LearningMaterial, LearningMaterialType, StudyTopic } from '../../types';
import { resolveEmbedMaterial } from '../../utils/embedHelper';
import { EmbeddedMaterialViewer } from '../common/EmbeddedMaterialViewer';
import {
  BookOpen,
  Plus,
  Search,
  Edit2,
  Trash2,
  Youtube,
  Globe,
  FileText,
  Video,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Layers,
  Tag,
  Play,
  X,
  Link2,
  Sparkles,
} from 'lucide-react';

export const StudyTopicManagement: React.FC = () => {
  const {
    studyTopics,
    subjects,
    currentUser,
    addStudyTopic,
    updateStudyTopic,
    deleteStudyTopic,
    addLearningMaterial,
    updateLearningMaterial,
    deleteLearningMaterial,
  } = useApp();

  const activeSubjects = useMemo(
    () => subjects.filter((s) => s.status === 'active'),
    [subjects]
  );

  // Filters & Topic Selection
  const [searchTerm, setSearchTerm] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(() => studyTopics[0]?.id || '');

  // Feedback & Confirm states
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteTopicId, setConfirmDeleteTopicId] = useState<string | null>(null);
  const [confirmDeleteMaterialId, setConfirmDeleteMaterialId] = useState<string | null>(null);

  // Topic Add / Edit Modal
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<StudyTopic | null>(null);
  const [topicFormError, setTopicFormError] = useState('');
  const [topicForm, setTopicForm] = useState({
    title: '',
    subject: activeSubjects[0]?.name || 'Toán học',
    grade: 12,
    description: '',
    tagsInput: '',
    author: currentUser?.fullName || '',
    isPublished: true,
  });

  // Learning Material Add / Edit Modal
  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<LearningMaterial | null>(null);
  const [materialFormError, setMaterialFormError] = useState('');
  const [showLiveEmbedPreview, setShowLiveEmbedPreview] = useState(true);
  const [materialForm, setMaterialForm] = useState({
    title: '',
    type: 'youtube' as LearningMaterialType,
    url: '',
    sourceName: '',
    durationOrSize: '',
    description: '',
  });
  const [hasManualTypeOverride, setHasManualTypeOverride] = useState(false);

  // Viewer Modal for testing embedded material
  const [previewMaterial, setPreviewMaterial] = useState<LearningMaterial | null>(null);

  const filteredTopics = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return studyTopics.filter((t) => {
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.author.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q));
      const matchesSubject = subjectFilter === 'all' || t.subject === subjectFilter;
      const matchesGrade = gradeFilter === 'all' || String(t.grade) === gradeFilter;
      return matchesSearch && matchesSubject && matchesGrade;
    });
  }, [studyTopics, searchTerm, subjectFilter, gradeFilter]);

  useEffect(() => {
    if (!studyTopics.some((t) => t.id === selectedTopicId)) {
      setSelectedTopicId(filteredTopics[0]?.id || studyTopics[0]?.id || '');
    }
  }, [studyTopics, filteredTopics, selectedTopicId]);

  const selectedTopic = useMemo(
    () => studyTopics.find((t) => t.id === selectedTopicId) || null,
    [studyTopics, selectedTopicId]
  );

  // Live resolve preview when typing URL or pasting <iframe> in Material Modal
  const liveResolvedEmbed = useMemo(() => {
    if (!materialForm.url.trim()) return null;
    return resolveEmbedMaterial(
      materialForm.url,
      hasManualTypeOverride ? materialForm.type : undefined
    );
  }, [materialForm.url, materialForm.type, hasManualTypeOverride]);

  const totalMaterialsCount = useMemo(
    () => studyTopics.reduce((sum, t) => sum + (t.materials?.length || 0), 0),
    [studyTopics]
  );

  // Topic Handlers
  const openAddTopicModal = () => {
    setEditingTopic(null);
    setTopicFormError('');
    setTopicForm({
      title: '',
      subject: activeSubjects[0]?.name || 'Toán học',
      grade: 12,
      description: '',
      tagsInput: '',
      author: currentUser?.fullName || '',
      isPublished: true,
    });
    setIsTopicModalOpen(true);
  };

  const openEditTopicModal = (topic: StudyTopic) => {
    setEditingTopic(topic);
    setTopicFormError('');
    setTopicForm({
      title: topic.title,
      subject: topic.subject,
      grade: topic.grade,
      description: topic.description,
      tagsInput: topic.tags.join(', '),
      author: topic.author,
      isPublished: topic.isPublished !== false,
    });
    setIsTopicModalOpen(true);
  };

  const handleSaveTopic = (e: React.FormEvent) => {
    e.preventDefault();
    setTopicFormError('');
    const title = topicForm.title.trim();
    if (!title) {
      setTopicFormError('Vui lòng nhập tên chuyên đề.');
      return;
    }

    const tags = topicForm.tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingTopic) {
      updateStudyTopic(editingTopic.id, {
        title,
        subject: topicForm.subject,
        grade: Number(topicForm.grade),
        description: topicForm.description.trim(),
        tags,
        author: topicForm.author.trim() || editingTopic.author,
        isPublished: topicForm.isPublished,
      });
      setBanner({ type: 'success', text: `Đã cập nhật chuyên đề "${title}".` });
    } else {
      const created = addStudyTopic({
        title,
        subject: topicForm.subject,
        grade: Number(topicForm.grade),
        description: topicForm.description.trim(),
        tags,
        author: topicForm.author.trim() || currentUser?.fullName || 'Giáo viên',
        isPublished: topicForm.isPublished,
        materials: [],
      });
      setSelectedTopicId(created.id);
      setBanner({ type: 'success', text: `Đã tạo chuyên đề mới "${created.title}".` });
    }

    setIsTopicModalOpen(false);
  };

  const handleDeleteTopic = (topic: StudyTopic) => {
    deleteStudyTopic(topic.id);
    setConfirmDeleteTopicId(null);
    setBanner({ type: 'success', text: `Đã xóa chuyên đề "${topic.title}".` });
  };

  // Material Handlers
  const openAddMaterialModal = (presetType: LearningMaterialType = 'youtube') => {
    if (!selectedTopic) return;
    setEditingMaterial(null);
    setMaterialFormError('');
    setHasManualTypeOverride(false);
    setShowLiveEmbedPreview(true);
    setMaterialForm({
      title: '',
      type: presetType,
      url: '',
      sourceName: '',
      durationOrSize: '',
      description: '',
    });
    setIsMaterialModalOpen(true);
  };

  const openEditMaterialModal = (mat: LearningMaterial) => {
    setEditingMaterial(mat);
    setMaterialFormError('');
    setHasManualTypeOverride(true);
    setShowLiveEmbedPreview(true);
    setMaterialForm({
      title: mat.title,
      type: mat.type,
      url: mat.url,
      sourceName: mat.sourceName || '',
      durationOrSize: mat.durationOrSize || '',
      description: mat.description || '',
    });
    setIsMaterialModalOpen(true);
  };

  const handleMaterialUrlChange = (rawUrl: string) => {
    const resolved = resolveEmbedMaterial(rawUrl);
    setMaterialForm((prev) => ({
      ...prev,
      url: rawUrl,
      type: !hasManualTypeOverride && resolved.valid ? resolved.detectedType : prev.type,
      sourceName:
        !prev.sourceName || prev.sourceName === resolveEmbedMaterial(prev.url).sourceName
          ? resolved.sourceName
          : prev.sourceName,
    }));
  };

  const handleSaveMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTopic) return;
    setMaterialFormError('');

    const effectiveType =
      !hasManualTypeOverride && liveResolvedEmbed?.valid
        ? liveResolvedEmbed.detectedType
        : materialForm.type;

    if (editingMaterial) {
      const res = updateLearningMaterial(selectedTopic.id, editingMaterial.id, {
        title: materialForm.title,
        type: effectiveType,
        url: materialForm.url,
        sourceName: materialForm.sourceName,
        durationOrSize: materialForm.durationOrSize,
        description: materialForm.description,
      });
      if (!res.success) {
        setMaterialFormError(res.message);
        return;
      }
      setBanner({ type: 'success', text: res.message });
    } else {
      const res = addLearningMaterial(selectedTopic.id, {
        title: materialForm.title,
        type: effectiveType,
        url: materialForm.url,
        sourceName: materialForm.sourceName,
        durationOrSize: materialForm.durationOrSize,
        description: materialForm.description,
        addedBy: currentUser?.fullName || 'Giáo viên',
      });
      if (!res.success) {
        setMaterialFormError(res.message);
        return;
      }
      setBanner({ type: 'success', text: res.message });
    }

    setIsMaterialModalOpen(false);
  };

  const getMaterialTypeBadge = (type: LearningMaterialType) => {
    switch (type) {
      case 'youtube':
        return {
          label: 'YouTube',
          cls: 'bg-rose-50 text-rose-700 border-rose-200',
          icon: Youtube,
        };
      case 'video':
        return {
          label: 'Video bài giảng',
          cls: 'bg-purple-50 text-purple-700 border-purple-200',
          icon: Video,
        };
      case 'document':
        return {
          label: 'Tài liệu / Drive',
          cls: 'bg-sky-50 text-sky-700 border-sky-200',
          icon: FileText,
        };
      default:
        return {
          label: 'Website nhúng',
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          icon: Globe,
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-indigo-600" />
            <span>Quản lý Chuyên đề & Học liệu nhúng</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Biên soạn chuyên đề ôn tập, thêm/sửa/xóa học liệu và nhúng trực tiếp video YouTube, Google Drive/Docs, hoặc website học tập khác ({studyTopics.length} chuyên đề · {totalMaterialsCount} học liệu).
          </p>
        </div>

        <button
          type="button"
          onClick={openAddTopicModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm chuyên đề mới</span>
        </button>
      </div>

      {/* Feedback Banner */}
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

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm chuyên đề theo tên, mô tả, thẻ hoặc giáo viên..."
            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:border-indigo-500"
        >
          <option value="all">Tất cả môn học</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:border-indigo-500"
        >
          <option value="all">Tất cả các khối</option>
          <option value="12">Khối 12</option>
          <option value="11">Khối 11</option>
          <option value="10">Khối 10</option>
        </select>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Topics List */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-500" />
              Danh sách chuyên đề ({filteredTopics.length})
            </h3>
          </div>

          {filteredTopics.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              Không tìm thấy chuyên đề phù hợp với bộ lọc.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTopics.map((topic) => {
                const isSelected = selectedTopic?.id === topic.id;
                const materials = topic.materials || [];
                const isPublished = topic.isPublished !== false;

                return (
                  <div
                    key={topic.id}
                    onClick={() => setSelectedTopicId(topic.id)}
                    className={`rounded-2xl border p-4 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/70 border-indigo-400 shadow-sm ring-2 ring-indigo-500/15'
                        : 'bg-white border-slate-200 hover:border-indigo-300 shadow-xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-100 text-indigo-700">
                          {topic.subject} · Khối {topic.grade}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            isPublished
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {isPublished ? (
                            <>
                              <Eye className="w-3 h-3" /> Công khai
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" /> Đang ẩn
                            </>
                          )}
                        </span>
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateStudyTopic(topic.id, { isPublished: !isPublished })
                          }
                          title={isPublished ? 'Ẩn chuyên đề' : 'Công khai chuyên đề'}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white cursor-pointer"
                        >
                          {isPublished ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditTopicModal(topic)}
                          title="Sửa chuyên đề"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteTopicId === topic.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteTopic(topic)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTopicId(null)}
                              className="px-1.5 py-1 rounded bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTopicId(topic.id)}
                            title="Xóa chuyên đề"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h4 className="font-bold text-sm text-slate-900 leading-snug mb-1">
                      {topic.title}
                    </h4>
                    <p className="text-xs text-slate-500 line-clamp-2 mb-3">
                      {topic.description || 'Chưa có mô tả chi tiết.'}
                    </p>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-200/70">
                      <span>{topic.author}</span>
                      <span className="font-semibold text-indigo-700">
                        {materials.length} học liệu ({topic.videoCount} video · {topic.docCount} tài liệu/web)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Selected Topic Learning Materials Manager */}
        <div className="lg:col-span-7">
          {selectedTopic ? (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              {/* Topic Detail Banner */}
              <div className="p-5 bg-slate-900 text-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                    {selectedTopic.subject} • Khối {selectedTopic.grade}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Cập nhật: {selectedTopic.updatedAt} • {selectedTopic.author}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-white leading-snug">
                  {selectedTopic.title}
                </h3>
                {selectedTopic.description && (
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {selectedTopic.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTopic.tags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px] border border-slate-700"
                      >
                        <Tag className="w-3 h-3 text-indigo-400" />
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openAddMaterialModal('youtube')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Youtube className="w-4 h-4" />
                      <span>+ Nhúng YouTube</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddMaterialModal('website')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Globe className="w-4 h-4" />
                      <span>+ Nhúng Website / Tài liệu</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Materials List */}
              <div className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Danh sách học liệu ({(selectedTopic.materials || []).length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => openAddMaterialModal('youtube')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm học liệu</span>
                  </button>
                </div>

                {(!selectedTopic.materials || selectedTopic.materials.length === 0) ? (
                  <div className="rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                      <Link2 className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        Chuyên đề này chưa có học liệu nào
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Hãy thêm liên kết YouTube, Google Drive/Docs, GeoGebra hoặc website học tập để nhúng trực tiếp cho học sinh ôn tập.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAddMaterialModal('youtube')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Thêm / Nhúng học liệu đầu tiên</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedTopic.materials.map((mat) => {
                      const badge = getMaterialTypeBadge(mat.type);
                      const BadgeIcon = badge.icon;
                      const resolved = resolveEmbedMaterial(mat.url, mat.type);

                      return (
                        <div
                          key={mat.id}
                          className="rounded-xl border border-slate-200 p-4 hover:border-indigo-300 transition-all bg-slate-50/50 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              {resolved.thumbnailUrl ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewMaterial(mat)}
                                  className="relative w-24 h-14 rounded-lg overflow-hidden shrink-0 border border-slate-200 group cursor-pointer bg-slate-900"
                                >
                                  <img
                                    src={resolved.thumbnailUrl}
                                    alt={mat.title}
                                    className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                                  />
                                  <span className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/10">
                                    <Play className="w-5 h-5 text-white fill-white" />
                                  </span>
                                </button>
                              ) : (
                                <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                                  <BadgeIcon className="w-5 h-5 text-indigo-600" />
                                </div>
                              )}

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${badge.cls}`}
                                  >
                                    <BadgeIcon className="w-3 h-3" />
                                    {badge.label}
                                  </span>
                                  {(mat.sourceName || resolved.sourceName) && (
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-white border border-slate-200 text-slate-600">
                                      {mat.sourceName || resolved.sourceName}
                                    </span>
                                  )}
                                  {mat.durationOrSize && (
                                    <span className="text-[11px] text-slate-500 font-medium">
                                      • {mat.durationOrSize}
                                    </span>
                                  )}
                                </div>

                                <h5 className="font-bold text-sm text-slate-900 leading-snug">
                                  {mat.title}
                                </h5>
                                {mat.description && (
                                  <p className="text-xs text-slate-600 mt-1">{mat.description}</p>
                                )}
                                <p className="text-[11px] text-slate-400 font-mono truncate mt-1">
                                  {mat.url}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewMaterial(mat)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Xem nhúng</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditMaterialModal(mat)}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 cursor-pointer"
                                title="Sửa học liệu"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              {confirmDeleteMaterialId === mat.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteLearningMaterial(selectedTopic.id, mat.id);
                                      setConfirmDeleteMaterialId(null);
                                      setBanner({
                                        type: 'success',
                                        text: `Đã xóa học liệu "${mat.title}".`,
                                      });
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Xác nhận xóa
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMaterialId(null)}
                                    className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMaterialId(mat.id)}
                                  className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-300 cursor-pointer"
                                  title="Xóa học liệu"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
              Chọn hoặc tạo mới một chuyên đề để quản lý và nhúng học liệu.
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Topic Modal */}
      {isTopicModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                {editingTopic ? 'Chỉnh sửa Chuyên đề' : 'Thêm Chuyên đề Ôn tập Mới'}
              </h3>
              <button
                type="button"
                onClick={() => setIsTopicModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {topicFormError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {topicFormError}
              </div>
            )}

            <form onSubmit={handleSaveTopic} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tên chuyên đề <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={topicForm.title}
                  onChange={(e) => setTopicForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Ví dụ: Chuyên đề Tích phân và Ứng dụng"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Môn học</label>
                  <select
                    value={topicForm.subject}
                    onChange={(e) => setTopicForm((p) => ({ ...p, subject: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Khối lớp</label>
                  <select
                    value={topicForm.grade}
                    onChange={(e) =>
                      setTopicForm((p) => ({ ...p, grade: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value={12}>Khối 12</option>
                    <option value={11}>Khối 11</option>
                    <option value={10}>Khối 10</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Mô tả ngắn</label>
                <textarea
                  rows={3}
                  value={topicForm.description}
                  onChange={(e) => setTopicForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Tóm tắt mục tiêu kiến thức và các nội dung ôn tập trọng tâm..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Thẻ từ khóa (ngăn cách dấu phẩy)
                  </label>
                  <input
                    type="text"
                    value={topicForm.tagsInput}
                    onChange={(e) => setTopicForm((p) => ({ ...p, tagsInput: e.target.value }))}
                    placeholder="VD: Ôn thi THPT, Vận dụng cao"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Giáo viên biên soạn</label>
                  <input
                    type="text"
                    value={topicForm.author}
                    onChange={(e) => setTopicForm((p) => ({ ...p, author: e.target.value }))}
                    placeholder="Họ tên giáo viên"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={topicForm.isPublished}
                  onChange={(e) =>
                    setTopicForm((p) => ({ ...p, isPublished: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-semibold text-slate-700">
                  Công khai chuyên đề cho học sinh & trang chủ
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsTopicModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                >
                  {editingTopic ? 'Lưu thay đổi' : 'Tạo chuyên đề'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Embedded Learning Material Modal */}
      {isMaterialModalOpen && selectedTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-bold text-indigo-600">
                  {selectedTopic.title}
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  {editingMaterial ? 'Chỉnh sửa Học liệu nhúng' : 'Thêm & Nhúng Học liệu mới'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsMaterialModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {materialFormError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{materialFormError}</span>
              </div>
            )}

            <form onSubmit={handleSaveMaterial} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Đường dẫn nguồn (URL YouTube, Website, Google Drive/Docs, hoặc dán mã &lt;iframe&gt;) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={materialForm.url}
                  onChange={(e) => handleMaterialUrlChange(e.target.value)}
                  placeholder="VD: https://www.youtube.com/watch?v=... hoặc https://www.geogebra.org/graphing hoặc <iframe src='...'>"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-xs focus:outline-none focus:border-indigo-500"
                />
                {liveResolvedEmbed && (
                  <div className="mt-2">
                    {liveResolvedEmbed.valid ? (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>
                            Đã nhận diện nguồn <strong>{liveResolvedEmbed.sourceName}</strong> → Tự động chuyển sang liên kết nhúng an toàn.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowLiveEmbedPreview((p) => !p)}
                          className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                        >
                          {showLiveEmbedPreview ? 'Ẩn xem trước' : 'Hiện xem trước'}
                        </button>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                        {liveResolvedEmbed.error}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tiêu đề học liệu <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={materialForm.title}
                    onChange={(e) =>
                      setMaterialForm((p) => ({ ...p, title: e.target.value }))
                    }
                    placeholder="VD: Video chữa đề minh họa Toán 2026"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Loại học liệu</label>
                  <select
                    value={materialForm.type}
                    onChange={(e) => {
                      setHasManualTypeOverride(true);
                      setMaterialForm((p) => ({
                        ...p,
                        type: e.target.value as LearningMaterialType,
                      }));
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="youtube">Video YouTube nhúng</option>
                    <option value="website">Website / Công cụ học tập nhúng</option>
                    <option value="document">Tài liệu / PDF / Google Drive & Slides</option>
                    <option value="video">Video nền tảng khác (Vimeo / Stream)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tên nguồn hiển thị</label>
                  <input
                    type="text"
                    value={materialForm.sourceName}
                    onChange={(e) =>
                      setMaterialForm((p) => ({ ...p, sourceName: e.target.value }))
                    }
                    placeholder="VD: YouTube, GeoGebra, Google Slides..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Thời lượng / Ghi chú dung lượng
                  </label>
                  <input
                    type="text"
                    value={materialForm.durationOrSize}
                    onChange={(e) =>
                      setMaterialForm((p) => ({ ...p, durationOrSize: e.target.value }))
                    }
                    placeholder="VD: 25 phút hoặc PDF 1.8 MB"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Mô tả / Hướng dẫn học</label>
                <textarea
                  rows={2}
                  value={materialForm.description}
                  onChange={(e) =>
                    setMaterialForm((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="Ghi chú nội dung trọng tâm học sinh cần chú ý khi xem học liệu này..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Live Embedded Preview inside Add/Edit Modal */}
              {showLiveEmbedPreview && liveResolvedEmbed?.valid && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Xem trước trình nhúng trực tiếp:
                  </span>
                  <EmbeddedMaterialViewer
                    material={{
                      id: 'preview',
                      title: materialForm.title || 'Xem trước học liệu nhúng',
                      type: hasManualTypeOverride
                        ? materialForm.type
                        : liveResolvedEmbed.detectedType,
                      url: liveResolvedEmbed.normalizedUrl,
                      embedUrl: liveResolvedEmbed.embedUrl,
                      sourceName: materialForm.sourceName || liveResolvedEmbed.sourceName,
                      durationOrSize: materialForm.durationOrSize,
                      addedAt: '',
                    }}
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsMaterialModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                >
                  {editingMaterial ? 'Cập nhật học liệu' : 'Lưu & Nhúng học liệu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Material Embed Viewer Modal */}
      {previewMaterial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-5 shadow-2xl border border-slate-200 space-y-4 my-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{previewMaterial.title}</h3>
                {previewMaterial.description && (
                  <p className="text-xs text-slate-500 mt-0.5">{previewMaterial.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewMaterial(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <EmbeddedMaterialViewer material={previewMaterial} />

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <a
                href={previewMaterial.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-indigo-600 hover:underline font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Mở liên kết nguồn</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewMaterial(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
