import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api';
import { AuthLayout } from '../../components/AuthLayout';
import { useToast } from '../../components/Toast';
import { Spinner } from '../../components/Spinner';

interface TutorProfile {
  id: number;
  user: string;
  subjects: string;
  location: string;
  bio: string;
  availability: string;
  nysc_id: string;
  credentials: string | null;
  certificate_1: string | null;
  certificate_2: string | null;
  certificate_3: string | null;
  profile_picture: string | null;
  years_of_experience: number;
  hourly_rate: string | null;
  verification_status: string;
  created_at: string;
}

interface Payment {
  id: number;
  session: number;
  amount: string;
  status: 'PENDING' | 'PAID' | 'RELEASED' | 'REFUNDED';
  session_is_completed: boolean;
  payment_method: 'PAYSTACK' | 'BANK_TRANSFER';
  proof_of_payment: string | null;
  admin_approved: boolean;
  learner_username: string;
  tutor_username: string;
  scheduled_at: string;
}

interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: 'LEARNER' | 'TUTOR' | 'ADMIN';
  is_active: boolean;
  date_joined: string;
}

interface AbuseReport {
	id: number;
	connection: number;
	reporter_username: string;
	reported_username: string;
	reporter_role: 'LEARNER' | 'TUTOR';
	subject: string;
	description: string;
	status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';
	created_at: string;
  reported_message?: number | null;
}

