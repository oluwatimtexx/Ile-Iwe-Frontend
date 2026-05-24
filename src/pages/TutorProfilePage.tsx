import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AuthLayout } from '../components/AuthLayout';
import { useToast } from '../components/Toast';
import { Spinner } from '../components/Spinner';
import { useAuth } from '../auth';

interface TutorProfileDetail {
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
  ratings: Rating[];
  created_at: string;
}

interface Rating {
  id: number;
  learner_name: string;
  learner_username: string;
  rating: number;
  review: string;
  created_at: string;
}

interface Connection {
  id: number;
  tutor: number;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
}

export const TutorProfilePage: React.FC = () => {
  const { tutorId } = useParams<{ tutorId: string }>();
  const [tutor, setTutor] = useState<TutorProfileDetail | null>(null);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [userRating, setUserRating] = useState<Rating | null>(null);
  const [ratingValue, setRatingValue] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const loadData = async () => {
      try {
        const token = localStorage.getItem('access');
        const [tutorRes, connectionsRes] = await Promise.all([
          axios.get(
            `${process.env.REACT_APP_API_BASE}/tutors/${tutorId}/`,
            { headers: token ? { Authorization: `Bearer ${token}` } : {} }
          ),
          axios.get(
            `${process.env.REACT_APP_API_BASE}/core/connections/mine/`,
            { headers: token ? { Authorization: `Bearer ${token}` } : {} }
          ).catch(() => ({ data: [] })),
        ]);
        setTutor(tutorRes.data);
        const existingConnection = connectionsRes.data.find(
          (c: Connection) => c.tutor === Number(tutorId)
        );
        setConnection(existingConnection || null);

        // Find user's rating if they're a learner
        if (user?.role === 'LEARNER' && tutorRes.data.ratings) {
          const myRating = tutorRes.data.ratings.find(
            (r: Rating) => r.learner_username === user.username
          );
          if (myRating) {
            setUserRating(myRating);
            setRatingValue(myRating.rating);
            setReviewText(myRating.review);
          }
        }
      } catch (err) {
        showToast('Could not load tutor profile.', 'error');
      } finally {
        setIsLoading(false);
      }
    };
    void loadData();
  }, [tutorId, showToast, user]);

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const token = localStorage.getItem('access');
      await axios.post(
        `${process.env.REACT_APP_API_BASE}/core/connections/`,
        { tutor: Number(tutorId) },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      showToast('Connection request sent!', 'success');
      // Reload connections
      const connectionsRes = await axios.get(
        `${process.env.REACT_APP_API_BASE}/core/connections/mine/`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      const existingConnection = connectionsRes.data.find(
        (c: Connection) => c.tutor === Number(tutorId)
      );
      setConnection(existingConnection || null);
    } catch (err) {
      showToast('Could not send connection request.', 'error');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleSubmitRating = async () => {
    if (!connection || connection.status !== 'ACCEPTED') {
      showToast('You must have an accepted connection to rate this tutor', 'error');
      return;
    }

    setIsSubmittingRating(true);
    try {
      const token = localStorage.getItem('access');
      const data = {
        tutor: Number(tutorId),
        rating: ratingValue,
        review: reviewText,
      };

      if (userRating) {
        // Update existing rating
        await axios.put(
          `${process.env.REACT_APP_API_BASE}/tutors/ratings/${userRating.id}/update/`,
          data,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        showToast('Rating updated successfully!', 'success');
      } else {
        // Create new rating
        await axios.post(
          `${process.env.REACT_APP_API_BASE}/tutors/${tutorId}/ratings/`,
          data,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        showToast('Rating submitted successfully!', 'success');
      }

      // Reload tutor data
      const tutorRes = await axios.get(
        `${process.env.REACT_APP_API_BASE}/tutors/${tutorId}/`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      setTutor(tutorRes.data);

      const myRating = tutorRes.data.ratings.find(
        (r: Rating) => r.learner_username === (user ? user.username : localStorage.getItem('username'))
      );
      setUserRating(myRating || null);
      setShowRatingModal(false);
    } catch (err: any) {
      showToast(err.response?.data?.detail || 'Could not submit rating', 'error');
    } finally {
      setIsSubmittingRating(false);
    }
  };

  const renderStars = (rating: number, interactive = false, onSelect?: (value: number) => void) => {
    return (
      <div className="flex items-center space-x-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            disabled={!interactive}
            onClick={() => interactive && onSelect?.(star)}
            className={`text-2xl ${
              star <= rating ? 'text-yellow-400' : 'text-gray-300'
            } ${interactive ? 'hover:text-yellow-300 cursor-pointer transition-colors' : ''}`}
          >
            ★
          </button>
        ))}
      </div>
    );
  };

  const renderConnectionButton = () => {
    if (!connection) {
      return (
        <button
          onClick={handleConnect}
          disabled={isConnecting}
          className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-lg font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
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
    }

    switch (connection.status) {
      case 'PENDING':
        return (
          <div className="px-6 py-3 bg-yellow-100 text-yellow-700 border-2 border-yellow-300 rounded-lg font-semibold flex items-center space-x-2">
            <span>⏳</span>
            <span>Connection Pending</span>
          </div>
        );
      case 'ACCEPTED':
        return (
          <div className="flex space-x-3">
            <div className="px-6 py-3 bg-green-100 text-green-700 border-2 border-green-300 rounded-lg font-semibold flex items-center space-x-2">
              <span>✓</span>
              <span>Connected</span>
            </div>
            <button
              onClick={() => navigate(`/messages/${connection.id}`)}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition-all flex items-center space-x-2"
            >
              <span>💬</span>
              <span>Open Chat</span>
            </button>
          </div>
        );
      case 'REJECTED':
        return (
          <button
            onClick={handleConnect}
            disabled={isConnecting}
            className="px-6 py-3 bg-gray-600 hover:bg-gray-700 text-white rounded-lg font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
          >
            {isConnecting ? (
              <>
                <Spinner size="sm" className="text-white" />
                <span>Sending...</span>
              </>
            ) : (
              <>
                <span>🔄</span>
                <span>Request Again</span>
              </>
            )}
          </button>
        );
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

  if (!tutor) {
    return (
      <AuthLayout>
        <div className="text-center py-12">
          <div className="text-6xl mb-4">❌</div>
          <p className="text-gray-600">Tutor not found.</p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl p-8 text-white shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-32 -mt-32"></div>
          <div className="relative flex items-start justify-between">
            <div className="flex items-center space-x-6">
              {tutor.profile_picture ? (
                <img
                  src={tutor.profile_picture}
                  alt={tutor.username}
                  className="w-32 h-32 rounded-full border-4 border-white shadow-lg object-cover"
                />
              ) : (
                <div className="w-32 h-32 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center text-white font-bold text-5xl border-4 border-white shadow-lg">
                  {tutor.first_name?.charAt(0) || tutor.username.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <h1 className="text-4xl font-bold mb-2">
                  {tutor.first_name} {tutor.last_name}
                </h1>
                <p className="text-blue-100 text-lg">@{tutor.username}</p>
                <div className="mt-3 flex items-center space-x-3">
                  <span className="px-4 py-1 bg-green-500 text-white text-sm font-bold rounded-full">
                    ✓ Verified
                  </span>
                  <span className="text-blue-100 text-sm">
                    📍 {tutor.location}
                  </span>
                  {tutor.hourly_rate && (
                    <span className="text-blue-100 text-sm font-semibold">
                      ₦{tutor.hourly_rate}/hr
                    </span>
                  )}
                  {tutor.average_rating != null && tutor.average_rating > 0 && (
                    <span className="text-yellow-300 text-sm font-semibold flex items-center">
                      ⭐ {tutor.average_rating.toFixed(1)} ({tutor.total_ratings} {tutor.total_ratings === 1 ? 'review' : 'reviews'})
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div>
              {renderConnectionButton()}
            </div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Left Column - Main Info */}
          <div className="md:col-span-2 space-y-6">
            {/* About Section */}
            <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
                <span className="mr-2">👤</span> About
              </h2>
              <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
                {tutor.bio || 'No bio provided yet.'}
              </p>
            </div>

            {/* Subjects Section */}
            <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
                <span className="mr-2">📚</span> Subjects
              </h2>
              <div className="flex flex-wrap gap-2">
                {tutor.subjects.split(',').map((subject, idx) => (
                  <span
                    key={idx}
                    className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg font-medium"
                  >
                    {subject.trim()}
                  </span>
                ))}
              </div>
            </div>

            {/* Credentials & Certificates Section */}
            <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center">
                <span className="mr-2">📜</span> Credentials & Certificates
              </h2>
              <div className="space-y-3">
                {tutor.credentials && (
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <span className="text-3xl">📄</span>
                      <div>
                        <div className="font-semibold text-gray-900">NYSC Credentials</div>
                        <div className="text-sm text-gray-500">Official verification document</div>
                      </div>
                    </div>
                    <a
                      href={tutor.credentials}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all"
                    >
                      View ⬇
                    </a>
                  </div>
                )}
                {tutor.certificate_1 && (
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <span className="text-3xl">🏆</span>
                      <div>
                        <div className="font-semibold text-gray-900">Certificate 1</div>
                      </div>
                    </div>
                    <a
                      href={tutor.certificate_1}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all"
                    >
                      View ⬇
                    </a>
                  </div>
                )}
                {tutor.certificate_2 && (
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <span className="text-3xl">🏆</span>
                      <div>
                        <div className="font-semibold text-gray-900">Certificate 2</div>
                      </div>
                    </div>
                    <a
                      href={tutor.certificate_2}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all"
                    >
                      View ⬇
                    </a>
                  </div>
                )}
                {tutor.certificate_3 && (
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <span className="text-3xl">🏆</span>
                      <div>
                        <div className="font-semibold text-gray-900">Certificate 3</div>
                      </div>
                    </div>
                    <a
                      href={tutor.certificate_3}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all"
                    >
                      View ⬇
                    </a>
                  </div>
                )}
                {!tutor.credentials && !tutor.certificate_1 && !tutor.certificate_2 && !tutor.certificate_3 && (
                  <p className="text-gray-500 text-center py-4">No credentials uploaded yet.</p>
                )}
              </div>
            </div>

            {/* Ratings & Reviews Section */}
            <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-900 flex items-center">
                  <span className="mr-2">⭐</span> Ratings & Reviews
                </h2>
                {user?.role === 'LEARNER' && connection?.status === 'ACCEPTED' && (
                  <button
                    onClick={() => setShowRatingModal(true)}
                    className="px-4 py-2 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600 text-white rounded-lg font-semibold transition-all"
                  >
                    {userRating ? '✏️ Edit Rating' : '⭐ Rate Tutor'}
                  </button>
                )}
              </div>

              {/* Average Rating Display */}
              {tutor.average_rating != null && tutor.average_rating > 0 && (
                <div className="mb-6 p-6 bg-gradient-to-r from-yellow-50 to-orange-50 rounded-xl border-2 border-yellow-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-5xl font-bold text-gray-900 mb-2">
                        {tutor.average_rating.toFixed(1)}
                      </div>
                      {renderStars(Math.round(tutor.average_rating))}
                      <div className="text-sm text-gray-600 mt-2">
                        Based on {tutor.total_ratings} {tutor.total_ratings === 1 ? 'review' : 'reviews'}
                      </div>
                    </div>
                    <div className="text-6xl">⭐</div>
                  </div>
                </div>
              )}

              {/* Reviews List */}
              <div className="space-y-4">
                {tutor.ratings && tutor.ratings.length > 0 ? (
                  tutor.ratings.map((rating) => (
                    <div key={rating.id} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <div className="font-semibold text-gray-900">{rating.learner_name}</div>
                          <div className="text-sm text-gray-500">@{rating.learner_username}</div>
                        </div>
                        <div className="text-right">
                          {renderStars(rating.rating)}
                          <div className="text-xs text-gray-500 mt-1">
                            {new Date(rating.created_at).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      {rating.review && (
                        <p className="text-gray-700 mt-3 text-sm leading-relaxed">
                          "{rating.review}"
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8">
                    <div className="text-5xl mb-3">💭</div>
                    <p className="text-gray-500">No reviews yet. Be the first to rate!</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column - Stats & Info */}
          <div className="space-y-6">
            {/* Quick Stats */}
            <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
              <h3 className="text-lg font-bold text-gray-900 mb-4">Quick Stats</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Experience</span>
                  <span className="font-bold text-gray-900">{tutor.years_of_experience} years</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Member since</span>
                  <span className="font-bold text-gray-900">
                    {new Date(tutor.created_at).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">NYSC ID</span>
                  <span className="font-mono text-xs text-gray-900">{tutor.nysc_id}</span>
                </div>
              </div>
            </div>

            {/* Availability */}
            <div className="bg-white shadow-lg rounded-2xl p-6 border border-gray-200">
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                <span className="mr-2">📅</span> Availability
              </h3>
              <p className="text-gray-700 text-sm whitespace-pre-wrap">
                {tutor.availability || 'Not specified'}
              </p>
            </div>

            {/* Contact Card */}
            <div className="bg-gradient-to-br from-purple-100 to-pink-100 rounded-2xl p-6 border-2 border-purple-200">
              <h3 className="text-lg font-bold text-purple-900 mb-3">📧 Contact</h3>
              <p className="text-sm text-purple-700 mb-2 break-words">{tutor.email}</p>
              <p className="text-xs text-purple-600">
                Connect with {tutor.first_name} to start chatting!
              </p>
            </div>
          </div>
        </div>

        {/* Rating Modal */}
        {showRatingModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-fade-in">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold text-gray-900">
                  {userRating ? 'Edit Your Rating' : 'Rate This Tutor'}
                </h3>
                <button
                  onClick={() => setShowRatingModal(false)}
                  className="text-gray-400 hover:text-gray-600 text-2xl"
                >
                  ×
                </button>
              </div>

              <div className="space-y-6">
                {/* Star Rating */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-3">
                    Your Rating
                  </label>
                  <div className="flex justify-center">
                    {renderStars(ratingValue, true, setRatingValue)}
                  </div>
                  <p className="text-center text-sm text-gray-500 mt-2">
                    {ratingValue} out of 5 stars
                  </p>
                </div>

                {/* Review Text */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Your Review (Optional)
                  </label>
                  <textarea
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    rows={4}
                    placeholder="Share your experience with this tutor..."
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex space-x-3">
                  <button
                    onClick={() => setShowRatingModal(false)}
                    disabled={isSubmittingRating}
                    className="flex-1 px-6 py-3 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg font-semibold transition-all disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSubmitRating}
                    disabled={isSubmittingRating}
                    className="flex-1 px-6 py-3 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600 text-white rounded-lg font-semibold transition-all disabled:opacity-50 flex items-center justify-center space-x-2"
                  >
                    {isSubmittingRating ? (
                      <>
                        <Spinner size="sm" className="text-white" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <span>{userRating ? 'Update Rating' : 'Submit Rating'}</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AuthLayout>
  );
};
