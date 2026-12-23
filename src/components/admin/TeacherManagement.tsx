import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Teacher } from '../../types';
import { buildDefaultPermissions } from '../../firebase/firestoreService';
import {
  Briefcase,
  UserPlus,
  Search,
  Filter,
  Download,
  Edit2,
  Trash2,
  Mail,
  Phone,
  BookOpen,
  CheckCircle2,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { exportToExcel } from '../../utils/excelHelper';

export const TeacherManagement: React.FC = () => {
  const { teachers, classes, users, subjects: subjectList, addTeacher, updateTeacher, deleteTeacher, addUser } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [createEmailAccount, setCreateEmailAccount] = useState(true);

  const defaultSubjectName =
    subjectList.find((s) => s.status === 'active')?.name || subjectList[0]?.name || 'Toán học';

  const [formData, setFormData] = useState({
    teacherCode: '',
    fullName: '',
    gender: 'Nữ' as 'Nam' | 'Nữ',
    subject: defaultSubjectName,
    email: '',
    phone: '',
    isHomeroom: false,
    homeroomClassId: '',
    assignedClasses: [] as string[],
    status: 'active' as 'active' | 'leave',
  });

  const subjects = Array.from(
    new Set([
      ...subjectList.filter((s) => s.status === 'active' || s.name === formData.subject).map((s) => s.name),
      ...(formData.subject ? [formData.subject] : []),
    ])
  );

  const filteredTeachers = teachers.filter((t) => {
    const matchesSearch =
      t.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.teacherCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSubject = subjectFilter === 'all' || t.subject === subjectFilter;
    return matchesSearch && matchesSubject;
  });

  const handleOpenAdd = () => {
    setEditingTeacher(null);
    setFormError('');
    setCreateEmailAccount(true);
    const nextNum = teachers.length + 1;
    setFormData({
      teacherCode: `GV-${String(nextNum).padStart(3, '0')}`,
      fullName: '',
      gender: 'Nữ',
      subject: defaultSubjectName,
      email: '',
      phone: '',
      isHomeroom: false,
      homeroomClassId: '',
      assignedClasses: [classes[0]?.id || ''],
      status: 'active',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (t: Teacher) => {
    setEditingTeacher(t);
    setFormError('');
    setFormData({
      teacherCode: t.teacherCode,
      fullName: t.fullName,
      gender: t.gender,
      subject: t.subject,
      email: t.email,
      phone: t.phone,
      isHomeroom: t.isHomeroom,
      homeroomClassId: t.homeroomClassId || '',
      assignedClasses: t.assignedClasses || [],
      status: t.status,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!formData.teacherCode.trim() || !formData.fullName.trim()) {
      setFormError('Vui lòng điền đủ Mã giáo viên và Họ tên.');
      return;
    }

    const cleanEmail = formData.email.trim().toLowerCase();
    if (!editingTeacher && createEmailAccount) {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setFormError('Vui lòng nhập địa chỉ Email hợp lệ để cấp tài khoản đăng nhập (hoặc bỏ chọn cấp tài khoản).');
        return;
      }
    }

    if (editingTeacher) {
      updateTeacher(editingTeacher.id, { ...formData, email: cleanEmail || formData.email });
    } else {
      addTeacher({ ...formData, email: cleanEmail || formData.email });
      if (createEmailAccount && cleanEmail) {
        const alreadyExists = users.some(
          (u) => u.email.trim().toLowerCase() === cleanEmail
        );
        if (!alreadyExists) {
          addUser({
            username: cleanEmail.split('@')[0],
            fullName: formData.fullName.trim(),
            email: cleanEmail,
            phone: formData.phone.trim(),
            role: 'teacher',
            status: 'active',
            emailVerified: false,
            approvalStatus: 'approved',
            registrationSource: 'admin_created',
            subject: formData.subject,
            homeroomClassName:
              classes.find((c) => c.id === formData.homeroomClassId)?.name || undefined,
            permissions: buildDefaultPermissions('teacher'),
          });
        }
      }
    }

    setIsModalOpen(false);
  };

  const handleExport = () => {
    const exportData = filteredTeachers.map((t, idx) => ({
      'STT': idx + 1,
      'Mã giáo viên': t.teacherCode,
      'Họ và tên': t.fullName,
      'Giới tính': t.gender,
      'Bộ môn': t.subject,
      'Email': t.email,
      'Số điện thoại': t.phone,
      'Chủ nhiệm lớp': classes.find((c) => c.id === t.homeroomClassId)?.name || 'Không',
      'Trạng thái': t.status === 'active' ? 'Đang công tác' : 'Nghỉ phép',
    }));

    exportToExcel(exportData, `Danh_Sach_Giao_Vien_${new Date().toISOString().slice(0, 10)}`);
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-indigo-600" />
            Quản lý Đội ngũ Giáo viên ({teachers.length} cán bộ)
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý phân công chuyên môn, tài khoản ra đề thi, coi thi và chấm thi
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất Excel
          </button>
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-xs cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Thêm giáo viên
          </button>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo mã GV, tên giáo viên, email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="all">Tất cả bộ môn</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Teachers Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-4">Mã GV & Họ tên</th>
                <th className="py-3.5 px-4">Bộ môn</th>
                <th className="py-3.5 px-4">Liên hệ</th>
                <th className="py-3.5 px-4">Chủ nhiệm lớp</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTeachers.map((t) => {
                const homeroomClass = classes.find((c) => c.id === t.homeroomClassId);
                const linkedAccount = t.email
                  ? users.find((u) => u.email.toLowerCase() === t.email.toLowerCase())
                  : undefined;
                return (
                  <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs border border-indigo-100">
                          {t.fullName.slice(-1)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{t.fullName}</div>
                          <div className="text-xs font-mono font-medium text-slate-500">{t.teacherCode}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200">
                        <BookOpen className="w-3 h-3 text-indigo-600" />
                        {t.subject}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span>{t.email || '—'}</span>
                        {linkedAccount && (
                          linkedAccount.emailVerified ? (
                            <span
                              title="Email đã xác thực"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold"
                            >
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              Đã xác thực
                            </span>
                          ) : (
                            <span
                              title="Chờ giáo viên xác thực Email ở lần đăng nhập đầu"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold"
                            >
                              <Clock className="w-2.5 h-2.5" />
                              Chờ xác thực
                            </span>
                          )
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-400 mt-0.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        {t.phone}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {homeroomClass ? (
                        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Lớp {homeroomClass.name}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Không chủ nhiệm</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {t.status === 'active' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          Đang công tác
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                          Nghỉ phép
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          title="Chỉnh sửa hồ sơ"
                          onClick={() => handleOpenEdit(t)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === t.id ? (
                          <div className="inline-flex items-center gap-1 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200">
                            <button
                              onClick={() => {
                                deleteTeacher(t.id);
                                setConfirmDeleteId(null);
                              }}
                              className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                            >
                              Xóa
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[11px] font-medium text-slate-500 hover:underline cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            title="Xóa giáo viên"
                            onClick={() => setConfirmDeleteId(t.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add/Edit Teacher */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-indigo-600" />
              {editingTeacher ? `Chỉnh sửa hồ sơ ${editingTeacher.fullName}` : 'Thêm giáo viên mới'}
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
                    Mã giáo viên *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.teacherCode}
                    onChange={(e) => setFormData({ ...formData, teacherCode: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Bộ môn *
                  </label>
                  <select
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    {subjects.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Họ và tên giáo viên *
                </label>
                <input
                  type="text"
                  required
                  placeholder="ví dụ: Cô Trần Thị Mai"
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Giới tính
                  </label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value as 'Nam' | 'Nữ' })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="Nữ">Nữ</option>
                    <option value="Nam">Nam</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Chủ nhiệm lớp
                  </label>
                  <select
                    value={formData.homeroomClassId}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        homeroomClassId: e.target.value,
                        isHomeroom: Boolean(e.target.value),
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="">Không chủ nhiệm</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Lớp {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Email {createEmailAccount && !editingTeacher ? '*' : ''}
                  </label>
                  <input
                    type="email"
                    placeholder="giaovien@gmail.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    placeholder="0912..."
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              {!editingTeacher && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-indigo-50/70 border border-indigo-200/80 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createEmailAccount}
                    onChange={(e) => setCreateEmailAccount(e.target.checked)}
                    className="mt-0.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    <strong className="text-indigo-900 block">Cấp sẵn tài khoản đăng nhập bằng Email này</strong>
                    Giáo viên sẽ bắt buộc xác thực đúng Email Google ở lần đăng nhập đầu tiên trước khi sử dụng quyền.
                  </span>
                </label>
              )}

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
                  {editingTeacher ? 'Lưu thay đổi' : 'Thêm giáo viên'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
