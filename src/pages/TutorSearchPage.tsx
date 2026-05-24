import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AuthLayout } from '../components/AuthLayout';
import { useToast } from '../components/Toast';
import { Spinner } from '../components/Spinner';

interface TutorProfile {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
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
  average_rating: number | null;
  total_ratings: number;
  created_at: string;
}

interface Connection {
  id: number;
  tutor: number;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  learner_username: string;
  tutor_username: string;
}

export const TutorSearchPage: React.FC = () => {
  const [subject, setSubject] = useState('');
  const [location, setLocation] = useState('');
  const [tutors, setTutors] = useState<TutorProfile[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [connecting, setConnecting] = useState<number | null>(null);
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const token = localStorage.getItem('access');
        const [tutorsRes, connectionsRes] = await Promise.all([
          axios.get(`${process.env.REACT_APP_API_BASE}/tutors/search/`, {
            params: { search: `${subject} ${location}`.trim() || undefined },
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }),
          axios.get(`${process.env.REACT_APP_API_BASE}/core/connections/mine/`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }).catch(() => ({ data: [] })), // Fallback if not logged in or error
        ]);
        setTutors(tutorsRes.data);
        setConnections(connectionsRes.data);
      } catch (err) {
        showToast('Could not load tutors.', 'error');
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [subject, location, showToast]);

  const getConnectionStatus = (tutorId: number): Connection | undefined => {
    return connections.find((conn) => conn.tutor === tutorId);
  };

  const handleConnect = async (tutorId: number) => {
    setConnecting(tutorId);
    try {
      const token = localStorage.getItem('access');
      await axios.post(
        `${process.env.REACT_APP_API_BASE}/core/connections/`,
        { tutor: tutorId },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      showToast('Connection request sent! Awaiting tutor approval.', 'success');
      
      // Refresh connections
      const connectionsRes = await axios.get(
        `${process.env.REACT_APP_API_BASE}/core/connections/mine/`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      setConnections(connectionsRes.data);
    } catch (err) {
      showToast('Could not send connection request. Make sure you are logged in as a learner.', 'error');
    } finally {
      setConnecting(null);
    }
  };

  const renderConnectionButton = (tutor: TutorProfile) => {
    const connection = getConnectionStatus(tutor.id);
    const isConnecting = connecting === tutor.id;

    if (connection) {
      // Connection exists - show status
      switch (connection.status) {
        case 'PENDING':
          return (
            <button
              disabled
              className="w-full px-4 py-3 bg-yellow-100 text-yellow-700 border-2 border-yellow-300 rounded-lg font-semibold flex items-center justify-center space-x-2 cursor-not-allowed"
            >
              <span>⏳</span>
              <span>Pending Tutor Approval</span>
            </button>
          );
        case 'ACCEPTED':
          return (
            <button
              disabled
              className="w-full px-4 py-3 bg-green-100 text-green-700 border-2 border-green-300 rounded-lg font-semibold flex items-center justify-center space-x-2 cursor-not-allowed"
            >
              <span>✓</span>
              <span>Connected</span>
            </button>
          );
        case 'REJECTED':
          return (
            <button
              onClick={() => handleConnect(tutor.id)}
              disabled={isConnecting}
              className="w-full px-4 py-3 bg-gray-100 text-gray-700 border-2 border-gray-300 hover:bg-gray-200 rounded-lg font-semibold flex items-center justify-center space-x-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isConnecting ? (
                <>
                  <Spinner size="sm" className="text-gray-700" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <span>🔄</span>
                  <span>Request Again (Rejected)</span>
                </>
              )}
            </button>
          );
      }
    }

    // No connection - show connect button
    return (
      <button
        onClick={() => handleConnect(tutor.id)}
        disabled={isConnecting}
        className="w-full px-4 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-lg font-semibold transition-all transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center space-x-2"
      >
        {isConnecting ? (
          <>
            <Spinner size="sm" className="text-white" />
            <span>Sending...</span>
          </>
        ) : (
          <>
            <span>🤝</span>
            <span>Send Connection Request</span>
          </>
        )}
      </button>
    );
  };

  return (
    <AuthLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl p-8 text-white shadow-xl">
          <h1 className="text-3xl font-bold mb-2">Find Your Perfect Tutor 🔍</h1>
          <p className="text-blue-100">
            Search through verified NYSC tutors by subject and location
          </p>
        </div>

        {/* Search Filters */}
        <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Search Filters</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Subject</label>
              <input
                placeholder="e.g. Mathematics, Physics, Chemistry"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Location</label>
              <input
                placeholder="e.g. Lagos, Abuja, Port Harcourt"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Results Section */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-bold text-gray-900">
              {isLoading ? 'Searching...' : `${tutors.length} Tutors Found`}
            </h2>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Spinner size="lg" className="text-blue-600" />
            </div>
          ) : tutors.length === 0 ? (
            <div className="bg-white shadow-lg rounded-2xl p-12 text-center border border-gray-200">
              <div className="text-6xl mb-4">🔍</div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">No tutors found</h3>
              <p className="text-gray-600">
                Try adjusting your search filters or check back later for new tutors
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {tutors.map((tutor) => {
                const connection = getConnectionStatus(tutor.id);
                return (
                  <div
                    key={tutor.id}
                    className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200 hover:shadow-xl transition-shadow relative"
                  >
                    {/* Connection Status Badge */}
                    {connection && (
                      <div className="absolute top-4 right-4">
                        {connection.status === 'PENDING' && (
                          <span className="px-3 py-1 bg-yellow-100 text-yellow-700 text-xs font-bold rounded-full border-2 border-yellow-300">
                            ⏳ PENDING
                          </span>
                        )}
                        {connection.status === 'ACCEPTED' && (
                          <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full border-2 border-green-300">
                            ✓ CONNECTED
                          </span>
                        )}
                        {connection.status === 'REJECTED' && (
                          <span className="px-3 py-1 bg-red-100 text-red-700 text-xs font-bold rounded-full border-2 border-red-300">
                            ✕ REJECTED
                          </span>
                        )}
                      </div>
                    )}

                    {/* Tutor Avatar */}
                    <div className="flex items-center space-x-3 mb-4">
                      {tutor.profile_picture ? (
                        <img
                          src={tutor.profile_picture}
                          alt={tutor.username}
                          className="w-16 h-16 rounded-full object-cover border-2 border-gray-200"
                        />
                      ) : (
                        <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center text-white font-bold text-2xl">
                          {(tutor.first_name || tutor.username).charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1">
                        <h3 className="font-bold text-lg text-gray-900">
                          {tutor.first_name && tutor.last_name
                            ? `${tutor.first_name} ${tutor.last_name}`
                            : tutor.username}
                        </h3>
                        <span className="inline-block px-3 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded-full">
                          {tutor.verification_status}
                        </span>
                      </div>
                    </div>

                  {/* Tutor Details */}
                  <div className="space-y-3 mb-4">
                    <div>
                      <div className="text-xs font-semibold text-gray-500 uppercase mb-1">
                        Subjects
                      </div>
                      <div className="text-sm text-gray-900 font-medium">{tutor.subjects}</div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-gray-500 uppercase mb-1">
                        Location
                      </div>
                      <div className="text-sm text-gray-900 font-medium flex items-center">
                        <span className="mr-1">📍</span>
                        {tutor.location}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-gray-500 uppercase mb-1">Bio</div>
                      <div className="text-sm text-gray-600 line-clamp-3">{tutor.bio}</div>
                    </div>
                    {tutor.average_rating != null && tutor.average_rating > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-gray-500 uppercase mb-1">Rating</div>
                        <div className="flex items-center space-x-2">
                          <span className="text-yellow-500 text-lg">⭐</span>
                          <span className="text-sm font-bold text-gray-900">
                            {tutor.average_rating.toFixed(1)}
                          </span>
                          <span className="text-xs text-gray-500">
                            ({tutor.total_ratings} {tutor.total_ratings === 1 ? 'review' : 'reviews'})
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-2">
                    <button
                      onClick={() => navigate(`/tutors/${tutor.id}`)}
                      className="w-full px-4 py-3 bg-white text-blue-600 border-2 border-blue-600 hover:bg-blue-50 rounded-lg font-semibold transition-all flex items-center justify-center space-x-2"
                    >
                      <span>👤</span>
                      <span>View Full Profile</span>
                    </button>
                    {renderConnectionButton(tutor)}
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
