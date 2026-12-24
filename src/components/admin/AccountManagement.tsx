import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { User, UserRole, UserPermissions } from '../../types';
import {
  buildDefaultPermissions,
  mergePermissionsWithDefaults,
} from '../../firebase/firestoreService';
import {
  Shield,
  UserPlus,
  Key,
  Lock,
  Unlock,
  Trash2,
  Edit2,
  CheckCircle2,
  Search,
  Filter,
  CheckSquare,
  AlertTriangle,
  X,
  MailCheck,
  Clock,
  RefreshCw,
  UserCheck,
  UserX,
  Crown,
} from 'lucide-react';

export const AccountManagement: React.FC = () => {
  const {
    users,
    addUser,
    updateUser,
    deleteUser,
    bulkDeleteUsers,
    toggleUserStatus,
    updateUserPermissions,
    approveTeacherAccount,
    rejectTeacherAccount,
    refreshEmailAccountsFromCloud,
    currentUser,
    isSuperAdminUser,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [selectedUserForPerms, setSelectedUserForPerms] = useState<User | null>(null);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [formError, setFormError] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isRefreshingCloud, setIsRefreshingCloud] = useState(false);

  useEffect(() => {
    void refreshEmailAccountsFromCloud();
  }, []);

  // New user form state
  const [newUser, setNewUser] = useState({
    username: '',
    password: '',
    fullName: '',
    email: '',
    phone: '',
    role: 'teacher' as UserRole,
  });

  // Edit user form state
  const [editFormData, setEditFormData] = useState({
    username: '',
    password: '',
    fullName: '',
    email: '',
    phone: '',
    role: 'teacher' as UserRole,
    status: 'active' as 'active' | 'locked',
  });

  const pendingTeacherUsers = users.filter((u) => u.approvalStatus === 'pending_approval');

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole =
      roleFilter === 'all'
        ? true
        : roleFilter === 'pending_approval'
        ? u.approvalStatus === 'pending_approval'
        : roleFilter === 'unverified_email'
        ? (u.role === 'teacher' || u.role === 'admin') && !u.emailVerified
        : u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  // Non-super-admin selectable users
  const selectableFilteredUsers = filteredUsers.filter(
    (u) => u.username !== 'admin' && u.role !== 'super_admin' && !u.isSuperAdmin
  );
  const isAllSelected =
    selectableFilteredUsers.length > 0 &&
    selectableFilteredUsers.every((u) => selectedUserIds.includes(u.id));

  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(selectableFilteredUsers.map((u) => u.id));
    }
  };

  const handleToggleSelectUser = (userId: string) => {
    if (selectedUserIds.includes(userId)) {
      setSelectedUserIds(selectedUserIds.filter((id) => id !== userId));
    } else {
      setSelectedUserIds([...selectedUserIds, userId]);
    }
  };

  const handleConfirmBulkDelete = () => {
    if (selectedUserIds.length === 0) return;
    const count = selectedUserIds.length;
    bulkDeleteUsers(selectedUserIds);
    setSelectedUserIds([]);
    setConfirmBulkDelete(false);
    setStatusNotice(`Đã xóa vĩnh viễn ${count} tài khoản đã chọn.`);
  };

  const handleSyncCloudRequests = async () => {
    setIsRefreshingCloud(true);
    await refreshEmailAccountsFromCloud();
    setIsRefreshingCloud(false);
    setStatusNotice('Đã đồng bộ danh sách đăng ký & trạng thái xác thực Email từ Firebase.');
  };

  const handleOpenEdit = (user: User) => {
    setFormError('');
    setEditingUser(user);
    setEditFormData({
      username: user.username,
      password: user.password || (user.role === 'student' || user.role === 'proctor' ? '123456' : ''),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
      status: user.status,
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!editingUser) return;
    if (!editFormData.username.trim() || !editFormData.fullName.trim() || !editFormData.email.trim()) {
      setFormError('Vui lòng điền đủ thông tin bắt buộc.');
      return;
    }

    const usesPassword = editFormData.role === 'student' || editFormData.role === 'proctor';
    if (usesPassword && editFormData.password.trim().length < 4) {
      setFormError('Mật khẩu tài khoản học sinh / giám thị phải có ít nhất 4 ký tự.');
      return;
    }

    updateUser(editingUser.id, {
      username: editFormData.username.trim(),
      ...(usesPassword ? { password: editFormData.password.trim() } : {}),
      fullName: editFormData.fullName.trim(),
      email: editFormData.email.trim(),
      phone: editFormData.phone.trim(),
      role: editFormData.role,
      status: editFormData.status,
    });

    setEditingUser(null);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!newUser.username.trim() || !newUser.fullName.trim()) {
      setFormError('Vui lòng điền đủ Tên đăng nhập và Họ tên.');
      return;
    }

    const requiresEmailVerify = newUser.role === 'teacher' || newUser.role === 'admin';
    const cleanEmail = (
      newUser.email.trim() || (!requiresEmailVerify ? `${newUser.username.trim().toLowerCase()}@student.local` : '')
    ).toLowerCase();

    if (requiresEmailVerify && !cleanEmail.includes('@')) {
      setFormError('Vui lòng nhập địa chỉ Email hợp lệ.');
      return;
    }
    if (!requiresEmailVerify && newUser.password.trim().length < 4) {
      setFormError('Mật khẩu tài khoản phải có ít nhất 4 ký tự.');
      return;
    }
    if (requiresEmailVerify && users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      setFormError(`Email ${cleanEmail} đã tồn tại trong danh sách tài khoản.`);
      return;
    }
    if (users.some((u) => u.username.toLowerCase() === newUser.username.trim().toLowerCase())) {
      setFormError(`Tên đăng nhập @${newUser.username.trim()} đã tồn tại.`);
      return;
    }

    const defaultPerms: UserPermissions = buildDefaultPermissions(newUser.role);

    addUser({
      username: newUser.username.trim(),
      ...(requiresEmailVerify ? {} : { password: newUser.password.trim() }),
      fullName: newUser.fullName.trim(),
      email: cleanEmail,
      phone: newUser.phone.trim(),
      role: newUser.role,
      isSuperAdmin: newUser.role === 'super_admin',
      status: 'active',
      approvalStatus: 'approved',
      registrationSource: 'admin_created',
      emailVerified: !requiresEmailVerify,
      permissions: defaultPerms,
    });

    setStatusNotice(
      requiresEmailVerify
        ? `Đã cấp trước tài khoản cho ${cleanEmail}. Giáo viên/Quản trị viên này cần xác thực Google Email khi đăng nhập lần đầu.`
        : `Đã tạo tài khoản @${newUser.username.trim()} kèm mật khẩu thành công.`
    );
    setIsCreateOpen(false);
    setNewUser({ username: '', password: '', fullName: '', email: '', phone: '', role: 'teacher' });
  };

  const roleBadge = (role: UserRole) => {
    switch (role) {
      case 'super_admin':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-900 border border-amber-300">👑 Super Admin</span>;
      case 'admin':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800 border border-red-200">🛡️ Quản trị viên</span>;
      case 'teacher':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">🎓 Giáo viên</span>;
      case 'proctor':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-sky-100 text-sky-800 border border-sky-200">👁️ Giám thị</span>;
      case 'student':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">🎒 Học sinh</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top action bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-600" />
            Quản lý Tài khoản & Phân quyền Hệ thống
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {isSuperAdminUser
              ? 'Super Admin trực tiếp cấp và điều chỉnh mọi phân quyền trên tất cả 16 chức năng của hệ thống'
              : 'Quản lý tài khoản người dùng (Chỉ Super Admin mới có quyền phân quyền chi tiết)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncCloudRequests}
            disabled={isRefreshingCloud}
            className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshingCloud ? 'animate-spin' : ''}`} />
            <span>Tải yêu cầu từ Firebase</span>
          </button>

          <button
            onClick={() => {
              setFormError('');
              setIsCreateOpen(true);
            }}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold transition-all shadow-xs cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Cấp tài khoản trước
          </button>
        </div>
      </div>

      {/* Inline Status Notice */}
      {statusNotice && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="p-1 rounded-lg hover:bg-emerald-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Teacher Approval Queue */}
      {pendingTeacherUsers.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-extrabold text-amber-950">
                Yêu Cầu Đăng Ký Giáo Viên Chờ Chấp Thuận ({pendingTeacherUsers.length})
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-amber-800">
              Email đã được xác minh qua Google Auth • Cần Admin / Super Admin duyệt kích hoạt
            </span>
          </div>

          <div className="space-y-2">
            {pendingTeacherUsers.map((pending) => (
              <div
                key={pending.id}
                className="bg-white rounded-xl border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{pending.fullName}</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <MailCheck className="w-3 h-3" />
                      Đã xác thực Google Email
                    </span>
                    {pending.subject && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Môn: {pending.subject}
                      </span>
                    )}
                    {pending.homeroomClassName && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                        GVCN: {pending.homeroomClassName}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">
                    Email: <strong className="font-mono text-indigo-700">{pending.email}</strong>
                    {pending.phone ? ` • SĐT: ${pending.phone}` : ''} • Gửi lúc: {pending.verifiedAt || pending.createdAt}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await approveTeacherAccount(pending.id);
                      setStatusNotice(`Đã chấp thuận & kích hoạt tài khoản Giáo viên ${pending.fullName} (${pending.email}).`);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Chấp thuận</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await rejectTeacherAccount(pending.id);
                      setStatusNotice(`Đã từ chối yêu cầu đăng ký Giáo viên của ${pending.email}.`);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200 cursor-pointer"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Từ chối</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm theo tên đăng nhập, họ tên, email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          >
            <option value="all">Tất cả vai trò</option>
            <option value="pending_approval">⏳ Chờ duyệt ({pendingTeacherUsers.length})</option>
            <option value="unverified_email">⚠️ Chưa xác thực Email</option>
            <option value="super_admin">Super Admin (Tối cao)</option>
            <option value="admin">Quản trị viên (Admin)</option>
            <option value="teacher">Giáo viên</option>
            <option value="proctor">Cán bộ giám thị</option>
            <option value="student">Học sinh</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Bar when users are selected */}
      {selectedUserIds.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
            <CheckSquare className="w-4 h-4 text-rose-600" />
            <span>Đã chọn {selectedUserIds.length} tài khoản</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSelectedUserIds([]);
                setConfirmBulkDelete(false);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-white border border-slate-200 transition-colors cursor-pointer"
            >
              Hủy chọn
            </button>
            {confirmBulkDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleConfirmBulkDelete}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
                >
                  Xác nhận xóa {selectedUserIds.length} tài khoản
                </button>
                <button
                  onClick={() => setConfirmBulkDelete(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmBulkDelete(true)}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa {selectedUserIds.length} tài khoản đã chọn
              </button>
            )}
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs uppercase font-semibold text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={handleSelectAll}
                    title="Chọn tất cả tài khoản"
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-4">Tài khoản & Họ tên</th>
                <th className="py-3.5 px-4">Email / Điện thoại</th>
                <th className="py-3.5 px-4">Vai trò</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4">Đăng nhập gần nhất</th>
                <th className="py-3.5 px-4 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const isSelected = selectedUserIds.includes(u.id);
                const isPrimaryAdmin = u.username === 'admin' || u.role === 'super_admin' || !!u.isSuperAdmin;

                return (
                  <tr
                    key={u.id}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      isSelected ? 'bg-indigo-50/30' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4 text-center">
                      {!isPrimaryAdmin ? (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectUser(u.id)}
                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                      ) : (
                        <span className="text-[10px] text-slate-400 font-bold" title="Tài khoản Quản trị gốc không thể chọn xóa">
                          🔒
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-sm border border-indigo-100">
                          {u.fullName.charAt(0)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-800">{u.fullName}</div>
                          <div className="text-xs text-slate-400 font-mono">@{u.username}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-700 font-medium">{u.email}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {(u.role === 'super_admin' || u.role === 'admin' || u.role === 'teacher') && (
                          u.emailVerified ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <MailCheck className="w-3 h-3" />
                              Email đã xác thực
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <Clock className="w-3 h-3" />
                              Chờ xác thực Email
                            </span>
                          )
                        )}
                        <span className="text-[11px] text-slate-400">{u.phone || ''}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {(() => {
                        const effectivePerms = mergePermissionsWithDefaults(u.role, u.permissions);
                        const permKeys = Object.keys(effectivePerms) as Array<keyof UserPermissions>;
                        const activePermCount = permKeys.filter((pk) => effectivePerms[pk]).length;
                        return (
                          <div className="flex flex-col items-start gap-1">
                            {roleBadge(u.role)}
                            <span className="text-[10px] font-semibold text-slate-500 px-1.5">
                              {isPrimaryAdmin
                                ? `Toàn quyền (${permKeys.length}/${permKeys.length})`
                                : `${activePermCount}/${permKeys.length} quyền chức năng`}
                            </span>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3.5 px-4">
                      {u.approvalStatus === 'pending_approval' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300">
                          <Clock className="w-3 h-3" />
                          Chờ duyệt
                        </span>
                      ) : u.approvalStatus === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          Đã từ chối
                        </span>
                      ) : u.status === 'active' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          Đang hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                          Đang bị khóa
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">{u.lastLogin || 'Chưa đăng nhập'}</td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {u.approvalStatus === 'pending_approval' && (
                          <button
                            type="button"
                            title="Chấp thuận tài khoản Giáo viên"
                            onClick={async () => {
                              await approveTeacherAccount(u.id);
                              setStatusNotice(`Đã chấp thuận Giáo viên ${u.fullName} (${u.email}).`);
                            }}
                            className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Duyệt
                          </button>
                        )}
                        {/* Edit Account button */}
                        {(!isPrimaryAdmin || isSuperAdminUser) && (isSuperAdminUser || u.role !== 'admin') && (
                          <button
                            title="Chỉnh sửa tài khoản"
                            onClick={() => handleOpenEdit(u)}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {/* Permissions button — Strictly Super Admin */}
                        {isSuperAdminUser && (
                          <button
                            title={
                              isPrimaryAdmin
                                ? 'Xem toàn quyền Super Admin'
                                : 'Super Admin: Phân quyền chi tiết mọi chức năng'
                            }
                            onClick={() =>
                              setSelectedUserForPerms({
                                ...u,
                                permissions: mergePermissionsWithDefaults(u.role, u.permissions),
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              isPrimaryAdmin
                                ? 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                                : 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100'
                            }`}
                          >
                            <Key className="w-3.5 h-3.5" />
                            <span>Phân quyền</span>
                          </button>
                        )}
                        {/* Lock/Unlock */}
                        {!isPrimaryAdmin && (
                          <button
                            title={u.status === 'active' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                            onClick={() => toggleUserStatus(u.id)}
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              u.status === 'active'
                                ? 'text-slate-600 hover:text-amber-600 hover:bg-amber-50'
                                : 'text-amber-600 hover:text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            {u.status === 'active' ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                          </button>
                        )}
                        {/* Delete Single Account */}
                        {!isPrimaryAdmin && (
                          confirmDeleteId === u.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteUser(u.id);
                                  setConfirmDeleteId(null);
                                  setStatusNotice(`Đã xóa tài khoản ${u.email}.`);
                                }}
                                className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Xóa
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              title="Xóa tài khoản"
                              onClick={() => setConfirmDeleteId(u.id)}
                              className="p-1.5 rounded-lg text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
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

      {/* Modal: Edit User (Chỉnh sửa tài khoản) */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-indigo-600" />
                Chỉnh sửa tài khoản người dùng
              </h3>
              <button
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Tên đăng nhập *
                </label>
                <input
                  type="text"
                  required
                  value={editFormData.username}
                  onChange={(e) => setEditFormData({ ...editFormData, username: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  value={editFormData.fullName}
                  onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={editFormData.email}
                    onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    value={editFormData.phone}
                    onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Vai trò hệ thống *
                  </label>
                  <select
                    value={editFormData.role}
                    disabled={editingUser.role === 'super_admin' || editingUser.username === 'admin'}
                    onChange={(e) => setEditFormData({ ...editFormData, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:bg-slate-100"
                  >
                    <option value="super_admin">Super Admin (Tối cao)</option>
                    <option value="admin">Quản trị viên (Admin)</option>
                    <option value="teacher">Giáo viên</option>
                    <option value="proctor">Cán bộ giám thị</option>
                    <option value="student">Học sinh</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Trạng thái hoạt động
                  </label>
                  <select
                    value={editFormData.status}
                    onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value as 'active' | 'locked' })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  >
                    <option value="active">Đang hoạt động</option>
                    <option value="locked">Bị khóa</option>
                  </select>
                </div>
              </div>

              {(editFormData.role === 'student' || editFormData.role === 'proctor') && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Mật khẩu đăng nhập *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={editFormData.password}
                    onChange={(e) => setEditFormData({ ...editFormData, password: e.target.value })}
                    placeholder="Nhập mật khẩu mới (tối thiểu 4 ký tự)..."
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs cursor-pointer"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create User */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-indigo-600" />
              Thêm tài khoản người dùng mới
            </h3>
            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Tên đăng nhập *
                </label>
                <input
                  type="text"
                  required
                  placeholder="ví dụ: gv_nguyenvana"
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  placeholder="ví dụ: Nguyễn Văn An"
                  value={newUser.fullName}
                  onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Email {(newUser.role === 'teacher' || newUser.role === 'admin') ? '*' : ''}
                  </label>
                  <input
                    type="email"
                    required={newUser.role === 'teacher' || newUser.role === 'admin'}
                    placeholder="email@tdc3htp.edu.vn"
                    value={newUser.email}
                    onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    placeholder="0912..."
                    value={newUser.phone}
                    onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Vai trò hệ thống *
                </label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  <option value="teacher">Giáo viên</option>
                  <option value="proctor">Cán bộ coi thi (Giám thị)</option>
                  <option value="student">Học sinh</option>
                  {isSuperAdminUser && <option value="admin">Quản trị viên (Admin)</option>}
                </select>
              </div>

              {(newUser.role === 'student' || newUser.role === 'proctor') && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Mật khẩu đăng nhập *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    placeholder="Nhập mật khẩu (tối thiểu 4 ký tự)..."
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              )}

              {(newUser.role === 'teacher' || newUser.role === 'admin') && (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-800">
                  <strong>Quy tắc bảo mật Email:</strong> Tài khoản được cấp trước sẽ mang trạng thái <em>Đã duyệt</em>, nhưng người dùng bắt buộc phải đăng nhập đúng địa chỉ Email Google này để xác thực chính chủ.
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs cursor-pointer"
                >
                  Tạo tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Permission Management (Super Admin full control over all 16 system functions) */}
      {selectedUserForPerms && isSuperAdminUser && (() => {
        const isTargetSuperAdmin =
          selectedUserForPerms.role === 'super_admin' ||
          selectedUserForPerms.username === 'admin' ||
          Boolean(selectedUserForPerms.isSuperAdmin);

        const permissionGroups: Array<{
          groupTitle: string;
          items: Array<{ key: keyof UserPermissions; label: string; desc: string }>;
        }> = [
          {
            groupTitle: '1. Quản trị Tổ chức, Tài khoản & Danh mục',
            items: [
              { key: 'canManageUsers', label: 'Quản lý Tài khoản & Người dùng', desc: 'Tạo, duyệt, sửa, khóa và xóa tài khoản' },
              { key: 'canManageAcademicYears', label: 'Quản lý Năm học & Học kỳ', desc: 'Thêm, kích hoạt và cấu hình học kỳ' },
              { key: 'canManageClasses', label: 'Quản lý Danh sách Lớp (Khóa/Mở)', desc: 'Tạo lớp, gán GVCN, khóa/mở sĩ số lớp' },
              { key: 'canManageStudents', label: 'Quản lý Học sinh & Mã duy nhất', desc: 'Thêm, sửa, xóa và nhập hàng loạt học sinh' },
              { key: 'canManageTeachers', label: 'Quản lý Giáo viên', desc: 'Thêm, sửa, xóa hồ sơ giáo viên bộ môn' },
              { key: 'canManageSubjects', label: 'Quản lý Môn học', desc: 'Thêm, sửa, xóa danh mục môn học hệ thống' },
            ],
          },
          {
            groupTitle: '2. Học liệu, Ngân hàng Câu hỏi, Đề thi & Giám thị',
            items: [
              { key: 'canManageStudyTopics', label: 'Quản lý Chuyên đề & Học liệu', desc: 'Tạo chuyên đề, thêm/sửa/xóa YouTube, Website / Tài liệu' },
              { key: 'canManageQuestionBank', label: 'Quản lý Ngân hàng Câu hỏi', desc: 'Tạo, biên tập, nhập câu hỏi từ Excel' },
              { key: 'canCreateExams', label: 'Quản lý Đề thi & Cuộc thi', desc: 'Lập lịch thi, cấu hình chống gian lận' },
              { key: 'canProctorExams', label: 'Theo dõi Trực tiếp & Giám thị (Live)', desc: 'Truy cập phòng giám thị, cảnh báo và xử lý vi phạm' },
            ],
          },
          {
            groupTitle: '3. Báo cáo, Xếp hạng, Dữ liệu & Kết nối Hệ thống',
            items: [
              { key: 'canViewReports', label: 'Kết quả, Xếp hạng & Khóa kết quả', desc: 'Xem phổ điểm, xếp hạng thi đua, công bố kết quả' },
              { key: 'canExportData', label: 'Xuất dữ liệu Excel', desc: 'Tải báo cáo kết quả thi, danh sách lớp/học sinh' },
              { key: 'canImportData', label: 'Nhập dữ liệu Excel hàng loạt', desc: 'Sử dụng phân hệ nhập dữ liệu Excel chuẩn hóa' },
              { key: 'canBackupRestore', label: 'Sao lưu & Khôi phục dữ liệu', desc: 'Đồng bộ Firestore, xuất/nhập bản sao lưu JSON' },
              { key: 'canViewAuditLogs', label: 'Xem Lịch sử thao tác (Audit Logs)', desc: 'Theo dõi toàn bộ nhật ký hoạt động hệ thống' },
              { key: 'canManageMoodle', label: 'Kết nối & Đồng bộ Moodle LMS', desc: 'Cấu hình API và đồng bộ khóa học từ Moodle' },
            ],
          },
        ];

        const allKeys = permissionGroups.flatMap((g) => g.items.map((i) => i.key));
        const activeCount = allKeys.filter((k) => selectedUserForPerms.permissions[k]).length;

        const setAllPerms = (value: boolean) => {
          if (isTargetSuperAdmin) return;
          const next = { ...selectedUserForPerms.permissions };
          allKeys.forEach((k) => {
            next[k] = value;
          });
          setSelectedUserForPerms({ ...selectedUserForPerms, permissions: next });
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-100 max-h-[90vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 mb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <Key className="w-5 h-5 text-indigo-600" />
                    Super Admin • Phân quyền mọi chức năng ({activeCount}/{allKeys.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tài khoản: <span className="font-semibold text-slate-700">{selectedUserForPerms.fullName}</span> (@{selectedUserForPerms.username} • {selectedUserForPerms.email})
                  </p>
                </div>
                {roleBadge(selectedUserForPerms.role)}
              </div>

              {isTargetSuperAdmin ? (
                <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2.5">
                  <Crown className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Tài khoản <strong>Super Admin</strong> mặc định sở hữu toàn bộ 16/16 quyền hạn trên tất cả chức năng và không thể bị thu hồi quyền.
                  </span>
                </div>
              ) : (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-xs font-semibold text-slate-600">
                    Thao tác nhanh phân quyền:
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAllPerms(true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Cấp toàn bộ (16/16)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedUserForPerms({
                          ...selectedUserForPerms,
                          permissions: buildDefaultPermissions(selectedUserForPerms.role),
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-xs font-bold cursor-pointer"
                    >
                      Mặc định theo vai trò
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllPerms(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Thu hồi tất cả
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-5">
                {permissionGroups.map((group) => (
                  <div key={group.groupTitle} className="space-y-2.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 bg-indigo-50/70 px-3 py-1.5 rounded-lg border border-indigo-100">
                      {group.groupTitle}
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {group.items.map(({ key, label, desc }) => {
                        const isChecked = isTargetSuperAdmin || selectedUserForPerms.permissions[key];
                        return (
                          <div
                            key={key}
                            onClick={() => {
                              if (isTargetSuperAdmin) return;
                              const updated = {
                                ...selectedUserForPerms.permissions,
                                [key]: !isChecked,
                              };
                              setSelectedUserForPerms({
                                ...selectedUserForPerms,
                                permissions: updated,
                              });
                            }}
                            className={`p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                              isTargetSuperAdmin ? 'cursor-default' : 'cursor-pointer'
                            } ${
                              isChecked
                                ? 'bg-indigo-50/60 border-indigo-200'
                                : 'bg-slate-50 border-slate-200 opacity-75 hover:opacity-100'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isTargetSuperAdmin}
                              onChange={() => {}}
                              className="mt-0.5 w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-xs text-slate-800">{label}</div>
                              <div className="text-[11px] text-slate-500 leading-snug mt-0.5">{desc}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 mt-5">
                <button
                  type="button"
                  onClick={() => setSelectedUserForPerms(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Đóng
                </button>
                {!isTargetSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      updateUserPermissions(
                        selectedUserForPerms.id,
                        selectedUserForPerms.permissions
                      );
                      setStatusNotice(
                        `Đã cập nhật phân quyền (${activeCount}/${allKeys.length} chức năng) cho ${selectedUserForPerms.fullName}.`
                      );
                      setSelectedUserForPerms(null);
                    }}
                    className="px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs cursor-pointer"
                  >
                    Lưu phân quyền
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
