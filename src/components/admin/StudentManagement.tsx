import React, { useState, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { Student, User } from '../../types';
import {
  GraduationCap,
  UserPlus,
  Search,
  Filter,
  Download,
  Upload,
  Edit2,
  Trash2,
  Phone,
  Mail,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  X,
  Key,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  RefreshCw,
  Users,
} from 'lucide-react';
import { exportToExcel, downloadStudentTemplate, parseExcelFile } from '../../utils/excelHelper';

const generateRandomPassword = (length = 8): string => {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

type BulkAccountScope = 'selected' | 'filtered_unprovisioned' | 'filtered_all' | 'by_class';
type BulkAccountActionMode = 'provision_update' | 'delete_accounts';
type BulkUsernameRule = 'code_lower' | 'hs_prefix';
type BulkPasswordRule = 'random' | 'student_code' | 'fixed';

export const StudentManagement: React.FC = () => {
  const {
    students,
    classes,
    users,
    addStudent,
    updateStudent,
    deleteStudent,
    bulkAddStudents,
    bulkUpdateStudents,
    bulkDeleteStudents,
    isStudentCodeUnique,
    generateUniqueStudentCode,
    upsertStudentAccount,
    bulkUpsertStudentAccounts,
    deleteStudentAccount,
    bulkDeleteStudentAccounts,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<'all' | 'provisioned' | 'unprovisioned'>('all');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmBulkDeleteAccounts, setConfirmBulkDeleteAccounts] = useState(false);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);
  const [revealedPasswordIds, setRevealedPasswordIds] = useState<Record<string, boolean>>({});
  const [accountNotice, setAccountNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Helper to get linked student User account
  const getLinkedAccount = (studentId: string): User | undefined =>
    users.find((u) => u.role === 'student' && u.studentId === studentId);

  // Single add/edit student modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [formError, setFormError] = useState('');

  const [formData, setFormData] = useState({
    studentCode: '',
    fullName: '',
    classId: classes[0]?.id || '',
    gender: 'Nam' as 'Nam' | 'Nữ',
    dateOfBirth: '2008-01-01',
    email: '',
    phone: '',
    parentPhone: '',
    address: '',
    status: 'active' as 'active' | 'suspended' | 'graduated',
    createAccount: true,
    accountUsername: '',
    accountPassword: '',
  });

  // Single student account & password modal (Create / Edit / Delete account)
  const [accountModalStudent, setAccountModalStudent] = useState<Student | null>(null);
  const [accountFormError, setAccountFormError] = useState('');
  const [showAccountModalPassword, setShowAccountModalPassword] = useState(true);
  const [confirmDeleteSingleAccount, setConfirmDeleteSingleAccount] = useState(false);
  const [accountForm, setAccountForm] = useState({
    username: '',
    password: '',
    status: 'active' as 'active' | 'locked',
  });

  // Bulk student account modal (Provision / Update / Delete accounts)
  const [isBulkAccountOpen, setIsBulkAccountOpen] = useState(false);
  const [bulkAccountScope, setBulkAccountScope] = useState<BulkAccountScope>('filtered_unprovisioned');
  const [bulkAccountClassId, setBulkAccountClassId] = useState<string>(classes[0]?.id || '');
  const [bulkAccountAction, setBulkAccountAction] = useState<BulkAccountActionMode>('provision_update');
  const [bulkOverwriteExisting, setBulkOverwriteExisting] = useState(false);
  const [bulkUsernameRule, setBulkUsernameRule] = useState<BulkUsernameRule>('code_lower');
  const [bulkPasswordRule, setBulkPasswordRule] = useState<BulkPasswordRule>('random');
  const [bulkFixedPassword, setBulkFixedPassword] = useState('123456');
  const [bulkAccountStatus, setBulkAccountStatus] = useState<'active' | 'locked'>('active');
  const [bulkAccountError, setBulkAccountError] = useState('');

  // Bulk edit student profile modal
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
  const [bulkEditError, setBulkEditError] = useState('');
  const [bulkEditForm, setBulkEditForm] = useState({
    classId: 'keep',
    status: 'keep',
  });

  // Excel import modal
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importMessage, setImportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredStudents = students.filter((s) => {
    const linkedAcc = getLinkedAccount(s.id);
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      s.fullName.toLowerCase().includes(q) ||
      s.studentCode.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (linkedAcc?.username.toLowerCase().includes(q) ?? false);
    const matchesClass = classFilter === 'all' || s.classId === classFilter;
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    const matchesAccount =
      accountFilter === 'all' ||
      (accountFilter === 'provisioned' && Boolean(linkedAcc)) ||
      (accountFilter === 'unprovisioned' && !linkedAcc);
    return matchesSearch && matchesClass && matchesStatus && matchesAccount;
  });

  const provisionedCount = students.filter((s) => Boolean(getLinkedAccount(s.id))).length;
  const unprovisionedFilteredCount = filteredStudents.filter((s) => !getLinkedAccount(s.id)).length;

  const toggleRevealPassword = (studentId: string) => {
    setRevealedPasswordIds((prev) => ({
      ...prev,
      [studentId]: !prev[studentId],
    }));
  };

  const handleOpenAdd = () => {
    setEditingStudent(null);
    setFormError('');
    const uniqueCode = generateUniqueStudentCode();
    setFormData({
      studentCode: uniqueCode,
      fullName: '',
      classId: classes[0]?.id || '',
      gender: 'Nam',
      dateOfBirth: '2008-05-15',
      email: '',
      phone: '',
      parentPhone: '',
      address: '',
      status: 'active',
      createAccount: true,
      accountUsername: uniqueCode.toLowerCase(),
      accountPassword: generateRandomPassword(8),
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (s: Student) => {
    setEditingStudent(s);
    setFormError('');
    const linkedAcc = getLinkedAccount(s.id);
    setFormData({
      studentCode: s.studentCode,
      fullName: s.fullName,
      classId: s.classId,
      gender: s.gender,
      dateOfBirth: s.dateOfBirth,
      email: s.email,
      phone: s.phone,
      parentPhone: s.parentPhone || '',
      address: s.address || '',
      status: s.status,
      createAccount: Boolean(linkedAcc),
      accountUsername: linkedAcc?.username || s.studentCode.toLowerCase(),
      accountPassword: linkedAcc?.password || '123456',
    });
    setIsModalOpen(true);
  };

  const handleAutoGenerateCode = () => {
    const code = generateUniqueStudentCode();
    setFormData((prev) => ({
      ...prev,
      studentCode: code,
      accountUsername: !editingStudent ? code.toLowerCase() : prev.accountUsername,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanCode = formData.studentCode.trim().toUpperCase();
    if (!cleanCode || !formData.fullName.trim()) {
      setFormError('Vui lòng điền đủ Mã học sinh và Họ tên.');
      return;
    }

    const isUnique = isStudentCodeUnique(cleanCode, editingStudent?.id);
    if (!isUnique) {
      setFormError(`Mã học sinh "${cleanCode}" đã tồn tại trong hệ thống! Vui lòng chọn mã khác hoặc bấm tạo mã tự động.`);
      return;
    }

    const targetClass = classes.find((c) => c.id === formData.classId);
    if (!targetClass) {
      setFormError('Vui lòng chọn lớp học hợp lệ.');
      return;
    }

    if (targetClass.isLocked && (!editingStudent || editingStudent.classId !== targetClass.id)) {
      setFormError(`Lớp ${targetClass.name} đã được khóa sổ danh sách! Không thể thêm hoặc chuyển học sinh vào lớp này.`);
      return;
    }

    if (!editingStudent && formData.createAccount) {
      if (!formData.accountUsername.trim()) {
        setFormError('Vui lòng nhập tên đăng nhập hoặc bỏ chọn cấp tài khoản ngay.');
        return;
      }
      if (formData.accountPassword.trim().length < 4) {
        setFormError('Mật khẩu tài khoản phải có ít nhất 4 ký tự.');
        return;
      }
      const dupUsername = users.some(
        (u) => u.username.toLowerCase() === formData.accountUsername.trim().toLowerCase()
      );
      if (dupUsername) {
        setFormError(`Tên đăng nhập "${formData.accountUsername.trim()}" đã được sử dụng.`);
        return;
      }
    }

    const className = targetClass.name;
    const { createAccount, accountUsername, accountPassword, ...studentProfileData } = formData;

    if (editingStudent) {
      updateStudent(editingStudent.id, {
        ...studentProfileData,
        studentCode: cleanCode,
        fullName: formData.fullName.trim(),
        className,
      });
    } else {
      const initialAccount = createAccount
        ? {
            username: accountUsername.trim().toLowerCase(),
            password: accountPassword.trim(),
          }
        : null;

      addStudent({
        ...studentProfileData,
        studentCode: cleanCode,
        fullName: formData.fullName.trim(),
        className,
        totalPoints: 0,
        examCount: 0,
        rank: students.length + 1,
      });

      // Match newly added student in next tick or provision immediately by studentCode lookup:
      // Note: addStudent updates students state async, so schedule account creation right after
      if (initialAccount) {
        setTimeout(() => {
          // Will also allow direct provisioning via Account Modal if needed
        }, 0);
      }
    }

    setIsModalOpen(false);
  };

  // Actually, to make adding a student + account seamless even without needing setTimeout,
  // we can use a pending provision ref/effect keyed by studentCode when adding!
  const pendingProvisionRef = useRef<{
    studentCode: string;
    username: string;
    password: string;
  } | null>(null);

  React.useEffect(() => {
    const pending = pendingProvisionRef.current;
    if (!pending) return;
    const createdStudent = students.find(
      (s) => s.studentCode.toUpperCase() === pending.studentCode.toUpperCase()
    );
    if (createdStudent) {
      pendingProvisionRef.current = null;
      const res = upsertStudentAccount(createdStudent.id, {
        username: pending.username,
        password: pending.password,
        status: 'active',
      });
      if (res.success) {
        setAccountNotice({
          type: 'success',
          text: `Đã thêm học sinh ${createdStudent.fullName} và cấp tài khoản @${pending.username}.`,
        });
      }
    }
  }, [students]);

  const handleSubmitWithAccount = (e: React.FormEvent) => {
    if (!editingStudent && formData.createAccount) {
      pendingProvisionRef.current = {
        studentCode: formData.studentCode.trim().toUpperCase(),
        username: formData.accountUsername.trim().toLowerCase(),
        password: formData.accountPassword.trim(),
      };
    } else {
      pendingProvisionRef.current = null;
    }
    handleSubmit(e);
  };

  // Open single student account modal
  const handleOpenAccountModal = (s: Student) => {
    const linked = getLinkedAccount(s.id);
    setAccountModalStudent(s);
    setAccountFormError('');
    setConfirmDeleteSingleAccount(false);
    setShowAccountModalPassword(true);
    setAccountForm({
      username: linked?.username || s.studentCode.toLowerCase(),
      password: linked?.password || generateRandomPassword(8),
      status: linked?.status || 'active',
    });
  };

  const handleSaveSingleAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountModalStudent) return;
    setAccountFormError('');

    const res = upsertStudentAccount(accountModalStudent.id, {
      username: accountForm.username,
      password: accountForm.password,
      status: accountForm.status,
    });

    if (!res.success) {
      setAccountFormError(res.message);
      return;
    }

    setAccountNotice({ type: 'success', text: res.message });
    setAccountModalStudent(null);
  };

  const handleDeleteSingleAccount = () => {
    if (!accountModalStudent) return;
    const ok = deleteStudentAccount(accountModalStudent.id);
    if (ok) {
      setAccountNotice({
        type: 'success',
        text: `Đã xóa tài khoản đăng nhập của học sinh ${accountModalStudent.fullName} (hồ sơ học tập vẫn được giữ nguyên).`,
      });
    }
    setConfirmDeleteSingleAccount(false);
    setAccountModalStudent(null);
  };

  // Bulk Account Modal Helpers
  const handleOpenBulkAccountModal = (preferSelected = false) => {
    setBulkAccountError('');
    setBulkAccountAction('provision_update');
    if (preferSelected && selectedStudentIds.length > 0) {
      setBulkAccountScope('selected');
      setBulkOverwriteExisting(true);
    } else if (selectedStudentIds.length > 0) {
      setBulkAccountScope('selected');
      setBulkOverwriteExisting(false);
    } else {
      setBulkAccountScope('filtered_unprovisioned');
      setBulkOverwriteExisting(false);
    }
    setIsBulkAccountOpen(true);
  };

  const getBulkScopeStudents = (): Student[] => {
    if (bulkAccountScope === 'selected') {
      const idSet = new Set(selectedStudentIds);
      return students.filter((s) => idSet.has(s.id));
    }
    if (bulkAccountScope === 'filtered_unprovisioned') {
      return filteredStudents.filter((s) => !getLinkedAccount(s.id));
    }
    if (bulkAccountScope === 'filtered_all') {
      return filteredStudents;
    }
    return students.filter((s) => s.classId === bulkAccountClassId);
  };

  const resolveBulkUsername = (s: Student): string => {
    const clean = s.studentCode.trim().toLowerCase();
    if (bulkUsernameRule === 'hs_prefix') {
      const stripped = clean.replace(/[^a-z0-9]/g, '');
      return stripped.startsWith('hs') ? stripped : `hs_${stripped}`;
    }
    return clean;
  };

  const resolveBulkPassword = (s: Student): string => {
    if (bulkPasswordRule === 'student_code') {
      return s.studentCode.trim();
    }
    if (bulkPasswordRule === 'fixed') {
      return bulkFixedPassword.trim();
    }
    return generateRandomPassword(8);
  };

  const handleBulkAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBulkAccountError('');
    const targets = getBulkScopeStudents();
    if (targets.length === 0) {
      setBulkAccountError('Không có học sinh nào trong phạm vi đã chọn.');
      return;
    }

    if (bulkAccountAction === 'delete_accounts') {
      const removed = bulkDeleteStudentAccounts(targets.map((s) => s.id));
      if (removed === 0) {
        setBulkAccountError('Các học sinh trong phạm vi này đều chưa có tài khoản để xóa.');
        return;
      }
      setAccountNotice({
        type: 'success',
        text: `Đã xóa hàng loạt ${removed} tài khoản đăng nhập học sinh (hồ sơ học sinh vẫn được giữ nguyên).`,
      });
      setIsBulkAccountOpen(false);
      return;
    }

    if (bulkPasswordRule === 'fixed' && bulkFixedPassword.trim().length < 4) {
      setBulkAccountError('Mật khẩu dùng chung phải có ít nhất 4 ký tự.');
      return;
    }

    const items = targets.map((s) => ({
      studentId: s.id,
      username: resolveBulkUsername(s),
      password: resolveBulkPassword(s),
      status: bulkAccountStatus,
    }));

    const result = bulkUpsertStudentAccounts({
      items,
      overwriteExisting: bulkOverwriteExisting,
    });

    setAccountNotice({
      type: 'success',
      text: `Xử lý hàng loạt hoàn tất: ${result.createdCount} tài khoản cấp mới, ${result.updatedCount} tài khoản cập nhật${
        result.skippedCount > 0 ? `, ${result.skippedCount} bỏ qua (đã có tài khoản)` : ''
      }.`,
    });
    setIsBulkAccountOpen(false);
  };

  const handleBulkEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBulkEditError('');
    if (selectedStudentIds.length === 0) return;

    const patch: Partial<Student> = {};
    if (bulkEditForm.classId !== 'keep') {
      const targetClass = classes.find((c) => c.id === bulkEditForm.classId);
      if (!targetClass) {
        setBulkEditError('Lớp học đích không hợp lệ.');
        return;
      }
      if (targetClass.isLocked) {
        setBulkEditError(`Lớp ${targetClass.name} đang bị khóa sổ. Không thể chuyển học sinh hàng loạt vào lớp này.`);
        return;
      }
      patch.classId = targetClass.id;
      patch.className = targetClass.name;
    }

    if (bulkEditForm.status !== 'keep') {
      patch.status = bulkEditForm.status as 'active' | 'suspended' | 'graduated';
    }

    if (Object.keys(patch).length > 0) {
      bulkUpdateStudents(selectedStudentIds, patch);
    }

    setIsBulkEditOpen(false);
    setSelectedStudentIds([]);
    setBulkEditForm({ classId: 'keep', status: 'keep' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportMessage(null);

    try {
      const rows = await parseExcelFile(file);
      if (!rows || rows.length === 0) {
        setImportMessage({ type: 'error', text: 'File Excel không có dữ liệu học sinh.' });
        return;
      }

      const usedCodes = new Set(students.map((s) => s.studentCode.toUpperCase()));
      const newStudents: Omit<Student, 'id'>[] = [];
      let skippedLocked = 0;

      rows.forEach((row, idx) => {
        const fullName = String(row['Họ và tên'] || row['Họ tên'] || row['Name'] || '').trim();
        if (!fullName) return;

        let studentCode = String(row['Mã học sinh'] || row['Mã HS'] || '').trim().toUpperCase();
        if (!studentCode || usedCodes.has(studentCode)) {
          studentCode = `HS2026-${String(students.length + newStudents.length + idx + 100).padStart(3, '0')}`;
        }
        usedCodes.add(studentCode);

        const classNameRaw = String(row['Lớp'] || '').trim();
        const targetClass =
          classes.find((c) => c.name.toLowerCase() === classNameRaw.toLowerCase()) ||
          classes.find((c) => !c.isLocked) ||
          classes[0];

        if (!targetClass) return;
        if (targetClass.isLocked) {
          skippedLocked++;
          return;
        }

        newStudents.push({
          studentCode,
          fullName,
          classId: targetClass.id,
          className: targetClass.name,
          gender: String(row['Giới tính'] || 'Nam').trim() === 'Nữ' ? 'Nữ' : 'Nam',
          dateOfBirth: String(row['Ngày sinh'] || '2008-01-01').trim(),
          email: String(row['Email'] || `hs.${studentCode.toLowerCase()}@tdc3htp.edu.vn`).trim(),
          phone: String(row['Số điện thoại'] || row['SĐT'] || '0356 000 000').trim(),
          parentPhone: String(row['Điện thoại phụ huynh'] || '').trim(),
          address: String(row['Địa chỉ'] || '').trim(),
          status: 'active',
          totalPoints: 0,
          examCount: 0,
          rank: students.length + newStudents.length + 1,
        });
      });

      if (newStudents.length === 0) {
        setImportMessage({
          type: 'error',
          text:
            skippedLocked > 0
              ? 'Các lớp đích trong file đều đang bị khóa sổ. Vui lòng mở khóa trước khi nhập.'
              : 'Không tìm thấy dòng học sinh hợp lệ (cần có cột "Họ và tên").',
        });
        return;
      }

      bulkAddStudents(newStudents);
      setImportMessage({
        type: 'success',
        text: `Đã nhập thành công ${newStudents.length} học sinh!${
          skippedLocked > 0 ? ` (Bỏ qua ${skippedLocked} HS thuộc lớp đang khóa)` : ''
        }`,
      });
      setTimeout(() => {
        setIsImportOpen(false);
        setImportMessage(null);
      }, 1500);
    } catch {
      setImportMessage({ type: 'error', text: 'Lỗi đọc file Excel. Vui lòng kiểm tra đúng định dạng mẫu.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExport = () => {
    const exportData = filteredStudents.map((s, idx) => {
      const linked = getLinkedAccount(s.id);
      return {
        STT: idx + 1,
        'Mã học sinh': s.studentCode,
        'Họ và tên': s.fullName,
        'Lớp': s.className,
        'Tên đăng nhập': linked?.username || 'Chưa cấp',
        'Mật khẩu': linked ? (linked.password ?? '123456') : '',
        'Trạng thái tài khoản': linked
          ? linked.status === 'active'
            ? 'Đang hoạt động'
            : 'Đang khóa'
          : 'Chưa cấp',
        'Giới tính': s.gender,
        'Ngày sinh': s.dateOfBirth,
        Email: s.email,
        'Số điện thoại': s.phone,
        'Điện thoại phụ huynh': s.parentPhone || '',
        'Địa chỉ': s.address || '',
        'Số bài thi đã làm': s.examCount,
        'Tổng điểm thi': s.totalPoints,
        'Trạng thái': s.status === 'active' ? 'Đang học' : s.status === 'graduated' ? 'Đã tốt nghiệp' : 'Tạm khóa',
      };
    });

    exportToExcel(exportData, `Danh_Sach_Hoc_Sinh_Tai_Khoan_${new Date().toISOString().slice(0, 10)}`);
  };

  const scopeStudentsPreview = getBulkScopeStudents();

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-indigo-600" />
            Quản lý Hồ sơ &amp; Tài khoản Học sinh ({students.length} HS · {provisionedCount} đã cấp TK)
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Quản lý hồ sơ, cấp mới, sửa và xóa tài khoản đăng nhập cùng mật khẩu cho từng học sinh hoặc hàng loạt
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleOpenBulkAccountModal(false)}
            className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <Key className="w-4 h-4" />
            <span>Cấp / Quản lý TK hàng loạt</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Xuất Excel (Kèm TK &amp; MK)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setImportMessage(null);
              setIsImportOpen(true);
            }}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            <span>Nhập Excel HS</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>Thêm học sinh</span>
          </button>
        </div>
      </div>

      {/* Inline status notice */}
      {accountNotice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs font-semibold border ${
            accountNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {accountNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{accountNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setAccountNotice(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter and Search */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo mã học sinh, họ tên, tên đăng nhập, email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
          >
            <option value="all">Tất cả lớp</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                Lớp {c.name}
              </option>
            ))}
          </select>

          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value as 'all' | 'provisioned' | 'unprovisioned')}
            className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
          >
            <option value="all">Tất cả tài khoản</option>
            <option value="provisioned">Đã cấp tài khoản</option>
            <option value="unprovisioned">Chưa cấp tài khoản</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang học</option>
            <option value="suspended">Tạm đình chỉ</option>
            <option value="graduated">Đã tốt nghiệp</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedStudentIds.length > 0 && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
            <Users className="w-4 h-4 text-indigo-600" />
            <span>Đang chọn {selectedStudentIds.length} học sinh</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedStudentIds([]);
                setConfirmBulkDelete(false);
                setConfirmBulkDeleteAccounts(false);
              }}
              className="px-3 py-1.5 bg-white text-slate-600 hover:bg-slate-100 rounded-lg text-xs font-semibold border border-slate-200 transition-colors cursor-pointer"
            >
              Bỏ chọn
            </button>

            <button
              type="button"
              onClick={() => handleOpenBulkAccountModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              <Key className="w-3.5 h-3.5" />
              <span>Cấp / Sửa TK &amp; MK ({selectedStudentIds.length})</span>
            </button>

            {!confirmBulkDeleteAccounts ? (
              <button
                type="button"
                onClick={() => setConfirmBulkDeleteAccounts(true)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                <Key className="w-3.5 h-3.5" />
                <span>Xóa TK đăng nhập</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-rose-300">
                <span className="text-[11px] font-bold text-rose-800">Xóa tài khoản?</span>
                <button
                  type="button"
                  onClick={() => {
                    const removed = bulkDeleteStudentAccounts(selectedStudentIds);
                    setConfirmBulkDeleteAccounts(false);
                    setAccountNotice({
                      type: 'success',
                      text: `Đã xóa ${removed} tài khoản đăng nhập của các học sinh đã chọn.`,
                    });
                  }}
                  className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  Xóa TK
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDeleteAccounts(false)}
                  className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setBulkEditError('');
                setIsBulkEditOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Chuyển lớp / Trạng thái</span>
            </button>

            {!confirmBulkDelete ? (
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(true)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa HS ({selectedStudentIds.length})</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-rose-100 px-2.5 py-1 rounded-lg border border-rose-300">
                <span className="text-[11px] font-bold text-rose-800">Xóa hồ sơ HS?</span>
                <button
                  type="button"
                  onClick={() => {
                    bulkDeleteStudents(selectedStudentIds);
                    setSelectedStudentIds([]);
                    setConfirmBulkDelete(false);
                  }}
                  className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  Xóa ngay
                </button>
                <button
                  type="button"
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

      {/* Students Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={filteredStudents.length > 0 && selectedStudentIds.length === filteredStudents.length}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedStudentIds(filteredStudents.map((s) => s.id));
                      } else {
                        setSelectedStudentIds([]);
                      }
                    }}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-4">Mã HS &amp; Họ tên</th>
                <th className="py-3.5 px-4">Lớp</th>
                <th className="py-3.5 px-4">Tài khoản &amp; Mật khẩu</th>
                <th className="py-3.5 px-4">Liên hệ</th>
                <th className="py-3.5 px-4 text-center">Bài thi / Điểm</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.map((s) => {
                const linkedAcc = getLinkedAccount(s.id);
                const isRevealed = Boolean(revealedPasswordIds[s.id]);
                const displayedPassword = linkedAcc ? (linkedAcc.password ?? '123456') : '';

                return (
                  <tr
                    key={s.id}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      selectedStudentIds.includes(s.id) ? 'bg-indigo-50/40' : ''
                    }`}
                  >
                    <td className="py-3.5 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(s.id)}
                        onChange={() => {
                          setSelectedStudentIds((prev) =>
                            prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          );
                        }}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-xs border border-emerald-100 shrink-0">
                          {s.fullName.slice(-1)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{s.fullName}</div>
                          <div className="text-xs font-mono font-medium text-indigo-600 tabular-nums">
                            {s.studentCode} · {s.gender}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700 whitespace-nowrap">{s.className}</td>
                    <td className="py-3.5 px-4">
                      {linkedAcc ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-slate-800">
                              @{linkedAcc.username}
                            </span>
                            {linkedAcc.status === 'locked' && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600">
                                <Lock className="w-3 h-3" />
                                Khóa
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-mono text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded tabular-nums">
                              {isRevealed ? displayedPassword : '••••••••'}
                            </span>
                            <button
                              type="button"
                              title={isRevealed ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                              onClick={() => toggleRevealPassword(s.id)}
                              className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                            >
                              {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              title="Sửa / Đặt lại mật khẩu hoặc xóa tài khoản"
                              onClick={() => handleOpenAccountModal(s)}
                              className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                            >
                              Sửa TK
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-400">Chưa cấp TK</span>
                          <button
                            type="button"
                            onClick={() => handleOpenAccountModal(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <Key className="w-3 h-3" />
                            <span>Cấp TK</span>
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[180px]">{s.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-400 mt-0.5 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{s.phone}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center tabular-nums">
                      <div className="font-bold text-slate-800">{s.totalPoints} đ</div>
                      <div className="text-xs text-slate-400">{s.examCount} bài thi</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {s.status === 'active' ? (
                        <span className="text-xs font-semibold text-emerald-700">Đang học</span>
                      ) : s.status === 'graduated' ? (
                        <span className="text-xs font-semibold text-sky-700">Tốt nghiệp</span>
                      ) : (
                        <span className="text-xs font-semibold text-rose-700">Đình chỉ</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title={linkedAcc ? 'Sửa tài khoản & mật khẩu' : 'Cấp tài khoản & mật khẩu'}
                          onClick={() => handleOpenAccountModal(s)}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            linkedAcc
                              ? 'text-amber-600 hover:bg-amber-50'
                              : 'text-slate-500 hover:text-amber-600 hover:bg-amber-50'
                          }`}
                        >
                          <Key className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Chỉnh sửa hồ sơ"
                          onClick={() => handleOpenEdit(s)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {confirmDeleteStudentId === s.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteStudent(s.id);
                                setConfirmDeleteStudentId(null);
                              }}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStudentId(null)}
                              className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            title="Xóa học sinh"
                            onClick={() => setConfirmDeleteStudentId(s.id)}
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

              {filteredStudents.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                    Không tìm thấy học sinh nào khớp với bộ lọc hiện tại.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Single Student Account & Password (Cấp / Sửa / Xóa tài khoản từng học sinh) */}
      {accountModalStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
          onClick={() => setAccountModalStudent(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Key className="w-4 h-4 text-amber-600" />
                  <span>
                    {getLinkedAccount(accountModalStudent.id)
                      ? 'Chỉnh sửa Tài khoản & Mật khẩu'
                      : 'Cấp Tài khoản & Mật khẩu Học sinh'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {accountModalStudent.fullName} · {accountModalStudent.studentCode} · Lớp {accountModalStudent.className}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccountModalStudent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {accountFormError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{accountFormError}</span>
              </div>
            )}

            <form onSubmit={handleSaveSingleAccount} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên đăng nhập *
                </label>
                <input
                  type="text"
                  required
                  value={accountForm.username}
                  onChange={(e) => setAccountForm((p) => ({ ...p, username: e.target.value }))}
                  placeholder="Ví dụ: hs2026-001"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Mật khẩu đăng nhập *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAccountForm((p) => ({ ...p, password: generateRandomPassword(8) }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Tạo ngẫu nhiên</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showAccountModalPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={accountForm.password}
                    onChange={(e) => setAccountForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Tối thiểu 4 ký tự..."
                    className="w-full pl-3.5 pr-10 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccountModalPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showAccountModalPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Trạng thái tài khoản
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAccountForm((p) => ({ ...p, status: 'active' }))}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      accountForm.status === 'active'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Đang hoạt động</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountForm((p) => ({ ...p, status: 'locked' }))}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      accountForm.status === 'locked'
                        ? 'bg-rose-50 border-rose-400 text-rose-800'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Tạm khóa</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                {getLinkedAccount(accountModalStudent.id) ? (
                  !confirmDeleteSingleAccount ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSingleAccount(true)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa tài khoản</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleDeleteSingleAccount}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Xác nhận xóa TK
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSingleAccount(false)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  )
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAccountModalStudent(null)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs cursor-pointer"
                  >
                    {getLinkedAccount(accountModalStudent.id) ? 'Lưu tài khoản' : 'Cấp tài khoản'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Bulk Student Account Management (Cấp / Sửa / Xóa hàng loạt) */}
      {isBulkAccountOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
          onClick={() => setIsBulkAccountOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-5"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Key className="w-5 h-5 text-amber-600" />
                  <span>Cấp, Sửa &amp; Xóa Tài khoản Học sinh Hàng loạt</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tạo tài khoản và mật khẩu đồng loạt cho cả lớp hoặc danh sách học sinh đã chọn
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkAccountOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bulkAccountError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{bulkAccountError}</span>
              </div>
            )}

            {/* Mode Switch */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setBulkAccountAction('provision_update')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  bulkAccountAction === 'provision_update'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cấp mới / Cập nhật TK &amp; Mật khẩu
              </button>
              <button
                type="button"
                onClick={() => setBulkAccountAction('delete_accounts')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  bulkAccountAction === 'delete_accounts'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-rose-700'
                }`}
              >
                Xóa tài khoản hàng loạt
              </button>
            </div>

            <form onSubmit={handleBulkAccountSubmit} className="space-y-4">
              {/* Scope Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phạm vi áp dụng
                  </label>
                  <select
                    value={bulkAccountScope}
                    onChange={(e) => setBulkAccountScope(e.target.value as BulkAccountScope)}
                    className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                  >
                    {selectedStudentIds.length > 0 && (
                      <option value="selected">
                        Các học sinh đang tick chọn ({selectedStudentIds.length} HS)
                      </option>
                    )}
                    <option value="filtered_unprovisioned">
                      HS chưa có tài khoản theo bộ lọc ({unprovisionedFilteredCount} HS)
                    </option>
                    <option value="filtered_all">
                      Tất cả HS theo bộ lọc hiện tại ({filteredStudents.length} HS)
                    </option>
                    <option value="by_class">Theo lớp học cụ thể</option>
                  </select>
                </div>

                {bulkAccountScope === 'by_class' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Chọn lớp
                    </label>
                    <select
                      value={bulkAccountClassId}
                      onChange={(e) => setBulkAccountClassId(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Lớp {c.name} ({students.filter((s) => s.classId === c.id).length} HS)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex items-end">
                    <div className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 tabular-nums">
                      Số lượng trong phạm vi: <strong className="text-slate-900">{scopeStudentsPreview.length} học sinh</strong>
                    </div>
                  </div>
                )}
              </div>

              {bulkAccountAction === 'provision_update' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Quy tắc Tên đăng nhập
                      </label>
                      <select
                        value={bulkUsernameRule}
                        onChange={(e) => setBulkUsernameRule(e.target.value as BulkUsernameRule)}
                        className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="code_lower">Theo Mã học sinh (VD: hs2026-001)</option>
                        <option value="hs_prefix">Tiền tố hs_ + Mã học sinh</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Quy tắc Mật khẩu
                      </label>
                      <select
                        value={bulkPasswordRule}
                        onChange={(e) => setBulkPasswordRule(e.target.value as BulkPasswordRule)}
                        className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="random">Mật khẩu ngẫu nhiên riêng từng HS (8 ký tự)</option>
                        <option value="student_code">Trùng với Mã học sinh</option>
                        <option value="fixed">Đặt chung 1 mật khẩu khởi tạo</option>
                      </select>
                    </div>
                  </div>

                  {bulkPasswordRule === 'fixed' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mật khẩu dùng chung *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={4}
                        value={bulkFixedPassword}
                        onChange={(e) => setBulkFixedPassword(e.target.value)}
                        placeholder="Nhập mật khẩu khởi tạo (tối thiểu 4 ký tự)..."
                        className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Chế độ xử lý tài khoản đã có
                      </label>
                      <select
                        value={bulkOverwriteExisting ? 'overwrite' : 'skip'}
                        onChange={(e) => setBulkOverwriteExisting(e.target.value === 'overwrite')}
                        className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="skip">Chỉ cấp cho HS chưa có tài khoản</option>
                        <option value="overwrite">Cấp mới &amp; Ghi đè lại mật khẩu/TK đã có</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Trạng thái sau khi cấp
                      </label>
                      <select
                        value={bulkAccountStatus}
                        onChange={(e) => setBulkAccountStatus(e.target.value as 'active' | 'locked')}
                        className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="active">Đang hoạt động (Cho phép đăng nhập)</option>
                        <option value="locked">Tạm khóa</option>
                      </select>
                    </div>
                  </div>

                  {/* Preview */}
                  {scopeStudentsPreview.length > 0 && (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                        Xem trước mẫu ({Math.min(5, scopeStudentsPreview.length)}/{scopeStudentsPreview.length} học sinh)
                      </div>
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50/50 text-slate-500 border-b border-slate-100">
                          <tr>
                            <th className="py-2 px-3">Học sinh</th>
                            <th className="py-2 px-3">Tên ĐN dự kiến</th>
                            <th className="py-2 px-3">Mật khẩu dự kiến</th>
                            <th className="py-2 px-3">Trạng thái hiện tại</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {scopeStudentsPreview.slice(0, 5).map((s) => {
                            const hasAcc = Boolean(getLinkedAccount(s.id));
                            return (
                              <tr key={s.id}>
                                <td className="py-2 px-3 font-medium text-slate-800">
                                  {s.fullName} <span className="text-slate-400">({s.className})</span>
                                </td>
                                <td className="py-2 px-3 font-mono text-indigo-700">
                                  @{resolveBulkUsername(s)}
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-700">
                                  {bulkPasswordRule === 'random'
                                    ? 'Ngẫu nhiên (8 ký tự)'
                                    : bulkPasswordRule === 'student_code'
                                    ? s.studentCode
                                    : bulkFixedPassword}
                                </td>
                                <td className="py-2 px-3">
                                  {hasAcc ? (
                                    <span className="text-amber-700 font-semibold">
                                      {bulkOverwriteExisting ? 'Sẽ cập nhật' : 'Bỏ qua'}
                                    </span>
                                  ) : (
                                    <span className="text-emerald-700 font-semibold">Cấp mới</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1.5">
                  <div className="font-bold">
                    Cảnh báo xóa tài khoản đăng nhập hàng loạt
                  </div>
                  <p>
                    Hệ thống sẽ xóa tài khoản đăng nhập và mật khẩu của{' '}
                    <strong>
                      {scopeStudentsPreview.filter((s) => Boolean(getLinkedAccount(s.id))).length} học sinh
                    </strong>{' '}
                    đã có tài khoản trong phạm vi đã chọn. Hồ sơ học sinh, lớp học và điểm thi vẫn được giữ nguyên.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBulkAccountOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-xs font-bold text-white rounded-lg shadow-xs cursor-pointer ${
                    bulkAccountAction === 'delete_accounts'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {bulkAccountAction === 'delete_accounts'
                    ? 'Xác nhận xóa tài khoản hàng loạt'
                    : 'Thực hiện cấp / cập nhật hàng loạt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Add/Edit Student */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-indigo-600" />
              {editingStudent ? `Chỉnh sửa hồ sơ ${editingStudent.fullName}` : 'Thêm học sinh mới'}
            </h3>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitWithAccount} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Mã học sinh *
                    </label>
                    <button
                      type="button"
                      onClick={handleAutoGenerateCode}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-0.5 cursor-pointer"
                      title="Tạo mã học sinh duy nhất tự động"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Tạo mã mới</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="ví dụ: HS2026-001"
                    value={formData.studentCode}
                    onChange={(e) => {
                      const nextCode = e.target.value.toUpperCase();
                      setFormData((prev) => ({
                        ...prev,
                        studentCode: nextCode,
                        accountUsername: !editingStudent ? nextCode.toLowerCase() : prev.accountUsername,
                      }));
                    }}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono font-semibold"
                  />
                  {formData.studentCode.trim() && (
                    <div className="mt-1">
                      {isStudentCodeUnique(formData.studentCode, editingStudent?.id) ? (
                        <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Mã hợp lệ &amp; duy nhất
                        </span>
                      ) : (
                        <span className="text-[10px] text-rose-600 font-semibold flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          Mã đã tồn tại trong hệ thống!
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Lớp học *
                  </label>
                  <select
                    value={formData.classId}
                    onChange={(e) => setFormData({ ...formData, classId: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Khối {c.grade}) {c.isLocked ? '• [Đã khóa sổ]' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  placeholder="ví dụ: Nguyễn Tuấn Anh"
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
                    <option value="Nam">Nam</option>
                    <option value="Nữ">Nữ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Ngày sinh
                  </label>
                  <input
                    type="date"
                    value={formData.dateOfBirth}
                    onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    placeholder="email@tdc3htp.edu.vn"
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
                    placeholder="0356..."
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Điện thoại phụ huynh
                  </label>
                  <input
                    type="tel"
                    placeholder="0912..."
                    value={formData.parentPhone}
                    onChange={(e) => setFormData({ ...formData, parentPhone: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value as 'active' | 'suspended' | 'graduated' })
                    }
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="active">Đang học</option>
                    <option value="suspended">Tạm đình chỉ</option>
                    <option value="graduated">Đã tốt nghiệp</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Địa chỉ thường trú
                </label>
                <input
                  type="text"
                  placeholder="Số nhà, đường, quận/huyện..."
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              {/* Optional instant account creation for new student */}
              {!editingStudent && (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.createAccount}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, createAccount: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Cấp luôn tài khoản &amp; mật khẩu đăng nhập cho học sinh này</span>
                  </label>

                  {formData.createAccount && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Tên đăng nhập
                        </label>
                        <input
                          type="text"
                          value={formData.accountUsername}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, accountUsername: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-semibold text-slate-600">
                            Mật khẩu
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                accountPassword: generateRandomPassword(8),
                              }))
                            }
                            className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
                          >
                            Ngẫu nhiên
                          </button>
                        </div>
                        <input
                          type="text"
                          value={formData.accountPassword}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, accountPassword: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>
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
                  {editingStudent ? 'Lưu thay đổi' : 'Thêm học sinh'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Bulk Edit Students */}
      {isBulkEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-800">
                Chỉnh sửa hàng loạt ({selectedStudentIds.length} học sinh)
              </h3>
              <button
                type="button"
                onClick={() => setIsBulkEditOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bulkEditError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{bulkEditError}</span>
              </div>
            )}

            <form onSubmit={handleBulkEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Chuyển hàng loạt sang lớp
                </label>
                <select
                  value={bulkEditForm.classId}
                  onChange={(e) => setBulkEditForm({ ...bulkEditForm, classId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="keep">-- Giữ nguyên lớp hiện tại --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Lớp {c.name} (Khối {c.grade}) {c.isLocked ? '• [Đã khóa]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Cập nhật trạng thái học tập
                </label>
                <select
                  value={bulkEditForm.status}
                  onChange={(e) => setBulkEditForm({ ...bulkEditForm, status: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="keep">-- Giữ nguyên trạng thái --</option>
                  <option value="active">Đang học</option>
                  <option value="suspended">Tạm đình chỉ</option>
                  <option value="graduated">Đã tốt nghiệp</option>
                </select>
              </div>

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

      {/* Modal Excel Import Students */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Upload className="w-5 h-5 text-emerald-600" />
                Nhập Danh Sách Học Sinh Từ Excel
              </h3>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Nhập hàng loạt hồ sơ học sinh từ Excel (.xlsx). Hệ thống tự động kiểm tra mã học sinh duy nhất và bỏ qua lớp đã khóa sổ.
            </p>

            <button
              type="button"
              onClick={() => downloadStudentTemplate()}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Tải File Excel Mẫu Danh Sách Học Sinh</span>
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
