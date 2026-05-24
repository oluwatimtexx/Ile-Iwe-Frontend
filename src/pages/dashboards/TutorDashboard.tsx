import React, { useEffect, useState } from 'react';
import api from '../../api';
import { MfaSettings } from '../account/MfaSettings';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../../components/AuthLayout';
import { useToast } from '../../components/Toast';
import { Spinner } from '../../components/Spinner';

interface TutorProfile {
  id?: number;
  user?: string;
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
  pending_subjects?: string;
  pending_bio?: string;
  pending_availability?: string;
  pending_credentials?: string | null;
  pending_certificate_1?: string | null;
  pending_certificate_2?: string | null;
  pending_certificate_3?: string | null;
  pending_hourly_rate?: string | null;
  has_pending_changes?: boolean;
  verification_status?: string;
  average_rating?: number | null;
  total_ratings?: number;
  created_at?: string;
  [key: string]: any; // Allow additional fields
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
}

export const TutorDashboard: React.FC = () => {
  const [profile, setProfile] = useState<TutorProfile | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [respondingTo, setRespondingTo] = useState<number | null>(null);
  const [uploadingFile, setUploadingFile] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    const load = async () => {
      try {
        const [profileRes, connectionsRes, sessionsRes] = await Promise.all([
          api.get('/tutors/me/profile/'),
          api.get('/core/connections/mine/'),
          api.get('/core/sessions/'),
        ]);
        setProfile(profileRes.data);
        setConnections(connectionsRes.data);
        setSessions(sessionsRes.data);
      } catch (err) {
        showToast('Could not load tutor data.', 'error');
      } finally {
        setIsLoading(false);
      }
    };
    void load();
  }, [showToast]);

  const handleProfileChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    if (!profile) {
      console.error('Profile is null, cannot update');
      return;
    }
    console.log(`Field changed: ${e.target.name} = ${e.target.value}`);
    setProfile({ ...profile, [e.target.name]: e.target.value });
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    console.log('Save button clicked!', { profile });
    
    if (!profile) {
      console.error('No profile data to save');
      showToast('No profile data available.', 'error');
      return;
    }
    
    setSaving(true);
    try {
      // Exclude file fields and metadata - they're uploaded separately via onChange handlers
      const { 
        id, 
        user, 
        credentials, 
        certificate_1, 
        certificate_2, 
        certificate_3, 
        profile_picture,
        pending_subjects,
        pending_bio,
        pending_availability,
        pending_credentials,
        pending_certificate_1,
        pending_certificate_2,
        pending_certificate_3,
        pending_hourly_rate,
        has_pending_changes,
        verification_status,
        average_rating,
        total_ratings,
        created_at,
        ...profileData 
      } = profile;
      
      console.log('Sending profile data:', profileData);
      
      const response = await api.patch('/tutors/me/profile/', profileData);
      console.log('Save successful:', response.data);
      
      showToast('Profile changes submitted for admin review. They will be visible to learners after approval.', 'success');
      
      // Reload profile to get updated pending fields
      const updatedProfile = await api.get('/tutors/me/profile/');
      setProfile(updatedProfile.data);
    } catch (err: any) {
      console.error('Save error:', err);
      const errorMsg = err.response?.data?.message || err.message || 'Could not save profile.';
      showToast(errorMsg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const respondToConnection = async (id: number, action: 'accept' | 'reject') => {
    setRespondingTo(id);
    try {
      await api.post(`/core/connections/${id}/respond/`, { action });
      setConnections((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status: action === 'accept' ? 'ACCEPTED' : 'REJECTED' } : c)),
      );
      showToast(`Connection ${action}ed successfully!`, 'success');
    } catch (err) {
      showToast('Could not update connection.', 'error');
    } finally {
      setRespondingTo(null);
    }
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      PENDING: 'bg-yellow-100 text-yellow-700',
      ACCEPTED: 'bg-green-100 text-green-700',
      REJECTED: 'bg-red-100 text-red-700',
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

  const pendingConnections = connections.filter((c) => c.status === 'PENDING');

  return (
    <AuthLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-600 to-pink-600 rounded-2xl p-8 text-white shadow-xl">
          <h1 className="text-3xl font-bold mb-2">Welcome, Tutor! 🎓</h1>
          <p className="text-purple-100">
            Manage your profile, respond to connection requests, and track your tutoring sessions.
          </p>
          <div className="mt-4 flex items-center space-x-4">
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-4 py-2">
              <div className="text-2xl font-bold">{pendingConnections.length}</div>
              <div className="text-xs text-purple-100">Pending Requests</div>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-4 py-2">
              <div className="text-2xl font-bold">{sessions.length}</div>
              <div className="text-xs text-purple-100">Total Sessions</div>
            </div>
          </div>
        </div>

        {/* Profile Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">📝</span> Your Profile
          </h2>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Subjects</label>
                <input
                  name="subjects"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                  value={profile?.subjects || ''}
                  onChange={handleProfileChange}
                  placeholder="Math, Physics, Chemistry..."
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Location</label>
                <input
                  name="location"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                  value={profile?.location || ''}
                  onChange={handleProfileChange}
                  placeholder="Lagos, Nigeria"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">NYSC ID</label>
              <input
                name="nysc_id"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                value={profile?.nysc_id || ''}
                onChange={handleProfileChange}
                placeholder="NYSC/XX/XXXX/XXXXXX"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Availability</label>
              <textarea
                name="availability"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                value={profile?.availability || ''}
                onChange={handleProfileChange}
                rows={3}
                placeholder="Mon-Fri: 5pm-9pm, Sat: 10am-6pm..."
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Bio</label>
              <textarea
                name="bio"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                value={profile?.bio || ''}
                onChange={handleProfileChange}
                rows={4}
                placeholder="Tell students about yourself..."
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Years of Experience</label>
                <input
                  name="years_of_experience"
                  type="number"
                  min="0"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                  value={profile?.years_of_experience || 0}
                  onChange={handleProfileChange}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Hourly Rate (₦)</label>
                <input
                  name="hourly_rate"
                  type="number"
                  step="0.01"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                  value={profile?.hourly_rate || ''}
                  onChange={handleProfileChange}
                  placeholder="5000"
                />
              </div>
            </div>
            <div className="bg-purple-50 border-2 border-purple-200 rounded-lg p-4 space-y-3">
              <h3 className="font-bold text-purple-900 mb-3">📄 Credentials & Certificates</h3>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Profile Picture</label>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingFile === 'profile_picture'}
                  onChange={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const file = e.target.files?.[0];
                    if (file && profile) {
                      setUploadingFile('profile_picture');
                      try {
                        const formData = new FormData();
                        formData.append('profile_picture', file);
                        await api.patch('/tutors/me/profile/', formData, {
                          headers: { 'Content-Type': 'multipart/form-data' }
                        });
                        showToast('Profile picture uploaded successfully!', 'success');
                        // Update only the uploaded field, keep unsaved changes
                        const profileRes = await api.get('/tutors/me/profile/');
                        setProfile(prev => prev ? { ...prev, profile_picture: profileRes.data.profile_picture } : profileRes.data);
                      } catch (err: any) {
                        console.error('Upload error:', err);
                        const errorMsg = err.response?.data?.profile_picture?.[0] || err.message || 'Upload failed';
                        showToast(errorMsg, 'error');
                      } finally {
                        setUploadingFile(null);
                        e.target.value = ''; // Reset file input
                      }
                    }
                  }}
                  className="w-full px-3 py-2 border border-purple-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                />
                {uploadingFile === 'profile_picture' && (
                  <div className="flex items-center space-x-2 mt-2 text-sm text-purple-600">
                    <Spinner size="sm" className="text-purple-600" />
                    <span>Uploading...</span>
                  </div>
                )}
                {profile?.profile_picture && (
                  <a href={profile.profile_picture} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-600 hover:underline mt-1 block">View current picture</a>
                )}
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">NYSC Credentials Document</label>
                <input
                  type="file"
                  disabled={uploadingFile === 'credentials'}
                  onChange={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const file = e.target.files?.[0];
                    if (file && profile) {
                      setUploadingFile('credentials');
                      try {
                        const formData = new FormData();
                        formData.append('credentials', file);
                        await api.patch('/tutors/me/profile/', formData, {
                          headers: { 'Content-Type': 'multipart/form-data' }
                        });
                        showToast('Credentials uploaded successfully! Changes pending admin review.', 'success');
                        const profileRes = await api.get('/tutors/me/profile/');
                        setProfile(prev => prev ? { ...prev, credentials: profileRes.data.credentials, pending_credentials: profileRes.data.pending_credentials } : profileRes.data);
                      } catch (err: any) {
                        console.error('Upload error:', err);
                        const errorMsg = err.response?.data?.credentials?.[0] || err.message || 'Upload failed';
                        showToast(errorMsg, 'error');
                      } finally {
                        setUploadingFile(null);
                        e.target.value = '';
                      }
                    }
                  }}
                  className="w-full px-3 py-2 border border-purple-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                />
                {uploadingFile === 'credentials' && (
                  <div className="flex items-center space-x-2 mt-2 text-sm text-purple-600">
                    <Spinner size="sm" className="text-purple-600" />
                    <span>Uploading...</span>
                  </div>
                )}
                {profile?.credentials && (
                  <a href={profile.credentials} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-600 hover:underline mt-1 block">View current credentials</a>
                )}
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Certificate 1</label>
                <input
                  type="file"
                  disabled={uploadingFile === 'certificate_1'}
                  onChange={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const file = e.target.files?.[0];
                    if (file && profile) {
                      setUploadingFile('certificate_1');
                      try {
                        const formData = new FormData();
                        formData.append('certificate_1', file);
                        await api.patch('/tutors/me/profile/', formData, {
                          headers: { 'Content-Type': 'multipart/form-data' }
                        });
                        showToast('Certificate uploaded successfully! Changes pending admin review.', 'success');
                        const profileRes = await api.get('/tutors/me/profile/');
                        setProfile(prev => prev ? { ...prev, certificate_1: profileRes.data.certificate_1, pending_certificate_1: profileRes.data.pending_certificate_1 } : profileRes.data);
                      } catch (err: any) {
                        console.error('Upload error:', err);
                        const errorMsg = err.response?.data?.certificate_1?.[0] || err.message || 'Upload failed';
                        showToast(errorMsg, 'error');
                      } finally {
                        setUploadingFile(null);
                        e.target.value = '';
                      }
                    }
                  }}
                  className="w-full px-3 py-2 border border-purple-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                />
                {uploadingFile === 'certificate_1' && (
                  <div className="flex items-center space-x-2 mt-2 text-sm text-purple-600">
                    <Spinner size="sm" className="text-purple-600" />
                    <span>Uploading...</span>
                  </div>
                )}
                {profile?.certificate_1 && (
                  <a href={profile.certificate_1} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-600 hover:underline mt-1 block">View certificate 1</a>
                )}
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Certificate 2</label>
                <input
                  type="file"
                  disabled={uploadingFile === 'certificate_2'}
                  onChange={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const file = e.target.files?.[0];
                    if (file && profile) {
                      setUploadingFile('certificate_2');
                      try {
                        const formData = new FormData();
                        formData.append('certificate_2', file);
                        await api.patch('/tutors/me/profile/', formData, {
                          headers: { 'Content-Type': 'multipart/form-data' }
                        });
                        showToast('Certificate uploaded successfully! Changes pending admin review.', 'success');
                        const profileRes = await api.get('/tutors/me/profile/');
                        setProfile(prev => prev ? { ...prev, certificate_2: profileRes.data.certificate_2, pending_certificate_2: profileRes.data.pending_certificate_2 } : profileRes.data);
                      } catch (err: any) {
                        console.error('Upload error:', err);
                        const errorMsg = err.response?.data?.certificate_2?.[0] || err.message || 'Upload failed';
                        showToast(errorMsg, 'error');
                      } finally {
                        setUploadingFile(null);
                        e.target.value = '';
                      }
                    }
                  }}
                  className="w-full px-3 py-2 border border-purple-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                />
                {uploadingFile === 'certificate_2' && (
                  <div className="flex items-center space-x-2 mt-2 text-sm text-purple-600">
                    <Spinner size="sm" className="text-purple-600" />
                    <span>Uploading...</span>
                  </div>
                )}
                {profile?.certificate_2 && (
                  <a href={profile.certificate_2} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-600 hover:underline mt-1 block">View certificate 2</a>
                )}
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Certificate 3</label>
                <input
                  type="file"
                  disabled={uploadingFile === 'certificate_3'}
                  onChange={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const file = e.target.files?.[0];
                    if (file && profile) {
                      setUploadingFile('certificate_3');
                      try {
                        const formData = new FormData();
                        formData.append('certificate_3', file);
                        await api.patch('/tutors/me/profile/', formData, {
                          headers: { 'Content-Type': 'multipart/form-data' }
                        });
                        showToast('Certificate uploaded successfully! Changes pending admin review.', 'success');
                        const profileRes = await api.get('/tutors/me/profile/');
                        setProfile(prev => prev ? { ...prev, certificate_3: profileRes.data.certificate_3, pending_certificate_3: profileRes.data.pending_certificate_3 } : profileRes.data);
                      } catch (err: any) {
                        console.error('Upload error:', err);
                        const errorMsg = err.response?.data?.certificate_3?.[0] || err.message || 'Upload failed';
                        showToast(errorMsg, 'error');
                      } finally {
                        setUploadingFile(null);
                        e.target.value = '';
                      }
                    }
                  }}
                  className="w-full px-3 py-2 border border-purple-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                />
                {uploadingFile === 'certificate_3' && (
                  <div className="flex items-center space-x-2 mt-2 text-sm text-purple-600">
                    <Spinner size="sm" className="text-purple-600" />
                    <span>Uploading...</span>
                  </div>
                )}
                {profile?.certificate_3 && (
                  <a href={profile.certificate_3} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-600 hover:underline mt-1 block">View certificate 3</a>
                )}
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 bg-purple-600 text-white rounded-lg font-semibold hover:bg-purple-700 transition-all transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center space-x-2"
            >
              {saving ? (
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

        {/* Connection Requests Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">🤝</span> Connection Requests
          </h2>
          {connections.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📭</div>
              <p className="text-gray-600">No connection requests yet.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {connections.map((c) => (
                <div
                  key={c.id}
                  className="p-5 border border-gray-200 rounded-lg hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center text-white font-bold text-lg">
                        {c.learner_username.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-bold text-gray-900">Connection request from {c.learner_username}</div>
                        <span
                          className={`inline-block mt-1 px-3 py-1 rounded-full text-xs font-semibold ${getStatusBadge(c.status)}`}
                        >
                          {c.status}
                        </span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      {c.status === 'PENDING' && (
                        <>
                          <button
                            onClick={() => respondToConnection(c.id, 'accept')}
                            disabled={respondingTo === c.id}
                            className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-1"
                          >
                            {respondingTo === c.id ? (
                              <Spinner size="sm" />
                            ) : (
                              <>
                                <span>✓</span>
                                <span>Accept</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => respondToConnection(c.id, 'reject')}
                            disabled={respondingTo === c.id}
                            className="px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-1"
                          >
                            {respondingTo === c.id ? (
                              <Spinner size="sm" />
                            ) : (
                              <>
                                <span>✕</span>
                                <span>Reject</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                      {c.status === 'ACCEPTED' && (
                        <Link
                          to={`/messages/${c.id}`}
                          className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition-all flex items-center space-x-1"
                        >
                          <span>💬</span>
                          <span>Open Chat</span>
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sessions Section */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
            <span className="mr-2">📅</span> Your Sessions
          </h2>
          {sessions.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📅</div>
              <p className="text-gray-600">No sessions scheduled yet.</p>
            </div>
          ) : (
            <div className="grid gap-4">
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
                        <div className="flex items-center space-x-3 mb-2">
                          <span className="text-3xl">{s.is_completed ? '✅' : isPast ? '⌛' : '⏰'}</span>
                          <div>
                            <div className="font-bold text-gray-900">
                              Session with {s.learner_username}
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
                                : s.payment_status === 'PENDING'
                                ? 'text-yellow-600'
                                : 'text-gray-600'
                            }`}>
                              {s.payment_status || 'NOT YET PAID'}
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
                          <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-2">
                                <span className="text-2xl">🎥</span>
                                <div>
                                  <div className="font-semibold text-purple-900">Video Call Link Ready</div>
                                  <div className="text-xs text-purple-700">
                                    {isPast ? 'Session in progress - Join now!' : 'Join at scheduled time'}
                                  </div>
                                </div>
                              </div>
                              <Link
                                to={s.video_url}
                                className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition-all"
                              >
                                Join Call
                              </Link>
                            </div>
                          </div>
                        )}
                        
                        {/* Session Ended Message */}
                        {hasEnded && (
                          <div className="bg-gray-100 border border-gray-300 rounded-lg p-3">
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
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AuthLayout>
  );
};