export const AdminDashboard: React.FC = () => {
  const [pendingTutors, setPendingTutors] = useState<TutorProfile[]>([]);
  const [pendingChanges, setPendingChanges] = useState<TutorProfile[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [reports, setReports] = useState<AbuseReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [approvingTutor, setApprovingTutor] = useState<number | null>(null);
  const [approvingChangesTutor, setApprovingChangesTutor] = useState<number | null>(null);
  const [releasingPayment, setReleasingPayment] = useState<number | null>(null);
  const [approvingPayment, setApprovingPayment] = useState<number | null>(null);
  const [deletingUser, setDeletingUser] = useState<number | null>(null);
  const [updatingReportId, setUpdatingReportId] = useState<number | null>(null);
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    const load = async () => {
      try {
        const [pendingRes, pendingChangesRes, paymentsRes, usersRes, reportsRes] = await Promise.all([
          api.get('/tutors/admin/pending/'),
          api.get('/tutors/admin/pending-changes/'),
          api.get('/payments/'),
          api.get('/users/admin/users/'),
          api.get('/messaging/reports/'),
        ]);
        setPendingTutors(pendingRes.data);
        setPendingChanges(pendingChangesRes.data);
        setPayments(paymentsRes.data);
        setUsers(usersRes.data);
        setReports(reportsRes.data);
      } catch (err) {
        showToast('Could not load admin data.', 'error');
      } finally {
        setIsLoading(false);
      }
    };
    void load();
  }, [showToast]);

  useEffect(() => {
    const loadUsers = async () => {
      try {
        const params = new URLSearchParams();
        if (roleFilter) params.append('role', roleFilter);
        if (searchTerm) params.append('search', searchTerm);

        const res = await api.get(`/users/admin/users/?${params.toString()}`);
        setUsers(res.data);
      } catch (err) {
        showToast('Could not load users.', 'error');
      }
    };

    const delayDebounce = setTimeout(() => {
      if (!isLoading) {
        void loadUsers();
      }
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [roleFilter, searchTerm, isLoading, showToast]);

  const approveTutor = async (id: number, action: 'approve' | 'reject') => {
    setApprovingTutor(id);
    try {
      const url = `/tutors/admin/${id}/${action}/`;
      await api.patch(url, {});
      setPendingTutors((prev) => prev.filter((t) => t.id !== id));
      showToast(`Tutor ${action}d successfully!`, 'success');
    } catch (err) {
      showToast('Could not update tutor status.', 'error');
    } finally {
      setApprovingTutor(null);
    }
  };

  const decideTutorChanges = async (id: number, action: 'approve' | 'reject') => {
    setApprovingChangesTutor(id);
    try {
      const url = `/tutors/admin/${id}/${action}-changes/`;
      await api.patch(url, {});
      setPendingChanges((prev) => prev.filter((t) => t.id !== id));
      showToast(`Tutor profile changes ${action}d successfully!`, 'success');
    } catch (err) {
      showToast('Could not update tutor profile changes.', 'error');
    } finally {
      setApprovingChangesTutor(null);
    }
  };

  const approvePayment = async (id: number) => {
    setApprovingPayment(id);
    try {
      await api.post(`/payments/${id}/approve/`);
      const res = await api.get('/payments/');
      setPayments(res.data);
      showToast('Payment approved successfully!', 'success');
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Could not approve payment.';
      showToast(errorMsg, 'error');
    } finally {
      setApprovingPayment(null);
    }
  };

  const releasePayment = async (id: number) => {
    setReleasingPayment(id);
    try {
      await api.post(`/payments/${id}/release/`);
      const res = await api.get('/payments/');
      setPayments(res.data);
      showToast('Payment released successfully!', 'success');
    } catch (err) {
      showToast('Could not release payment. Make sure the session is completed.', 'error');
    } finally {
      setReleasingPayment(null);
    }
  };

  const deleteUser = async (userId: number) => {
    if (!window.confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
      return;
    }

    setDeletingUser(userId);
    try {
      await api.delete(`/users/admin/users/${userId}/`);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      showToast('User deleted successfully!', 'success');
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Could not delete user.';
      showToast(errorMsg, 'error');
    } finally {
      setDeletingUser(null);
    }
  };

  const getRoleBadge = (role: string) => {
    const styles = {
      LEARNER: 'bg-blue-100 text-blue-700',
      TUTOR: 'bg-purple-100 text-purple-700',
      ADMIN: 'bg-red-100 text-red-700',
    };
    const emoji = {
      LEARNER: '📚',
      TUTOR: '👨‍🏫',
      ADMIN: '🛡️',
    };
    return {
      style: styles[role as keyof typeof styles] || 'bg-gray-100 text-gray-700',
      emoji: emoji[role as keyof typeof emoji] || '👤',
    };
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      PENDING: 'bg-yellow-100 text-yellow-700',
      PAID: 'bg-blue-100 text-blue-700',
      RELEASED: 'bg-green-100 text-green-700',
      REFUNDED: 'bg-gray-100 text-gray-700',
    };
    return styles[status as keyof typeof styles] || 'bg-gray-100 text-gray-700';
  };

  const getReportStatusBadge = (status: AbuseReport['status']) => {
    const styles: Record<AbuseReport['status'], string> = {
      OPEN: 'bg-red-100 text-red-700',
      IN_REVIEW: 'bg-yellow-100 text-yellow-700',
      RESOLVED: 'bg-green-100 text-green-700',
      DISMISSED: 'bg-gray-100 text-gray-700',
    };
    return styles[status] || 'bg-gray-100 text-gray-700';
  };

  const updateReportStatus = async (id: number, status: AbuseReport['status']) => {
    setUpdatingReportId(id);
    try {
      await api.patch(`/messaging/reports/${id}/`, { status });
      setReports((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status } : r))
      );
      showToast('Report updated.', 'success');
    } catch (err: any) {
      const errorMsg = err?.response?.data?.detail || 'Could not update report.';
      showToast(errorMsg, 'error');
    } finally {
      setUpdatingReportId(null);
    }
  };

  if (isLoading) {
    return (
      <AuthLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <Spinner size="lg" className="text-blue-600" />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-blue-600 rounded-2xl p-8 text-white shadow-xl">
          <h1 className="text-3xl font-bold mb-2">Admin Dashboard 🛡️</h1>
          <p className="text-indigo-100">
            Manage tutor approvals, monitor payments, oversee abuse reports, and keep the platform safe.
          </p>
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-4 py-2">
              <div className="text-2xl font-bold">{pendingTutors.length}</div>
              <div className="text-xs text-indigo-100">Pending Tutors</div>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-4 py-2">
              <div className="text-2xl font-bold">
                {payments.filter((p) => p.payment_method === 'BANK_TRANSFER' && p.status === 'PENDING' && !p.admin_approved).length}
              </div>
              <div className="text-xs text-indigo-100">Pending Approvals</div>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-4 py-2">
              <div className="text-2xl font-bold">{users.length}</div>
              <div className="text-xs text-indigo-100">Total Users</div>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-4 py-2">
              <div className="text-2xl font-bold">
                {users.filter((u) => u.role === 'TUTOR').length}
              </div>
              <div className="text-xs text-indigo-100">Active Tutors</div>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-4 py-2">
              <div className="text-2xl font-bold">
                {reports.filter((r) => r.status === 'OPEN' || r.status === 'IN_REVIEW').length}
              </div>
              <div className="text-xs text-indigo-100">Open Abuse Reports</div>
            </div>
          </div>
        </div>

        {/* Pending Tutors Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">👨‍🎓</span> Pending Tutor Approvals
          </h2>
          {pendingTutors.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">✅</div>
              <p className="text-gray-600">All tutor applications have been reviewed!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingTutors.map((t) => (
                <div
                  key={t.id}
                  className="p-5 border border-gray-200 rounded-lg hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center space-x-3 mb-3">
                        {t.profile_picture ? (
                          <img
                            src={t.profile_picture}
                            alt={t.user}
                            className="w-12 h-12 rounded-full object-cover border-2 border-gray-200"
                          />
                        ) : (
                          <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-blue-500 rounded-full flex items-center justify-center text-white font-bold text-lg">
                            {t.user.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-gray-900 text-lg">{t.user}</div>
                          <div className="text-sm text-gray-500">Tutor Application #{t.id}</div>
                        </div>
                      </div>
                      
                      {/* Basic Info */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm mb-4">
                        <div>
                          <span className="font-semibold text-gray-700">Subjects:</span>
                          <div className="text-gray-600">{t.subjects}</div>
                        </div>
                        <div>
                          <span className="font-semibold text-gray-700">Location:</span>
                          <div className="text-gray-600">{t.location}</div>
                        </div>
                        <div>
                          <span className="font-semibold text-gray-700">NYSC ID:</span>
                          <div className="text-gray-600 font-mono">{t.nysc_id}</div>
                        </div>
                      </div>

                      {/* Professional Details */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm mb-4">
                        <div>
                          <span className="font-semibold text-gray-700">Experience:</span>
                          <div className="text-gray-600">{t.years_of_experience} years</div>
                        </div>
                        {t.hourly_rate && (
                          <div>
                            <span className="font-semibold text-gray-700">Hourly Rate:</span>
                            <div className="text-gray-600">₦{t.hourly_rate}</div>
                          </div>
                        )}
                      </div>

                      {/* Bio Section */}
                      {t.bio && (
                        <div className="mb-4">
                          <span className="font-semibold text-gray-700 text-sm">Bio:</span>
                          <div className="text-gray-600 text-sm mt-1 p-3 bg-gray-50 rounded-lg">
                            {t.bio}
                          </div>
                        </div>
                      )}

                      {/* Credentials Section */}
                      <div className="border-t border-gray-200 pt-4">
                        <div className="font-semibold text-gray-900 mb-3 flex items-center">
                          <span className="mr-2">📜</span> Uploaded Credentials
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {t.credentials ? (
                            <a
                              href={t.credentials}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-all group"
                            >
                              <div className="flex items-center space-x-2">
                                <span className="text-2xl">📄</span>
                                <div>
                                  <div className="text-sm font-semibold text-blue-900">NYSC Credentials</div>
                                  <div className="text-xs text-blue-700">Click to view</div>
                                </div>
                              </div>
                              <span className="text-blue-600 group-hover:text-blue-800">⬇</span>
                            </a>
                          ) : (
                            <div className="flex items-center p-3 bg-gray-50 border border-gray-200 rounded-lg">
                              <span className="text-sm text-gray-500">No NYSC credentials uploaded</span>
                            </div>
                          )}

                          {t.certificate_1 ? (
                            <a
                              href={t.certificate_1}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between p-3 bg-purple-50 border border-purple-200 rounded-lg hover:bg-purple-100 transition-all group"
                            >
                              <div className="flex items-center space-x-2">
                                <span className="text-2xl">🏆</span>
                                <div>
                                  <div className="text-sm font-semibold text-purple-900">Certificate 1</div>
                                  <div className="text-xs text-purple-700">Click to view</div>
                                </div>
                              </div>
                              <span className="text-purple-600 group-hover:text-purple-800">⬇</span>
                            </a>
                          ) : (
                            <div className="flex items-center p-3 bg-gray-50 border border-gray-200 rounded-lg">
                              <span className="text-sm text-gray-500">No certificate 1 uploaded</span>
                            </div>
                          )}

                          {t.certificate_2 && (
                            <a
                              href={t.certificate_2}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between p-3 bg-purple-50 border border-purple-200 rounded-lg hover:bg-purple-100 transition-all group"
                            >
                              <div className="flex items-center space-x-2">
                                <span className="text-2xl">🏆</span>
                                <div>
                                  <div className="text-sm font-semibold text-purple-900">Certificate 2</div>
                                  <div className="text-xs text-purple-700">Click to view</div>
                                </div>
                              </div>
                              <span className="text-purple-600 group-hover:text-purple-800">⬇</span>
                            </a>
                          )}

                          {t.certificate_3 && (
                            <a
                              href={t.certificate_3}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between p-3 bg-purple-50 border border-purple-200 rounded-lg hover:bg-purple-100 transition-all group"
                            >
                              <div className="flex items-center space-x-2">
                                <span className="text-2xl">🏆</span>
                                <div>
                                  <div className="text-sm font-semibold text-purple-900">Certificate 3</div>
                                  <div className="text-xs text-purple-700">Click to view</div>
                                </div>
                              </div>
                              <span className="text-purple-600 group-hover:text-purple-800">⬇</span>
                            </a>
                          )}

                          {!t.credentials && !t.certificate_1 && !t.certificate_2 && !t.certificate_3 && (
                            <div className="col-span-2 text-center p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                              <span className="text-sm text-yellow-700 font-medium">⚠️ No credentials uploaded yet</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex space-x-2 ml-4">
                      <button
                        onClick={() => approveTutor(t.id, 'approve')}
                        disabled={approvingTutor === t.id}
                        className="px-5 py-2.5 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                      >
                        {approvingTutor === t.id ? (
                          <>
                            <Spinner size="sm" />
                            <span>Approving...</span>
                          </>
                        ) : (
                          <>
                            <span>✓</span>
                            <span>Approve</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => approveTutor(t.id, 'reject')}
                        disabled={approvingTutor === t.id}
                        className="px-5 py-2.5 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                      >
                        {approvingTutor === t.id ? (
                          <>
                            <Spinner size="sm" />
                            <span>Rejecting...</span>
                          </>
                        ) : (
                          <>
                            <span>✕</span>
                            <span>Reject</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pending Tutor Profile Changes Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">🛠️</span> Pending Tutor Profile Updates
          </h2>
          {pendingChanges.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">✅</div>
              <p className="text-gray-600">No tutor profile changes awaiting review.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingChanges.map((t) => (
                <div
                  key={t.id}
                  className="p-5 border border-gray-200 rounded-lg hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center space-x-3">
                        {t.profile_picture ? (
                          <img
                            src={t.profile_picture}
                            alt={t.user}
                            className="w-10 h-10 rounded-full object-cover border-2 border-gray-200"
                          />
                        ) : (
                          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-blue-500 rounded-full flex items-center justify-center text-white font-bold text-sm">
                            {t.user.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-gray-900">{t.user}</div>
                          <div className="text-xs text-gray-500">Tutor #{t.id}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div>
                          <div className="font-semibold text-gray-700">Subjects</div>
                          <div className="text-xs text-gray-500">Current:</div>
                          <div className="text-gray-700 mb-1">{t.subjects || '—'}</div>
                          {/* @ts-ignore optional pending fields from API */}
                          { (t as any).pending_subjects && (
                            <>
                              <div className="text-xs text-gray-500">New (pending):</div>
                              <div className="text-gray-900 font-medium">{(t as any).pending_subjects}</div>
                            </>
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-gray-700">Hourly Rate (₦)</div>
                          <div className="text-xs text-gray-500">Current:</div>
                          <div className="text-gray-700 mb-1">{t.hourly_rate || '—'}</div>
                          {/* @ts-ignore optional pending fields from API */}
                          { (t as any).pending_hourly_rate && (
                            <>
                              <div className="text-xs text-gray-500">New (pending):</div>
                              <div className="text-gray-900 font-medium">{(t as any).pending_hourly_rate}</div>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div>
                          <div className="font-semibold text-gray-700">Bio</div>
                          <div className="text-xs text-gray-500">Current:</div>
                          <div className="text-gray-700 mb-1 line-clamp-3">{t.bio || '—'}</div>
                          {/* @ts-ignore optional pending fields from API */}
                          { (t as any).pending_bio && (
                            <>
                              <div className="text-xs text-gray-500">New (pending):</div>
                              <div className="text-gray-900 font-medium line-clamp-3">{(t as any).pending_bio}</div>
                            </>
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-gray-700">Availability</div>
                          <div className="text-xs text-gray-500">Current:</div>
                          <div className="text-gray-700 mb-1 line-clamp-3">{t.availability || '—'}</div>
                          {/* @ts-ignore optional pending fields from API */}
                          { (t as any).pending_availability && (
                            <>
                              <div className="text-xs text-gray-500">New (pending):</div>
                              <div className="text-gray-900 font-medium line-clamp-3">{(t as any).pending_availability}</div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Credentials summary (show if new files uploaded) */}
                      <div className="border-t border-gray-200 pt-3">
                        <div className="font-semibold text-gray-700 mb-3">Credentials & Certificates</div>
                        {/* @ts-ignore pending file flags */}
                        { ((t as any).pending_credentials || (t as any).pending_certificate_1 || (t as any).pending_certificate_2 || (t as any).pending_certificate_3) ? (
                          <div className="space-y-4">
                            {/* NYSC Credentials Comparison */}
                            {(t as any).pending_credentials && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                  <div className="text-xs text-gray-500 mb-1">Current NYSC Credentials:</div>
                                  {t.credentials ? (
                                    <a
                                      href={t.credentials}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center space-x-2 p-2 bg-gray-50 border border-gray-300 rounded-lg hover:bg-gray-100 transition-all text-sm"
                                    >
                                      <span>📄</span>
                                      <span className="text-gray-700">View Current</span>
                                    </a>
                                  ) : (
                                    <div className="p-2 bg-gray-50 border border-gray-300 rounded-lg text-sm text-gray-500">
                                      No file uploaded
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <div className="text-xs text-blue-600 font-semibold mb-1">NEW NYSC Credentials (Pending):</div>
                                  <a
                                    href={(t as any).pending_credentials}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center space-x-2 p-2 bg-blue-50 border border-blue-400 rounded-lg hover:bg-blue-100 transition-all text-sm font-medium"
                                  >
                                    <span>📄</span>
                                    <span className="text-blue-900">View NEW Credentials</span>
                                  </a>
                                </div>
                              </div>
                            )}

                            {/* Certificate 1 Comparison */}
                            {(t as any).pending_certificate_1 && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                  <div className="text-xs text-gray-500 mb-1">Current Certificate 1:</div>
                                  {t.certificate_1 ? (
                                    <a
                                      href={t.certificate_1}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center space-x-2 p-2 bg-gray-50 border border-gray-300 rounded-lg hover:bg-gray-100 transition-all text-sm"
                                    >
                                      <span>🏆</span>
                                      <span className="text-gray-700">View Current</span>
                                    </a>
                                  ) : (
                                    <div className="p-2 bg-gray-50 border border-gray-300 rounded-lg text-sm text-gray-500">
                                      No file uploaded
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <div className="text-xs text-purple-600 font-semibold mb-1">NEW Certificate 1 (Pending):</div>
                                  <a
                                    href={(t as any).pending_certificate_1}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center space-x-2 p-2 bg-purple-50 border border-purple-400 rounded-lg hover:bg-purple-100 transition-all text-sm font-medium"
                                  >
                                    <span>🏆</span>
                                    <span className="text-purple-900">View NEW Certificate</span>
                                  </a>
                                </div>
                              </div>
                            )}

                            {/* Certificate 2 Comparison */}
                            {(t as any).pending_certificate_2 && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                  <div className="text-xs text-gray-500 mb-1">Current Certificate 2:</div>
                                  {t.certificate_2 ? (
                                    <a
                                      href={t.certificate_2}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center space-x-2 p-2 bg-gray-50 border border-gray-300 rounded-lg hover:bg-gray-100 transition-all text-sm"
                                    >
                                      <span>🏆</span>
                                      <span className="text-gray-700">View Current</span>
                                    </a>
                                  ) : (
                                    <div className="p-2 bg-gray-50 border border-gray-300 rounded-lg text-sm text-gray-500">
                                      No file uploaded
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <div className="text-xs text-purple-600 font-semibold mb-1">NEW Certificate 2 (Pending):</div>
                                  <a
                                    href={(t as any).pending_certificate_2}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center space-x-2 p-2 bg-purple-50 border border-purple-400 rounded-lg hover:bg-purple-100 transition-all text-sm font-medium"
                                  >
                                    <span>🏆</span>
                                    <span className="text-purple-900">View NEW Certificate</span>
                                  </a>
                                </div>
                              </div>
                            )}

                            {/* Certificate 3 Comparison */}
                            {(t as any).pending_certificate_3 && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                  <div className="text-xs text-gray-500 mb-1">Current Certificate 3:</div>
                                  {t.certificate_3 ? (
                                    <a
                                      href={t.certificate_3}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center space-x-2 p-2 bg-gray-50 border border-gray-300 rounded-lg hover:bg-gray-100 transition-all text-sm"
                                    >
                                      <span>🏆</span>
                                      <span className="text-gray-700">View Current</span>
                                    </a>
                                  ) : (
                                    <div className="p-2 bg-gray-50 border border-gray-300 rounded-lg text-sm text-gray-500">
                                      No file uploaded
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <div className="text-xs text-purple-600 font-semibold mb-1">NEW Certificate 3 (Pending):</div>
                                  <a
                                    href={(t as any).pending_certificate_3}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center space-x-2 p-2 bg-purple-50 border border-purple-400 rounded-lg hover:bg-purple-100 transition-all text-sm font-medium"
                                  >
                                    <span>🏆</span>
                                    <span className="text-purple-900">View NEW Certificate</span>
                                  </a>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-sm text-gray-500">No new credential files pending.</p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col space-y-2 ml-4">
                      <button
                        onClick={() => decideTutorChanges(t.id, 'approve')}
                        disabled={approvingChangesTutor === t.id}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                      >
                        {approvingChangesTutor === t.id ? (
                          <>
                            <Spinner size="sm" />
                            <span>Approving...</span>
                          </>
                        ) : (
                          <>
                            <span>✓</span>
                            <span>Approve Changes</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => decideTutorChanges(t.id, 'reject')}
                        disabled={approvingChangesTutor === t.id}
                        className="px-4 py-2 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                      >
                        {approvingChangesTutor === t.id ? (
                          <>
                            <Spinner size="sm" />
                            <span>Rejecting...</span>
                          </>
                        ) : (
                          <>
                            <span>✕</span>
                            <span>Reject Changes</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Payments Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">💰</span> Payment Management
          </h2>
          {payments.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">💳</div>
              <p className="text-gray-600">No payments recorded yet.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="p-5 border border-gray-200 rounded-lg hover:shadow-md transition-shadow"
                >
                  <div className="flex flex-col space-y-4">
                    {/* Payment Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <span className="text-3xl">
                          {p.status === 'RELEASED' ? '✅' : p.status === 'PAID' ? '💳' : '⏳'}
                        </span>
                        <div>
                          <div className="font-bold text-gray-900">Payment #{p.id}</div>
                          <div className="text-sm text-gray-600">Session #{p.session}</div>
                        </div>
                      </div>
                      <span className="text-xl font-bold text-gray-900">₦{p.amount}</span>
                    </div>
                    
                    {/* Session Details */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm bg-gray-50 rounded-lg p-3">
                      <div>
                        <span className="font-semibold text-gray-700">Learner:</span>
                        <div className="text-gray-900">{p.learner_username}</div>
                      </div>
                      <div>
                        <span className="font-semibold text-gray-700">Tutor:</span>
                        <div className="text-gray-900">{p.tutor_username}</div>
                      </div>
                      <div>
                        <span className="font-semibold text-gray-700">Scheduled:</span>
                        <div className="text-gray-900">
                          {new Date(p.scheduled_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                    </div>
                    
                    {/* Status Badges */}
                    <div className="flex items-center space-x-2 flex-wrap">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusBadge(p.status)}`}
                      >
                        {p.status}
                      </span>
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        p.payment_method === 'PAYSTACK' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                      }`}>
                        {p.payment_method === 'PAYSTACK' ? '💳 Paystack' : '🏦 Bank Transfer'}
                      </span>
                      {p.session_is_completed ? (
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700">
                          Session Completed
                        </span>
                      ) : (
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-700">
                          Session Pending
                        </span>
                      )}
                      {p.payment_method === 'BANK_TRANSFER' && p.admin_approved && (
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700">
                          ✓ Admin Approved
                        </span>
                      )}
                    </div>
                    
                    {/* Proof of Payment */}
                    {p.payment_method === 'BANK_TRANSFER' && p.proof_of_payment && (
                      <div className="border-t border-gray-200 pt-3">
                        <div className="text-sm font-semibold text-gray-700 mb-2">Proof of Payment:</div>
                        <a
                          href={p.proof_of_payment}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-2 px-4 py-2 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-all"
                        >
                          <span className="text-xl">🖼️</span>
                          <span className="text-sm text-blue-700 font-medium">View Proof of Payment</span>
                          <span className="text-blue-600">↗</span>
                        </a>
                      </div>
                    )}
                    
                    {/* Action Buttons */}
                    <div className="flex space-x-3">
                      {/* Approve Bank Transfer */}
                      {p.payment_method === 'BANK_TRANSFER' && p.status === 'PENDING' && !p.admin_approved && (
                        <button
                          onClick={() => approvePayment(p.id)}
                          disabled={approvingPayment === p.id}
                          className="px-5 py-2.5 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                        >
                          {approvingPayment === p.id ? (
                            <>
                              <Spinner size="sm" />
                              <span>Approving...</span>
                            </>
                          ) : (
                            <>
                              <span>✓</span>
                              <span>Approve Payment</span>
                            </>
                          )}
                        </button>
                      )}
                      
                      {/* Release Payment (for completed sessions) */}
                      {p.status === 'PAID' && p.session_is_completed && (
                        <button
                          onClick={() => releasePayment(p.id)}
                          disabled={releasingPayment === p.id}
                          className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                        >
                          {releasingPayment === p.id ? (
                            <>
                              <Spinner size="sm" />
                              <span>Releasing...</span>
                            </>
                          ) : (
                            <>
                              <span>🚀</span>
                              <span>Release Payment</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* User Management Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">👥</span> User Management
          </h2>
          
          {/* Search and Filter */}
          <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <input
                type="text"
                placeholder="Search users by name, username, or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">All Roles</option>
                <option value="LEARNER">Learners</option>
                <option value="TUTOR">Tutors</option>
                <option value="ADMIN">Admins</option>
              </select>
            </div>
          </div>

          {/* Users List */}
          {users.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">👥</div>
              <p className="text-gray-600">No users found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b-2 border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      User
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Email
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Role
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Joined
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {users.map((user) => {
                    const roleBadge = getRoleBadge(user.role);
                    return (
                      <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-4">
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-blue-500 rounded-full flex items-center justify-center text-white font-bold">
                              {user.first_name?.charAt(0)?.toUpperCase() || user.username.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-semibold text-gray-900">
                                {user.first_name} {user.last_name}
                              </div>
                              <div className="text-sm text-gray-500">@{user.username}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-600">
                          {user.email}
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center space-x-1 px-3 py-1 rounded-full text-xs font-semibold ${roleBadge.style}`}>
                            <span>{roleBadge.emoji}</span>
                            <span>{user.role}</span>
                          </span>
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-600">
                          {new Date(user.date_joined).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-4">
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                            user.is_active 
                              ? 'bg-green-100 text-green-700' 
                              : 'bg-gray-100 text-gray-700'
                          }`}>
                            {user.is_active ? '✓ Active' : '✕ Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <button
                            onClick={() => deleteUser(user.id)}
                            disabled={deletingUser === user.id}
                            className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center space-x-2"
                          >
                            {deletingUser === user.id ? (
                              <>
                                <Spinner size="sm" />
                                <span>Deleting...</span>
                              </>
                            ) : (
                              <>
                                <span>🗑️</span>
                                <span>Delete</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

    {/* Abuse Reports Section */}
    <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
      <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
        <span className="mr-2">🚩</span> Abuse & Complaint Reports
      </h2>
      <p className="text-sm text-gray-600 mb-4">
        These reports are created by learners or tutors from their chat. Open a report to review the
        conversation and update its status.
      </p>
      {reports.length === 0 ? (
        <div className="text-center py-10">
          <div className="text-6xl mb-3">🕊️</div>
          <p className="text-gray-600">No abuse reports have been submitted yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((r) => (
            <div
              key={r.id}
              className="p-4 border border-gray-200 rounded-xl hover:shadow-md transition-shadow flex flex-col md:flex-row md:items-start md:justify-between gap-4"
            >
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="font-semibold text-gray-900">{r.subject}</div>
                    <div className="text-xs text-gray-500">
                      Report #{r.id} • {new Date(r.created_at).toLocaleString()}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${getReportStatusBadge(r.status)}`}
                  >
                    {r.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-sm text-gray-700">
                  <strong>Reporter:</strong> {r.reporter_username} ({r.reporter_role.toLowerCase()}) •{' '}
                  <strong>Reported:</strong> {r.reported_username}
                </div>
                {r.reported_message && (
                  <div className="text-xs text-gray-500 mt-1">
                    This report targets a specific message in this chat.
                  </div>
                )}
                <div className="text-sm text-gray-600 bg-gray-50 rounded-lg p-3 mt-1">
                  {r.description}
                </div>
              </div>
              <div className="flex flex-col items-stretch space-y-2 min-w-[220px]">
                <button
                  onClick={() => navigate(`/messages/${r.connection}`)}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-all"
                >
                  Open chat conversation
                </button>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => updateReportStatus(r.id, 'IN_REVIEW')}
                    disabled={updatingReportId === r.id}
                    className="flex-1 px-3 py-2 bg-yellow-100 hover:bg-yellow-200 text-yellow-800 rounded-lg text-xs font-semibold disabled:opacity-50"
                  >
                    Mark in review
                  </button>
                  <button
                    onClick={() => updateReportStatus(r.id, 'RESOLVED')}
                    disabled={updatingReportId === r.id}
                    className="flex-1 px-3 py-2 bg-green-100 hover:bg-green-200 text-green-800 rounded-lg text-xs font-semibold disabled:opacity-50"
                  >
                    Mark resolved
                  </button>
                  <button
                    onClick={() => updateReportStatus(r.id, 'DISMISSED')}
                    disabled={updatingReportId === r.id}
                    className="flex-1 px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-xs font-semibold disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
      </div>
    </AuthLayout>
  );
};
