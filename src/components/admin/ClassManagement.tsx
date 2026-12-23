import React, { useState, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { SchoolClass, SchoolCampus } from '../../types';
import {
  School,
  Plus,
  Users,
  Edit2,
  Trash2,
  Filter,
  Search,
  UserCheck,
  Lock,
  Unlock,
  AlertCircle,
  Download,
  Upload,
  CheckSquare,
  RefreshCw,
  CheckCircle2,
  X,
} from 'lucide-react';
import { exportToExcel, downloadClassTemplate, parseExcelFile } from '../../utils/excelHelper';

export const ClassManagement: React.FC = () => {
  const {
    classes,
    students,
    addClass,
    updateClass,
    deleteClass,
    bulkAddClasses,
    bulkUpdateClasses,
    bulkDeleteClasses,
    toggleClassLock,
    teachers,
    currentAcademicYear,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [campusFilter, setCampusFilter] = useState<string>('all');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Single add/edit modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [modalError, setModalError] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    grade: 12,
    campus: 'Điểm chính' as SchoolCampus,
    homeroomTeacherId: '',
    room: '',
    studentCount: 35,
    lockedStudentCount: 35,
    isLocked: false,
  });

  // Bulk edit modal
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
  const [bulkEditForm, setBulkEditForm] = useState({
    grade: 'keep',
    campus: 'keep',
    lockAction: 'keep',
    homeroomTeacherId: 'keep',
    syncDenominatorFromRoster: false,
  });

  // Excel import modal
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importMessage, setImportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredClasses = classes.filter((c) => {
    const matchesSearch = c.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesGrade = gradeFilter === 'all' || c.grade === Number(gradeFilter);
    const classCampus = c.campus || 'Điểm chính';
    const matchesCampus = campusFilter === 'all' || classCampus === campusFilter;
    return matchesSearch && matchesGrade && matchesCampus;
  });

  const isAllSelected =
    filteredClasses.length > 0 && filteredClasses.every((c) => selectedClassIds.includes(c.id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedClassIds([]);
    } else {
      setSelectedClassIds(filteredClasses.map((c) => c.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const getRosterCount = (classId: string) => students.filter((s) => s.classId === classId).length;

  const handleOpenAdd = () => {
    setEditingClass(null);
    setModalError('');
    setFormData({
      name: '',
      grade: 12,
      campus: 'Điểm chính',
      homeroomTeacherId: teachers[0]?.id || '',
      room: '',
      studentCount: 35,
      lockedStudentCount: 35,
      isLocked: false,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (c: SchoolClass) => {
    setEditingClass(c);
    setModalError('');
    setFormData({
      name: c.name,
      grade: c.grade,
      campus: c.campus || 'Điểm chính',
      homeroomTeacherId: c.homeroomTeacherId || '',
      room: c.room || '',
      studentCount: c.studentCount,
      lockedStudentCount: c.lockedStudentCount ?? c.studentCount,
      isLocked: !!c.isLocked,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    if (!formData.name.trim()) {
      setModalError('Vui lòng nhập tên lớp.');
      return;
    }

    const teacher = teachers.find((t) => t.id === formData.homeroomTeacherId);
    const lockedCount = Math.max(1, Number(formData.lockedStudentCount) || Number(formData.studentCount) || 1);

    if (editingClass) {
      updateClass(editingClass.id, {
        name: formData.name.trim(),
        grade: Number(formData.grade),
        campus: formData.campus,
        homeroomTeacherId: formData.homeroomTeacherId,
        homeroomTeacherName: teacher?.fullName,
        room: formData.room,
        studentCount: Number(formData.studentCount),
        lockedStudentCount: lockedCount,
        isLocked: formData.isLocked,
      });
    } else {
      addClass({
        name: formData.name.trim(),
        grade: Number(formData.grade),
        campus: formData.campus,
        academicYearId: currentAcademicYear.id,
        homeroomTeacherId: formData.homeroomTeacherId,
        homeroomTeacherName: teacher?.fullName,
        room: formData.room,
        studentCount: Number(formData.studentCount),
        lockedStudentCount: lockedCount,
        isLocked: formData.isLocked,
      });
    }
    setIsModalOpen(false);
  };

  const handleBulkEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedClassIds.length === 0) return;

    const patch: Partial<SchoolClass> = {};
    if (bulkEditForm.grade !== 'keep') {
      patch.grade = Number(bulkEditForm.grade);
    }
    if (bulkEditForm.campus !== 'keep') {
      patch.campus = bulkEditForm.campus as SchoolCampus;
    }
    if (bulkEditForm.lockAction === 'lock') {
      patch.isLocked = true;
    } else if (bulkEditForm.lockAction === 'unlock') {
      patch.isLocked = false;
    }
    if (bulkEditForm.homeroomTeacherId !== 'keep') {
      const teacher = teachers.find((t) => t.id === bulkEditForm.homeroomTeacherId);
      patch.homeroomTeacherId = bulkEditForm.homeroomTeacherId;
      patch.homeroomTeacherName = teacher?.fullName || '';
    }

    if (Object.keys(patch).length > 0) {
      bulkUpdateClasses(selectedClassIds, patch);
    }

    if (bulkEditForm.syncDenominatorFromRoster) {
      selectedClassIds.forEach((cid) => {
        const count = getRosterCount(cid);
        if (count > 0) {
          updateClass(cid, { studentCount: count, lockedStudentCount: count });
        }
      });
    }

    setIsBulkEditOpen(false);
    setSelectedClassIds([]);
  };

  const handleExportExcel = () => {
    const data = filteredClasses.map((c, idx) => ({
      STT: idx + 1,
      'Tên lớp': c.name,
      'Khối': c.grade,
      'Điểm trường': c.campus || 'Điểm chính',
      'Phòng học': c.room || '',
      'Sĩ số danh sách': getRosterCount(c.id),
      'Sĩ số chốt mẫu số thi': c.lockedStudentCount ?? c.studentCount,
      'GVCN': c.homeroomTeacherName || 'Chưa phân công',
      'Trạng thái sổ': c.isLocked ? 'Đã khóa' : 'Đang mở',
    }));
    exportToExcel(data, `Danh_Sach_Lop_${new Date().toISOString().slice(0, 10)}`, 'DanhSachLop');
  };

  const normalizeCampus = (raw: unknown): SchoolCampus => {
    const val = String(raw || '').trim().toLowerCase();
    if (val.includes('phân hiệu') || val.includes('phan hieu') || val === 'branch') {
      return 'Phân hiệu';
    }
    return 'Điểm chính';
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMessage(null);

    try {
      const rows = await parseExcelFile(file);
      if (!rows || rows.length === 0) {
        setImportMessage({ type: 'error', text: 'File Excel không có dữ liệu lớp học.' });
        return;
      }

      const existingNames = new Set(classes.map((c) => c.name.trim().toUpperCase()));
      const newClasses: Omit<SchoolClass, 'id'>[] = [];

      rows.forEach((row) => {
        const rawName = String(row['Tên lớp'] || row['Lớp'] || row['Ten lop'] || '').trim();
        if (!rawName || existingNames.has(rawName.toUpperCase())) return;

        existingNames.add(rawName.toUpperCase());
        const gradeVal = Number(row['Khối'] || row['Khoi'] || 12);
        const campusVal = normalizeCampus(row['Điểm trường'] || row['Diem truong'] || row['Cơ sở']);
        const roomVal = String(row['Phòng học'] || row['Phòng'] || '').trim();
        const countVal = Number(row['Sĩ số'] || row['Si so'] || 35) || 35;
        const lockedCountVal = Number(row['Sĩ số chốt'] || row['Sĩ số chốt mẫu số thi'] || countVal) || countVal;
        const gvcnName = String(row['GVCN'] || row['Giáo viên chủ nhiệm'] || '').trim();
        const matchedTeacher = teachers.find(
          (t) => t.fullName.toLowerCase() === gvcnName.toLowerCase()
        );

        newClasses.push({
          name: rawName,
          grade: gradeVal,
          campus: campusVal,
          academicYearId: currentAcademicYear.id,
          homeroomTeacherId: matchedTeacher?.id,
          homeroomTeacherName: matchedTeacher?.fullName || gvcnName || undefined,
          room: roomVal,
          studentCount: countVal,
          lockedStudentCount: lockedCountVal,
          isLocked: false,
        });
      });

      if (newClasses.length === 0) {
        setImportMessage({
          type: 'error',
          text: 'Không có lớp mới hợp lệ (hoặc tên lớp đã tồn tại). Vui lòng kiểm tra cột "Tên lớp".',
        });
        return;
      }

      bulkAddClasses(newClasses);
      setImportMessage({ type: 'success', text: `Đã nhập thành công ${newClasses.length} lớp học mới!` });
      setTimeout(() => {
        setIsImportOpen(false);
        setImportMessage(null);
      }, 1300);
    } catch {
      setImportMessage({ type: 'error', text: 'Lỗi đọc file Excel. Vui lòng dùng đúng file mẫu .xlsx.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <School className="w-5 h-5 text-indigo-600" />
            Quản lý Danh sách Lớp học ({currentAcademicYear.name})
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Chỉnh sửa, nhập Excel, xóa hàng loạt và chốt sĩ số cố định làm mẫu số xếp hạng tập thể
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            Xuất Excel
          </button>
          <button
            onClick={() => {
              setImportMessage(null);
              setIsImportOpen(true);
            }}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Nhập Excel Lớp
          </button>
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm lớp mới
          </button>
        </div>
      </div>

      {/* Filter, Select All, and Search */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <label className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={isAllSelected}
            onChange={toggleSelectAll}
            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
          />
          <span>Chọn tất cả ({filteredClasses.length})</span>
        </label>

        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo tên lớp (12A1, 12D1...)"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="all">Tất cả khối</option>
            <option value="12">Khối 12</option>
            <option value="11">Khối 11</option>
            <option value="10">Khối 10</option>
          </select>

          <select
            value={campusFilter}
            onChange={(e) => setCampusFilter(e.target.value)}
            className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="all">Tất cả điểm trường</option>
            <option value="Điểm chính">Điểm chính</option>
            <option value="Phân hiệu">Phân hiệu</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedClassIds.length > 0 && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
            <CheckSquare className="w-4 h-4 text-indigo-600" />
            <span>Đã chọn {selectedClassIds.length} lớp học</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setSelectedClassIds([]);
                setConfirmBulkDelete(false);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 cursor-pointer"
            >
              Bỏ chọn
            </button>
            <button
              onClick={() => setIsBulkEditOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Chỉnh sửa hàng loạt</span>
            </button>

            {!confirmBulkDelete ? (
              <button
                onClick={() => setConfirmBulkDelete(true)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa hàng loạt ({selectedClassIds.length})</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-rose-100 px-2.5 py-1 rounded-lg border border-rose-300">
                <span className="text-[11px] font-bold text-rose-800">Xác nhận xóa?</span>
                <button
                  onClick={() => {
                    bulkDeleteClasses(selectedClassIds);
                    setSelectedClassIds([]);
                    setConfirmBulkDelete(false);
                  }}
                  className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  Xóa ngay
                </button>
                <button
                  onClick={() => setConfirmBulkDelete(false)}
                  className="px-2 py-0.5 rounded bg-white text-slate-600 text-[11px] font-semibold cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Classes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredClasses.map((c) => {
          const isSelected = selectedClassIds.includes(c.id);
          const rosterCount = getRosterCount(c.id);
          const fixedCount = c.lockedStudentCount ?? c.studentCount;

          return (
            <div
              key={c.id}
              className={`bg-white rounded-xl border p-5 shadow-xs transition-all flex flex-col justify-between ${
                isSelected
                  ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/10'
                  : c.isLocked
                  ? 'border-amber-200 bg-amber-50/10'
                  : 'border-slate-200 hover:border-indigo-200 hover:shadow-md'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectOne(c.id)}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                      Khối {c.grade}
                    </span>
                    <span
                      className={`px-2 py-1 rounded-md text-[11px] font-bold border ${
                        (c.campus || 'Điểm chính') === 'Phân hiệu'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}
                    >
                      {c.campus || 'Điểm chính'}
                    </span>
                  </div>
                  {c.isLocked ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      <Lock className="w-3 h-3 text-rose-600" />
                      Đã khóa sổ
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <Unlock className="w-3 h-3 text-emerald-600" />
                      Đang mở
                    </span>
                  )}
                </div>

                <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-2">Lớp {c.name}</h3>

                <div className="space-y-2 text-sm text-slate-600 mb-4">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-slate-400" />
                    <span>
                      GVCN:{' '}
                      <strong className="text-slate-800">
                        {c.homeroomTeacherName || 'Chưa phân công'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-400" />
                    <span>
                      Sĩ số chốt mẫu số thi: <strong className="text-indigo-600">{fixedCount}</strong> HS
                      <span className="text-xs text-slate-400 ml-1">(DS nhập: {rosterCount} HS)</span>
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Phòng: <span className="text-slate-600 font-medium">{c.room || 'Chưa xếp phòng'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => toggleClassLock(c.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer border ${
                    c.isLocked
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-300'
                      : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-200'
                  }`}
                  title={c.isLocked ? 'Mở khóa danh sách lớp' : 'Khóa sổ danh sách lớp'}
                >
                  {c.isLocked ? <Unlock className="w-3.5 h-3.5 text-slate-600" /> : <Lock className="w-3.5 h-3.5 text-amber-600" />}
                  <span>{c.isLocked ? 'Mở khóa' : 'Khóa sổ lớp'}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenEdit(c)}
                    className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                    title="Sửa lớp học"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteClass(c.id)}
                    className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Xóa lớp học"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Add/Edit Single Class */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <School className="w-5 h-5 text-indigo-600" />
              {editingClass ? `Chỉnh sửa lớp ${editingClass.name}` : 'Thêm lớp học mới'}
            </h3>

            {modalError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Tên lớp *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ví dụ: 12A1"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Khối *
                  </label>
                  <select
                    value={formData.grade}
                    onChange={(e) => setFormData({ ...formData, grade: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value={12}>Khối 12</option>
                    <option value={11}>Khối 11</option>
                    <option value={10}>Khối 10</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Điểm trường *
                  </label>
                  <select
                    value={formData.campus}
                    onChange={(e) =>
                      setFormData({ ...formData, campus: e.target.value as SchoolCampus })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="Điểm chính">Điểm chính</option>
                    <option value="Phân hiệu">Phân hiệu</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Giáo viên chủ nhiệm (GVCN)
                </label>
                <select
                  value={formData.homeroomTeacherId}
                  onChange={(e) => setFormData({ ...formData, homeroomTeacherId: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  <option value="">-- Chưa phân công --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.subject} - {t.teacherCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Phòng học
                  </label>
                  <input
                    type="text"
                    placeholder="ví dụ: Phòng 301 - Khu A"
                    value={formData.room}
                    onChange={(e) => setFormData({ ...formData, room: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Sĩ số danh sách
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={formData.studentCount}
                    onChange={(e) => setFormData({ ...formData, studentCount: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Fixed denominator (Sĩ số chốt) */}
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-indigo-900">
                    Sĩ số chốt làm mẫu số thi *
                  </label>
                  {editingClass && (
                    <button
                      type="button"
                      onClick={() => {
                        const rCount = getRosterCount(editingClass.id);
                        if (rCount > 0) {
                          setFormData((prev) => ({
                            ...prev,
                            studentCount: rCount,
                            lockedStudentCount: rCount,
                          }));
                        }
                      }}
                      className="text-[11px] font-bold text-indigo-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Đồng bộ theo DS ({getRosterCount(editingClass.id)} HS)</span>
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={formData.lockedStudentCount}
                  onChange={(e) => setFormData({ ...formData, lockedStudentCount: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-indigo-200 rounded-lg font-bold text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <p className="text-[11px] text-indigo-700">
                  Sĩ số thực tế được chốt là mẫu số cố định của lớp trong suốt kỳ thi để tính tỷ lệ tham gia (&gt;75%).
                </p>
              </div>

              {/* Lock class checkbox */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-800 block">Khóa sổ danh sách lớp</span>
                  <span className="text-[11px] text-slate-500">Khóa lớp để ngăn thêm bớt hoặc chuyển học sinh</span>
                </div>
                <input
                  type="checkbox"
                  checked={formData.isLocked}
                  onChange={(e) => setFormData({ ...formData, isLocked: e.target.checked })}
                  className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs cursor-pointer"
                >
                  {editingClass ? 'Lưu thay đổi' : 'Tạo lớp học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Bulk Edit Classes */}
      {isBulkEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-800">
                Chỉnh sửa hàng loạt ({selectedClassIds.length} lớp)
              </h3>
              <button
                onClick={() => setIsBulkEditOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBulkEditSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Cập nhật Khối</label>
                  <select
                    value={bulkEditForm.grade}
                    onChange={(e) => setBulkEditForm({ ...bulkEditForm, grade: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="keep">-- Giữ nguyên --</option>
                    <option value="12">Khối 12</option>
                    <option value="11">Khối 11</option>
                    <option value="10">Khối 10</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Cập nhật Điểm trường</label>
                  <select
                    value={bulkEditForm.campus}
                    onChange={(e) => setBulkEditForm({ ...bulkEditForm, campus: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="keep">-- Giữ nguyên --</option>
                    <option value="Điểm chính">Điểm chính</option>
                    <option value="Phân hiệu">Phân hiệu</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Trạng thái khóa sổ</label>
                <select
                  value={bulkEditForm.lockAction}
                  onChange={(e) => setBulkEditForm({ ...bulkEditForm, lockAction: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="keep">-- Giữ nguyên --</option>
                  <option value="lock">Khóa sổ tất cả lớp đã chọn</option>
                  <option value="unlock">Mở khóa tất cả lớp đã chọn</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phân công GVCN</label>
                <select
                  value={bulkEditForm.homeroomTeacherId}
                  onChange={(e) => setBulkEditForm({ ...bulkEditForm, homeroomTeacherId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="keep">-- Giữ nguyên --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.subject})
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={bulkEditForm.syncDenominatorFromRoster}
                  onChange={(e) =>
                    setBulkEditForm({ ...bulkEditForm, syncDenominatorFromRoster: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-indigo-600"
                />
                <span>Đồng bộ sĩ số chốt bằng số lượng HS thực tế hiện có của mỗi lớp</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBulkEditOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                >
                  Áp dụng hàng loạt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Excel Import Classes */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Upload className="w-5 h-5 text-emerald-600" />
                Nhập Danh Sách Lớp Từ Excel
              </h3>
              <button
                onClick={() => setIsImportOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Tải file mẫu Excel để nhập hàng loạt danh sách lớp, khối, phòng học, sĩ số chốt và GVCN.
            </p>

            <button
              type="button"
              onClick={() => downloadClassTemplate()}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Tải File Excel Mẫu Danh Sách Lớp</span>
            </button>

            <div className="p-4 rounded-xl border-2 border-dashed border-slate-200 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleImportFile}
                className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-600 file:text-white hover:file:bg-emerald-700 cursor-pointer"
              />
            </div>

            {importMessage && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                  importMessage.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {importMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{importMessage.text}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
