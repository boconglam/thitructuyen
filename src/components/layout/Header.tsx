import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Shield,
  Download,
  Calendar,
  Cable,
  LogOut,
  Flame,
  RefreshCw,
  Crown,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

export const Header: React.FC = () => {
  const {
    currentRole,
    setCurrentRole,
    currentUser,
    isSuperAdminSession,
    authenticatedSuperAdmin,
    logout,
    currentAcademicYear,
    exportBackup,
    activeExam,
    firebaseStatus,
    syncToFirebase,
  } = useApp();

  const [syncMessage, setSyncMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  // If in active exam, keep header simple
  if (activeExam) return null;

  const isAdminOrSuper = currentRole === 'super_admin' || currentRole === 'admin';

  const handleSync = async () => {
    setSyncMessage(null);
    const ok = await syncToFirebase();
    if (ok) {
      setSyncMessage({ type: 'success', text: 'Đã đồng bộ dữ liệu lên Firebase Firestore!' });
    } else {
      setSyncMessage({ type: 'error', text: 'Lỗi đồng bộ Firebase. Vui lòng kiểm tra kết nối mạng.' });
    }
    setTimeout(() => setSyncMessage(null), 4000);
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col lg:flex-row items-center justify-between py-3 gap-3">
          {/* Logo & Branding */}
          <div className="flex items-center gap-3 w-full lg:w-auto justify-between lg:justify-start">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-linear-to-br from-indigo-600 to-indigo-800 text-white flex items-center justify-center font-black text-lg shadow-md shadow-indigo-600/20">
                <Shield className="w-5 h-5 text-indigo-100" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-extrabold text-base sm:text-lg text-slate-900 tracking-tight leading-tight">
                    CỔNG THI TRỰC TUYẾN
                  </h1>
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Ứng dụng độc lập
                  </span>
                </div>
                <div className="text-xs text-slate-400 font-mono flex items-center gap-2">
                  <span>thitructuyen.tdc3htp.com</span>
                  <span>•</span>
                  <span className="text-indigo-600 font-sans font-semibold flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-indigo-500" />
                    {currentAcademicYear.name}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 lg:hidden">
              {isAdminOrSuper && (
                <button
                  onClick={() => exportBackup()}
                  title="Tải bản sao lưu hệ thống JSON"
                  className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
              {currentUser && (
                <button
                  onClick={() => logout()}
                  title="Đăng xuất"
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Quick Role Switcher (ONLY visible to authenticated Super Admin boconglam@gmail.com) */}
          {isSuperAdminSession && (
            <div className="flex flex-col items-center gap-1 w-full lg:w-auto">
              <div className="flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl border border-amber-300/70 w-full lg:w-auto overflow-x-auto shadow-2xs">
                <button
                  onClick={() => setCurrentRole('super_admin')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    currentRole === 'super_admin'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-amber-800 hover:bg-amber-100/60'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Super Admin</span>
                </button>

                <button
                  onClick={() => setCurrentRole('admin')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    currentRole === 'admin'
                      ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>🛡️</span>
                  <span>Quản trị viên</span>
                </button>

                <button
                  onClick={() => setCurrentRole('teacher')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    currentRole === 'teacher'
                      ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>🎓</span>
                  <span>Giáo viên</span>
                </button>

                <button
                  onClick={() => setCurrentRole('student')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    currentRole === 'student'
                      ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>🎒</span>
                  <span>Học sinh</span>
                </button>

                <button
                  onClick={() => setCurrentRole('proctor')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    currentRole === 'proctor'
                      ? 'bg-slate-900 text-rose-300 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                  <span>Giám thị</span>
                </button>
              </div>
              <span className="text-[10px] font-semibold text-amber-700">
                Kiểm thử phân quyền • {authenticatedSuperAdmin?.email}
              </span>
            </div>
          )}

          {/* Right Action & User Profile */}
          <div className="hidden lg:flex items-center gap-3">
            {/* 1-click Quick Backup (Admin / Super Admin only) */}
            {isAdminOrSuper && (
              <>
                <button
                  onClick={() => exportBackup()}
                  title="Sao lưu cơ sở dữ liệu nhanh (.json)"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 border border-slate-200 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Sao lưu DB</span>
                </button>

                {/* Firebase Sync Button & Status */}
                <button
                  onClick={handleSync}
                  disabled={firebaseStatus === 'syncing'}
                  title="Đồng bộ dữ liệu lên Firebase Firestore"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Flame className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
                  <span>{firebaseStatus === 'syncing' ? 'Đang đồng bộ...' : 'Đồng bộ Firebase'}</span>
                  <RefreshCw className={`w-3 h-3 text-amber-600 ${firebaseStatus === 'syncing' ? 'animate-spin' : ''}`} />
                </button>
              </>
            )}

            {/* Moodle Status */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
              <Cable className="w-3.5 h-3.5 text-emerald-600" />
              <span>Moodle</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            </div>

            {/* Current user badge */}
            {currentUser ? (
              <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs border ${
                    currentRole === 'super_admin'
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : 'bg-indigo-100 text-indigo-700 border-indigo-200'
                  }`}
                >
                  {currentUser.fullName.slice(-1)}
                </div>
                <div className="text-left">
                  <div className="text-xs font-bold text-slate-800 leading-none flex items-center gap-1">
                    <span>{currentUser.fullName}</span>
                    {currentRole === 'super_admin' && <Crown className="w-3 h-3 text-amber-500" />}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {currentRole === 'super_admin'
                      ? currentUser.email
                      : currentRole === 'admin'
                      ? 'Quản trị hệ thống'
                      : currentRole === 'teacher'
                      ? 'Giáo viên bộ môn / GVCN'
                      : currentRole === 'student'
                      ? 'Học sinh dự thi'
                      : 'Cán bộ coi thi'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200 text-xs text-slate-400">
                <span>Chưa đăng nhập</span>
              </div>
            )}

            {/* Logout button with inline confirmation */}
            {currentUser && !confirmLogout && (
              <button
                onClick={() => setConfirmLogout(true)}
                title="Đăng xuất khỏi hệ thống"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-rose-600 hover:text-white hover:bg-rose-600 border border-rose-200 hover:border-rose-600 transition-all cursor-pointer shadow-2xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            )}

            {currentUser && confirmLogout && (
              <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                <span className="text-[11px] font-semibold text-rose-800">Đăng xuất?</span>
                <button
                  onClick={() => {
                    setConfirmLogout(false);
                    logout();
                  }}
                  className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold cursor-pointer hover:bg-rose-700"
                >
                  Xác nhận
                </button>
                <button
                  onClick={() => setConfirmLogout(false)}
                  className="px-2 py-0.5 rounded bg-white text-slate-600 border border-slate-200 text-[11px] font-semibold cursor-pointer hover:bg-slate-100"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Non-blocking Firebase Sync Status Notification */}
        {syncMessage && (
          <div
            className={`mb-2 px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
              syncMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {syncMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{syncMessage.text}</span>
          </div>
        )}
      </div>
    </header>
  );
};
