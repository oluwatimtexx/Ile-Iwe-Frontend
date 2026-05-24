import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api';
import { MfaSettings } from '../account/MfaSettings';
import { AuthLayout } from '../../components/AuthLayout';
import { useToast } from '../../components/Toast';
import { Spinner } from '../../components/Spinner';

interface LearnerProfile {
  subjects_interested: string;
  location: string;
}

interface Connection {
  id: number;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  learner: number;
  tutor: number;
  learner_username: string;
  tutor_username: string;
}

interface Session {
  id: number;
  connection: number;
  scheduled_at: string;
  duration_minutes: number;
  amount: string;
  notes: string;
  is_completed: boolean;
  payment_status: 'PENDING' | 'PAID' | 'RELEASED' | 'REFUNDED';
  video_url: string | null;
  learner_username: string;
  tutor_username: string;
  tutor_hourly_rate: string;
}

export const LearnerDashboard: React.FC = () => {
  const [profile, setProfile] = useState<LearnerProfile | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [schedulingSession, setSchedulingSession] = useState<number | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [duration, setDuration] = useState(60);
  const [selectedConnection, setSelectedConnection] = useState<number | null>(null);
  const [payingSession, setPayingSession] = useState<number | null>(null);
  const [deletingSession, setDeletingSession] = useState<number | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedSessionForPayment, setSelectedSessionForPayment] = useState<Session | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'PAYSTACK' | 'BANK_TRANSFER'>('BANK_TRANSFER');
  const [bankDetails, setBankDetails] = useState<any>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    const load = async () => {
      try {
        const [profileRes, connectionsRes, sessionsRes, paymentsRes, bankDetailsRes] = await Promise.all([
          api.get('/learners/me/profile/'),
          api.get('/core/connections/mine/'),
          api.get('/core/sessions/'),
          api.get('/payments/'),
          api.get('/payments/bank-details/'),
        ]);
        setProfile(profileRes.data);
        setConnections(connectionsRes.data);
        setSessions(sessionsRes.data);
        void paymentsRes; // payments are currently not used in this component
        setBankDetails(bankDetailsRes.data);
      } catch (err) {
        showToast('Could not load learner data.', 'error');
      } finally {
        setIsLoading(false);
      }
    };
    void load();
  }, [showToast]);

  const handleProfileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    if (!profile) return;
    setProfile({ ...profile, [e.target.name]: e.target.value });
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    try {
      await api.patch('/learners/me/profile/', profile);
      showToast('Profile updated successfully!', 'success');
    } catch (err) {
      showToast('Could not save profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const createSession = async (connectionId: number) => {
    setSchedulingSession(connectionId);
    
    if (!scheduleDate || !scheduleTime) {
      showToast('Please select date and time', 'error');
      setSchedulingSession(null);
      return;
    }
    
    const scheduled_at = new Date(`${scheduleDate}T${scheduleTime}`).toISOString();
    
    try {
      await api.post('/core/sessions/', { 
        connection: connectionId, 
        scheduled_at,
        duration_minutes: duration,
      });
      showToast('Session scheduled successfully!', 'success');
      const res = await api.get('/core/sessions/');
      setSessions(res.data);
      setShowScheduleModal(false);
      setScheduleDate('');
      setScheduleTime('');
      setDuration(60);
    } catch (err: any) {
      const errorMsg = err.response?.data?.scheduled_at?.[0] || 'Could not create session.';
      showToast(errorMsg, 'error');
    } finally {
      setSchedulingSession(null);
    }
  };

  const deleteSession = async (sessionId: number) => {
    if (!window.confirm('Are you sure you want to delete this session?')) {
      return;
    }
    
    setDeletingSession(sessionId);
    try {
      await api.delete(`/core/sessions/${sessionId}/delete/`);
      showToast('Session deleted successfully!', 'success');
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err: any) {
      const errorMsg = err.response?.data?.detail || 'Could not delete session.';
      showToast(errorMsg, 'error');
    } finally {
      setDeletingSession(null);
    }
  };

  const openScheduleModal = (connectionId: number) => {
    setSelectedConnection(connectionId);
    
    // Set minimum date/time to current time
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    setScheduleDate(tomorrow.toISOString().split('T')[0]);
    setScheduleTime('10:00');
    setShowScheduleModal(true);
  };

  const openPaymentModal = (session: Session) => {
    setSelectedSessionForPayment(session);
    setPaymentMethod('BANK_TRANSFER');
    setProofFile(null);
    setShowPaymentModal(true);
  };

  const payForSession = async () => {
    if (!selectedSessionForPayment) return;
    
    setPayingSession(selectedSessionForPayment.id);
    try {
      const formData = new FormData();
      formData.append('session', selectedSessionForPayment.id.toString());
      formData.append('amount', selectedSessionForPayment.amount);
      formData.append('payment_method', paymentMethod);
      
      if (paymentMethod === 'BANK_TRANSFER' && proofFile) {
        formData.append('proof_of_payment', proofFile);
      }
      
      await api.post('/payments/create/', formData);
      
      if (paymentMethod === 'PAYSTACK') {
        showToast('Payment successful! Video link generated.', 'success');
      } else {
        showToast('Payment submitted! Awaiting admin approval.', 'success');
      }
      
      const [sessionsRes, paymentsRes] = await Promise.all([
        api.get('/core/sessions/'),
        api.get('/payments/'),
      ]);
      setSessions(sessionsRes.data);
      void paymentsRes; // payments list is not currently used directly
      setShowPaymentModal(false);
      setSelectedSessionForPayment(null);
      setProofFile(null);
    } catch (err) {
      showToast('Could not process payment.', 'error');
    } finally {
      setPayingSession(null);
    }
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      PENDING: 'bg-yellow-100 text-yellow-700',
      ACCEPTED: 'bg-green-100 text-green-700',
      REJECTED: 'bg-red-100 text-red-700',
      PAID: 'bg-blue-100 text-blue-700',
      RELEASED: 'bg-green-100 text-green-700',
    };
    return styles[status as keyof typeof styles] || 'bg-gray-100 text-gray-700';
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
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl p-8 text-white shadow-xl">
          <h1 className="text-3xl font-bold mb-2">Welcome, Learner! 📚</h1>
          <p className="text-blue-100">
            Manage your profile, connect with tutors, schedule sessions, and track your learning journey.
          </p>
          <Link
            to="/tutors"
            className="inline-block mt-4 px-6 py-3 bg-white text-blue-600 rounded-lg font-semibold hover:shadow-lg transition-all transform hover:-translate-y-0.5"
          >
            🔍 Find Tutors
          </Link>
        </div>

        {/* Profile Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">👤</span> Your Profile
          </h2>
          <form onSubmit={saveProfile} className="space-y-4 max-w-2xl">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Subjects Interested
                </label>
                <input
                  name="subjects_interested"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  value={profile?.subjects_interested || ''}
                  onChange={handleProfileChange}
                  placeholder="Math, Physics, Chemistry..."
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Location</label>
                <input
                  name="location"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  value={profile?.location || ''}
                  onChange={handleProfileChange}
                  placeholder="Lagos, Nigeria"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-all transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center space-x-2"
            >
              {savingProfile ? (
                <>
                  <Spinner size="sm" className="text-white" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>💾 Save Profile</span>
              )}
            </button>
          </form>
        </div>

        {/* MFA Settings */}
        <MfaSettings />

        {/* Connections Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">🤝</span> Your Connections
          </h2>
          {connections.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">🔍</div>
              <p className="text-gray-600 mb-4">You haven't connected with any tutors yet.</p>
              <Link
                to="/tutors"
                className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-all"
              >
                Browse Tutors
              </Link>
            </div>
          ) : (
            <div className="grid gap-4">
              {connections.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center text-white font-bold">
                      {c.tutor_username.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="font-semibold text-gray-900">Connection with {c.tutor_username}</div>
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${getStatusBadge(c.status)}`}
                      >
                        {c.status}
                      </span>
                    </div>
                  </div>
                  {c.status === 'ACCEPTED' && (
                    <div className="flex space-x-2">
                      <button
                        onClick={() => openScheduleModal(c.id)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all flex items-center space-x-1"
                      >
                        <span>📅</span>
                        <span>Schedule Session</span>
                      </button>
                      <Link
                        to={`/messages/${c.id}`}
                        className="px-4 py-2 bg-gray-200 text-gray-800 rounded-lg font-medium hover:bg-gray-300 transition-all flex items-center space-x-1"
                      >
                        <span>💬</span>
                        <span>Open Chat</span>
                      </Link>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sessions & Payments Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">📅</span> Your Sessions & Payments
          </h2>
          {sessions.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📅</div>
              <p className="text-gray-600">No sessions scheduled yet.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {sessions.map((s) => {
                const scheduledTime = new Date(s.scheduled_at).getTime();
                const endTime = scheduledTime + (s.duration_minutes * 60 * 1000);
                const now = Date.now();
                const isPast = scheduledTime < now;
                const hasEnded = endTime < now;
                
                return (
                  <div
                    key={s.id}
                    className="p-5 border border-gray-200 rounded-lg hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-2">
                          <span className="text-2xl">{s.is_completed ? '✅' : isPast ? '⌛' : '⏰'}</span>
                          <div>
                            <div className="font-bold text-gray-900">
                              Session with {s.tutor_username}
                            </div>
                            <div className="text-sm text-gray-600">
                              {new Date(s.scheduled_at).toLocaleString()}
                            </div>
                          </div>
                        </div>
                        
                        {/* Session Details */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm mb-3">
                          <div>
                            <span className="text-gray-600">Duration:</span>
                            <div className="font-semibold">{s.duration_minutes} min</div>
                          </div>
                          <div>
                            <span className="text-gray-600">Amount:</span>
                            <div className="font-semibold">₦{s.amount}</div>
                          </div>
                          <div>
                            <span className="text-gray-600">Payment:</span>
                            <div className={`font-semibold ${
                              s.payment_status === 'PAID' || s.payment_status === 'RELEASED' 
                                ? 'text-green-600' 
                                : 'text-yellow-600'
                            }`}>
                              {s.payment_status || 'PENDING'}
                            </div>
                          </div>
                          <div>
                            <span className="text-gray-600">Status:</span>
                            <div className={`font-semibold ${
                              hasEnded ? 'text-gray-600' : isPast ? 'text-blue-600' : 'text-green-600'
                            }`}>
                              {hasEnded ? 'Session Ended' : isPast ? 'In Progress' : 'Upcoming'}
                            </div>
                          </div>
                        </div>
                        
                        {/* Video Link */}
                        {s.video_url && (s.payment_status === 'PAID' || s.payment_status === 'RELEASED') && !hasEnded && (
                          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-2">
                                <span className="text-2xl">🎥</span>
                                <div>
                                  <div className="font-semibold text-blue-900">Video Call Link Ready</div>
                                  <div className="text-xs text-blue-700">
                                    {isPast ? 'Session in progress - Join now!' : 'Join at scheduled time'}
                                  </div>
                                </div>
                              </div>
                              <Link
                                to={s.video_url}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all"
                              >
                                Join Call
                              </Link>
                            </div>
                          </div>
                        )}
                        
                        {/* Session Ended Message */}
                        {hasEnded && (
                          <div className="bg-gray-100 border border-gray-300 rounded-lg p-3 mb-3">
                            <div className="flex items-center space-x-2">
                              <span className="text-2xl">✅</span>
                              <div>
                                <div className="font-semibold text-gray-700">Session Completed</div>
                                <div className="text-xs text-gray-600">This session has ended</div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex items-center justify-end space-x-2">
                      {s.payment_status === 'PENDING' && !hasEnded && (
                        <button
                          onClick={() => openPaymentModal(s)}
                          className="px-5 py-2.5 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-all flex items-center space-x-2"
                        >
                          <span>💳</span>
                          <span>Pay ₦{s.amount}</span>
                        </button>
                      )}
                      {!s.is_completed && !hasEnded && (
                        <button
                          onClick={() => deleteSession(s.id)}
                          disabled={deletingSession === s.id}
                          className="px-4 py-2.5 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                        >
                          {deletingSession === s.id ? (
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
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      
      {/* Schedule Session Modal */}
      {showScheduleModal && selectedConnection && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-fade-in">
            <h3 className="text-2xl font-bold text-gray-900 mb-4">Schedule New Session</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Date</label>
                <input
                  type="date"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Time</label>
                <input
                  type="time"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Duration (minutes)</label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={90}>1.5 hours</option>
                  <option value={120}>2 hours</option>
                  <option value={180}>3 hours</option>
                </select>
              </div>
              
              {/* Cost Calculation */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-700">Duration:</span>
                  <span className="font-semibold">{duration} minutes</span>
                </div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-700">Hourly Rate:</span>
                  <span className="font-semibold">
                    ₦{connections.find(c => c.id === selectedConnection)?.tutor_username || 'N/A'}
                  </span>
                </div>
                <div className="border-t border-blue-300 mt-2 pt-2 flex items-center justify-between">
                  <span className="font-bold text-gray-900">Estimated Cost:</span>
                  <span className="font-bold text-blue-600 text-lg">
                    ₦{((duration / 60) * 5000).toFixed(2)}
                  </span>
                </div>
                <p className="text-xs text-gray-600 mt-2">
                  * Actual cost will be calculated based on tutor's hourly rate
                </p>
              </div>
            </div>
            
            <div className="flex space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowScheduleModal(false);
                  setScheduleDate('');
                  setScheduleTime('');
                  setDuration(60);
                }}
                className="flex-1 px-4 py-3 bg-gray-200 text-gray-800 rounded-lg font-semibold hover:bg-gray-300 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={() => selectedConnection && createSession(selectedConnection)}
                disabled={!scheduleDate || !scheduleTime || schedulingSession !== null}
                className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {schedulingSession ? (
                  <>
                    <Spinner size="sm" />
                    <span>Scheduling...</span>
                  </>
                ) : (
                  <>
                    <span>📅</span>
                    <span>Schedule Session</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Payment Modal */}
      {showPaymentModal && selectedSessionForPayment && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 animate-fade-in max-h-[90vh] overflow-y-auto">
            <h3 className="text-2xl font-bold text-gray-900 mb-4">Payment Options</h3>
            
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-gray-700">Amount to Pay:</span>
                <span className="text-2xl font-bold text-blue-600">₦{selectedSessionForPayment.amount}</span>
              </div>
              <div className="text-sm text-gray-600">
                Session with {selectedSessionForPayment.tutor_username} • {selectedSessionForPayment.duration_minutes} minutes
              </div>
            </div>
            
            {/* Payment Method Selection */}
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-3">Select Payment Method</label>
                <div className="space-y-3">
                  {/* Bank Transfer Option */}
                  <button
                    onClick={() => setPaymentMethod('BANK_TRANSFER')}
                    className={`w-full p-4 border-2 rounded-lg text-left transition-all ${
                      paymentMethod === 'BANK_TRANSFER'
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-300 hover:border-gray-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <span className="text-2xl">🏦</span>
                        <div>
                          <div className="font-semibold text-gray-900">Bank Transfer</div>
                          <div className="text-xs text-gray-600">Transfer to admin account (requires approval)</div>
                        </div>
                      </div>
                      {paymentMethod === 'BANK_TRANSFER' && (
                        <span className="text-blue-600 font-bold">✓</span>
                      )}
                    </div>
                  </button>
                  
                  {/* Paystack Option */}
                  <button
                    onClick={() => setPaymentMethod('PAYSTACK')}
                    className={`w-full p-4 border-2 rounded-lg text-left transition-all ${
                      paymentMethod === 'PAYSTACK'
                        ? 'border-green-600 bg-green-50'
                        : 'border-gray-300 hover:border-gray-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <span className="text-2xl">💳</span>
                        <div>
                          <div className="font-semibold text-gray-900">Paystack</div>
                          <div className="text-xs text-gray-600">Instant payment via card (coming soon)</div>
                        </div>
                      </div>
                      {paymentMethod === 'PAYSTACK' && (
                        <span className="text-green-600 font-bold">✓</span>
                      )}
                    </div>
                  </button>
                </div>
              </div>
              
              {/* Bank Details (shown when Bank Transfer selected) */}
              {paymentMethod === 'BANK_TRANSFER' && bankDetails && (
                <div className="bg-yellow-50 border-2 border-yellow-300 rounded-lg p-4">
                  <div className="flex items-center space-x-2 mb-3">
                    <span className="text-xl">📋</span>
                    <h4 className="font-bold text-gray-900">Transfer to this account:</h4>
                  </div>
                  <div className="space-y-2 bg-white rounded-lg p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Bank Name:</span>
                      <span className="font-semibold">{bankDetails.bank_name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Account Name:</span>
                      <span className="font-semibold">{bankDetails.account_name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Account Number:</span>
                      <span className="font-bold text-lg text-blue-600">{bankDetails.account_number}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Account Type:</span>
                      <span className="font-semibold">{bankDetails.account_type}</span>
                    </div>
                  </div>
                  
                  {/* Proof Upload */}
                  <div className="mt-4">
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Upload Payment Proof (Optional)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                    {proofFile && (
                      <p className="text-xs text-green-600 mt-1">✓ {proofFile.name}</p>
                    )}
                  </div>
                  
                  <div className="mt-3 bg-yellow-100 rounded-lg p-3">
                    <p className="text-xs text-yellow-800">
                      ⚠️ After transferring, click "I Have Paid" below. Admin will approve your payment.
                    </p>
                  </div>
                </div>
              )}
              
              {/* Paystack Notice */}
              {paymentMethod === 'PAYSTACK' && (
                <div className="bg-gray-100 border border-gray-300 rounded-lg p-4">
                  <p className="text-sm text-gray-600 text-center">
                    Paystack integration coming soon. Please use Bank Transfer for now.
                  </p>
                </div>
              )}
            </div>
            
            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowPaymentModal(false);
                  setSelectedSessionForPayment(null);
                  setProofFile(null);
                }}
                className="flex-1 px-4 py-3 bg-gray-200 text-gray-800 rounded-lg font-semibold hover:bg-gray-300 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={payForSession}
                disabled={payingSession !== null || (paymentMethod === 'PAYSTACK')}
                className="flex-1 px-4 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {payingSession ? (
                  <>
                    <Spinner size="sm" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <span>✓</span>
                    <span>{paymentMethod === 'BANK_TRANSFER' ? 'I Have Paid' : 'Pay Now'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </AuthLayout>
  );
};
