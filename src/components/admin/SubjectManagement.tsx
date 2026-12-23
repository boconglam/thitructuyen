import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { SubjectItem } from '../../types';
import {
  BookOpen,
  Plus,
  Search,
  Filter,
  Download,
  Edit2,
  Trash2,
  CheckCircle2,
  PauseCircle,
  AlertCircle,
  Layers,
  X,
} from 'lucide-react';
import { exportToExcel } from '../../utils/excelHelper';

export const SubjectManagement: React.FC = () => {
  const {
    subjects,
    teachers,
    questions,
    exams,
    addSubject,
    updateSubject,
    deleteSubject,
    bulkDeleteSubjects,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectItem | null>(null);
  const [formError, setFormError] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    department: '',
    description: '',
    status: 'active' as 'active' | 'inactive',
  });

  const usageMap = useMemo(() => {
    const map: Record<string, { teachers: number; questions: number; exams: number }> = {};
    for (const s of subjects) {
      map[s.name] = { teachers: 0, questions: 0, exams: 0 };
    }
    for (const t of teachers) {
      if (map[t.subject]) map[t.subject].teachers += 1;
    }
    for (const q of questions) {
      if (map[q.subject]) map[q.subject].questions += 1;
    }
    for (const ex of exams) {
      if (map[ex.subject]) map[ex.subject].exams += 1;
    }
    return map;
  }, [subjects, teachers, questions, exams]);

  const filteredSubjects = subjects.filter((s) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      s.name.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q) ||
      (s.department || '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const allFilteredSelected =
    filteredSubjects.length > 0 &&
    filteredSubjects.every((s) => selectedIds.includes(s.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredSubjects.map((s) => s.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleOpenAdd = () => {
    setEditingSubject(null);
    setFormError('');
    setFormData({
      code: '',
      name: '',
      department: '',
      description: '',
      status: 'active',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (subject: SubjectItem) => {
    setEditingSubject(subject);
    setFormError('');
    setFormData({
      code: subject.code,
      name: subject.name,
      department: subject.department || '',
      description: subject.description || '',
      status: subject.status,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (editingSubject) {
      const res = updateSubject(editingSubject.id, {
        code: formData.code,
        name: formData.name,
        department: formData.department,
        description: formData.description,
        status: formData.status,
      });
      if (!res.success) {
        setFormError(res.message);
        return;
      }
      setFeedbackBanner({ type: 'success', text: res.message });
    } else {
      const res = addSubject({
        code: formData.code,
        name: formData.name,
        department: formData.department,
        description: formData.description,
        status: formData.status,
      });
      if (!res.success) {
        setFormError(res.message);
        return;
      }
      setFeedbackBanner({ type: 'success', text: res.message });
    }

    setIsModalOpen(false);
  };

  const handleExport = () => {
    const exportData = filteredSubjects.map((s, idx) => {
      const stats = usageMap[s.name] || { teachers: 0, questions: 0, exams: 0 };
      return {
        STT: idx + 1,
        'Mã môn': s.code,
        'Tên môn học': s.name,
        'Tổ chuyên môn': s.department || '—',
        'Số giáo viên': stats.teachers,
        'Số câu hỏi': stats.questions,
        'Số đề thi': stats.exams,
        'Trạng thái': s.status === 'active' ? 'Đang áp dụng' : 'Tạm ngưng',
        'Ngày tạo': s.createdAt,
      };
    });
    exportToExcel(exportData, `Danh_Muc_Mon_Hoc_${new Date().toISOString().slice(0, 10)}`);
  };

  const activeCount = subjects.filter((s) => s.status === 'active').length;

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            Quản lý Môn học ({subjects.length} môn · {activeCount} đang áp dụng)
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Thêm, chỉnh sửa, xóa và đồng bộ danh mục môn học cho ngân hàng câu hỏi, đề thi và giáo viên bộ môn
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất Excel
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm môn học
          </button>
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search, Filter & Bulk Actions */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo mã môn, tên môn học hoặc tổ chuyên môn..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang áp dụng</option>
            <option value="inactive">Tạm ngưng</option>
          </select>

          {selectedIds.length > 0 && (
            confirmBulkDelete ? (
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs">
                <span className="font-semibold text-rose-800">
                  Xóa {selectedIds.length} môn?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const count = selectedIds.length;
                    bulkDeleteSubjects(selectedIds);
                    setSelectedIds([]);
                    setConfirmBulkDelete(false);
                    setFeedbackBanner({
                      type: 'success',
                      text: `Đã xóa ${count} môn học khỏi danh mục.`,
                    });
                  }}
                  className="font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  Xác nhận
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(false)}
                  className="text-slate-600 hover:underline cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa ({selectedIds.length})
              </button>
            )
          )}
        </div>
      </div>

      {/* Subjects Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-4">Mã môn</th>
                <th className="py-3.5 px-4">Tên môn học</th>
                <th className="py-3.5 px-4">Tổ chuyên môn</th>
                <th className="py-3.5 px-4">Dữ liệu liên kết</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSubjects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                    Không tìm thấy môn học phù hợp. Nhấn &ldquo;Thêm môn học&rdquo; để tạo mới.
                  </td>
                </tr>
              ) : (
                filteredSubjects.map((s) => {
                  const stats = usageMap[s.name] || { teachers: 0, questions: 0, exams: 0 };
                  const totalLinked = stats.teachers + stats.questions + stats.exams;

                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(s.id)}
                          onChange={() => toggleSelect(s.id)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {s.code}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{s.name}</div>
                        {s.description && (
                          <div className="text-xs text-slate-400 line-clamp-1 max-w-xs mt-0.5">
                            {s.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        <span className="inline-flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-slate-400" />
                          {s.department || 'Chưa phân tổ'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs tabular-nums text-slate-600">
                        <span>{stats.teachers} GV</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>{stats.questions} câu hỏi</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>{stats.exams} đề thi</span>
                      </td>
                      <td className="py-3.5 px-4">
                        {s.status === 'active' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Đang áp dụng
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                            <PauseCircle className="w-3 h-3" />
                            Tạm ngưng
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title="Chỉnh sửa môn học"
                            onClick={() => handleOpenEdit(s)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>

                          {confirmDeleteId === s.id ? (
                            <div className="inline-flex items-center gap-1.5 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200">
                              {totalLinked > 0 && (
                                <span
                                  className="text-[10px] text-rose-600 font-medium"
                                  title="Môn học đang có dữ liệu liên kết"
                                >
                                  ({totalLinked} liên kết)
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  deleteSubject(s.id);
                                  setSelectedIds((prev) => prev.filter((item) => item !== s.id));
                                  setConfirmDeleteId(null);
                                  setFeedbackBanner({
                                    type: 'success',
                                    text: `Đã xóa môn học "${s.name}".`,
                                  });
                                }}
                                className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                              >
                                Xóa
                              </button>
                              <span className="text-slate-300">|</span>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[11px] font-medium text-slate-500 hover:underline cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              title="Xóa môn học"
                              onClick={() => setConfirmDeleteId(s.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Subject Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600" />
              {editingSubject ? `Chỉnh sửa môn ${editingSubject.name}` : 'Thêm môn học mới'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Mã môn học *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    placeholder="ví dụ: TOAN, KTPL"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    className="w-full px-3.5 py-2 text-sm font-mono font-bold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value as 'active' | 'inactive' })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="active">Đang áp dụng</option>
                    <option value="inactive">Tạm ngưng</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Tên môn học *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  placeholder="ví dụ: Giáo dục Kinh tế & Pháp luật"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                {editingSubject && (
                  <p className="text-[11px] text-slate-400 mt-1">
                    Khi đổi tên môn, các câu hỏi, đề thi và giáo viên liên kết sẽ tự động cập nhật theo.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Tổ chuyên môn
                </label>
                <input
                  type="text"
                  maxLength={100}
                  placeholder="ví dụ: Tổ Toán - Tin, Tổ Khoa học Xã hội..."
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Mô tả ngắn
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  placeholder="Ghi chú phạm vi kiến thức hoặc chương trình..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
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
                  {editingSubject ? 'Lưu thay đổi' : 'Thêm môn học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
