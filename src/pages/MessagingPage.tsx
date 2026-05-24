import React, { useCallback, useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { AuthLayout } from '../components/AuthLayout';
import { useToast } from '../components/Toast';
import { Spinner } from '../components/Spinner';
import { useAuth } from '../auth';

interface Message {
  id: number;
  sender: string;
  content: string;
  image?: string;
  file?: string;
  sent_at: string;
  edited_at?: string;
  is_edited: boolean;
}

interface Connection {
  id: number;
  learner_username: string;
  tutor_username: string;
  status: string;
}

export const MessagingPage: React.FC = () => {
  const { connectionId } = useParams<{ connectionId: string }>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [content, setContent] = useState('');
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [deletingMessageId, setDeletingMessageId] = useState<number | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportSubject, setReportSubject] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [reportMessageId, setReportMessageId] = useState<number | null>(null);
  const [isReporting, setIsReporting] = useState(false);
  const { showToast } = useToast();
  const { user } = useAuth();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadData = useCallback(async () => {
    try {
      const token = localStorage.getItem('access');
      const [messagesRes, connectionsRes] = await Promise.all([
        axios.get(
          `${process.env.REACT_APP_API_BASE}/messaging/connections/${connectionId}/messages/`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        ),
        axios.get(
          `${process.env.REACT_APP_API_BASE}/core/connections/mine/`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        ),
      ]);
      setMessages(messagesRes.data);
      const conn = connectionsRes.data.find((c: Connection) => c.id === Number(connectionId));
      setConnection(conn || null);
    } catch (err) {
      showToast('Could not load messages.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [connectionId, showToast]);

  useEffect(() => {
    if (connectionId) {
      void loadData();
    }
  }, [connectionId, loadData]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !selectedImage && !selectedFile) return;

    setIsSending(true);
    try {
      const token = localStorage.getItem('access');
      const formData = new FormData();
      if (content.trim()) formData.append('content', content.trim());
      if (selectedImage) formData.append('image', selectedImage);
      if (selectedFile) formData.append('file', selectedFile);

      await axios.post(
        `${process.env.REACT_APP_API_BASE}/messaging/connections/${connectionId}/messages/`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        }
      );
      setContent('');
      setSelectedImage(null);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (imageInputRef.current) imageInputRef.current.value = '';
      await loadData();
    } catch (err) {
      showToast('Could not send message.', 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleEditMessage = async (messageId: number) => {
    if (!editContent.trim()) return;

    try {
      const token = localStorage.getItem('access');
      await axios.patch(
        `${process.env.REACT_APP_API_BASE}/messaging/messages/${messageId}/`,
        { content: editContent.trim() },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      setEditingMessageId(null);
      setEditContent('');
      await loadData();
      showToast('Message updated!', 'success');
    } catch (err) {
      showToast('Could not edit message.', 'error');
    }
  };

  const handleDeleteMessage = async (messageId: number) => {
    if (!window.confirm('Delete this message? This cannot be undone.')) return;

    setDeletingMessageId(messageId);
    try {
      const token = localStorage.getItem('access');
      await axios.delete(
        `${process.env.REACT_APP_API_BASE}/messaging/messages/${messageId}/`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      await loadData();
      showToast('Message deleted!', 'success');
    } catch (err) {
      showToast('Could not delete message.', 'error');
    } finally {
      setDeletingMessageId(null);
    }
  };

  const startEdit = (message: Message) => {
    setEditingMessageId(message.id);
    setEditContent(message.content);
  };

  const cancelEdit = () => {
    setEditingMessageId(null);
    setEditContent('');
  };

  const getOtherPersonName = () => {
    if (!connection) return 'User';
    return user?.role === 'LEARNER' ? connection.tutor_username : connection.learner_username;
  };

  const getChatDescription = () => {
    if (!connection) return 'Chat';
    return user?.role === 'LEARNER' 
      ? `Chat with your tutor ${connection.tutor_username}`
      : `Chat with your learner ${connection.learner_username}`;
  };

  const openReportModalForConversation = () => {
    setReportMessageId(null);
    setReportSubject('Report conversation');
    setReportDescription('');
    setShowReportModal(true);
  };

  const openReportModalForMessage = (message: Message) => {
    setReportMessageId(message.id);
    setReportSubject('Report specific message');
    setReportDescription(`Message from ${message.sender} on ${new Date(message.sent_at).toLocaleString()}:
"${message.content}"`);
    setShowReportModal(true);
  };

  const handleSubmitReport = async () => {
    if (!connection) return;
    if (!reportSubject.trim() || !reportDescription.trim()) {
      showToast('Please provide a subject and description for the report.', 'error');
      return;
    }

    setIsReporting(true);
    try {
      const token = localStorage.getItem('access');
      await axios.post(
        `${process.env.REACT_APP_API_BASE}/messaging/reports/`,
        {
          connection: connection.id,
          subject: reportSubject.trim(),
          description: reportDescription.trim(),
          reported_message: reportMessageId,
        },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      showToast('Report submitted to admin.', 'success');
      setShowReportModal(false);
      setReportSubject('');
      setReportDescription('');
      setReportMessageId(null);
    } catch (err: any) {
      const detail = err?.response?.data?.detail || 'Could not submit report.';
      showToast(detail, 'error');
    } finally {
      setIsReporting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="bg-white shadow-lg rounded-2xl border border-gray-200 overflow-hidden" style={{ height: 'calc(100vh - 200px)' }}>
        {/* Chat Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center text-white font-bold text-xl">
                {getOtherPersonName().charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 className="text-xl font-bold">{getOtherPersonName()}</h2>
                <p className="text-sm text-blue-100">{getChatDescription()}</p>
              </div>
            </div>
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={openReportModalForConversation}
                className="px-4 py-2 bg-red-500 hover:bg-red-600 rounded-lg font-medium text-white text-sm transition-all"
              >
                🚩 Report user
              </button>
              <Link
                to={user?.role === 'LEARNER' ? '/dashboard/learner' : '/dashboard/tutor'}
                className="px-4 py-2 bg-white/20 hover:bg-white/30 rounded-lg font-medium transition-all"
              >
                ← Back
              </Link>
            </div>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-gray-50" style={{ height: 'calc(100% - 140px)' }}>
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <Spinner size="lg" className="text-blue-600" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="text-6xl mb-4">💬</div>
              <p className="text-gray-600 text-center">
                No messages yet. Start the conversation!
              </p>
            </div>
          ) : (
            <>
              {messages.map((m) => {
                const isOwnMessage = m.sender === user?.username;
                const isEditing = editingMessageId === m.id;
                
                return (
                  <div
                    key={m.id}
                    className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'} group`}
                  >
                    <div
                      className={`max-w-[70%] rounded-2xl px-5 py-3 relative ${
                        isOwnMessage
                          ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                          : 'bg-white border border-gray-200 text-gray-900'
                      }`}
                    >
                      {/* Sender Name */}
                      <div
                        className={`text-xs font-semibold mb-1 ${
                          isOwnMessage ? 'text-blue-100' : 'text-gray-500'
                        }`}
                      >
                        {m.sender}
                      </div>

                      {/* Edit Mode */}
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            autoFocus
                          />
                          <div className="flex space-x-2">
                            <button
                              onClick={() => handleEditMessage(m.id)}
                              className="px-3 py-1 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700"
                            >
                              Save
                            </button>
                            <button
                              onClick={cancelEdit}
                              className="px-3 py-1 bg-gray-600 text-white rounded-lg text-xs font-semibold hover:bg-gray-700"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Message Content */}
                          {m.content && (
                            <div className="text-sm leading-relaxed mb-2">{m.content}</div>
                          )}

                          {/* Image Display */}
                          {m.image && (
                            <div className="mt-2 mb-2">
                              <img
                                src={m.image}
                                alt="Shared content"
                                className="max-w-full rounded-lg cursor-pointer hover:opacity-90 transition-opacity"
                                style={{ maxHeight: '300px' }}
                                onClick={() => window.open(m.image, '_blank')}
                              />
                            </div>
                          )}

                          {/* File Display */}
                          {m.file && (
                            <div className="mt-2 mb-2">
                              <a
                                href={m.file}
                                download
                                className={`inline-flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-all ${
                                  isOwnMessage
                                    ? 'bg-white/20 hover:bg-white/30 text-white'
                                    : 'bg-gray-100 hover:bg-gray-200 text-gray-900'
                                }`}
                              >
                                <span>📎</span>
                                <span>{m.file.split('/').pop()}</span>
                                <span>⬇</span>
                              </a>
                            </div>
                          )}

                          {/* Timestamp */}
                          <div
                            className={`text-[10px] mt-1 ${
                              isOwnMessage ? 'text-blue-200' : 'text-gray-400'
                            }`}
                          >
                            {new Date(m.sent_at).toLocaleString()}
                            {m.is_edited && <span className="ml-1">(edited)</span>}
                          </div>

                          {/* Edit/Delete Buttons (for own messages) */}
                          <div className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 transition-opacity flex space-x-1">
                            {isOwnMessage && (
                              <>
                                <button
                                  onClick={() => startEdit(m)}
                                  className="w-7 h-7 bg-blue-500 hover:bg-blue-600 text-white rounded-full text-xs font-bold shadow-lg"
                                  title="Edit message"
                                >
                                  ✎
                                </button>
                                <button
                                  onClick={() => handleDeleteMessage(m.id)}
                                  disabled={deletingMessageId === m.id}
                                  className="w-7 h-7 bg-red-500 hover:bg-red-600 text-white rounded-full text-xs font-bold shadow-lg disabled:opacity-50"
                                  title="Delete message"
                                >
                                  {deletingMessageId === m.id ? '...' : '🗑'}
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => openReportModalForMessage(m)}
                              className="w-7 h-7 bg-yellow-400 hover:bg-yellow-500 text-white rounded-full text-xs font-bold shadow-lg"
                              title="Report this message"
                            >
                              🚩
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Message Input */}
        <form onSubmit={handleSend} className="border-t border-gray-200 p-4 bg-white space-y-3">
          {/* File Preview */}
          {(selectedImage || selectedFile) && (
            <div className="flex items-center space-x-2 px-3 py-2 bg-gray-100 rounded-lg">
              {selectedImage && (
                <div className="flex items-center space-x-2">
                  <span className="text-sm">🖼️ Image: {selectedImage.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedImage(null);
                      if (imageInputRef.current) imageInputRef.current.value = '';
                    }}
                    className="text-red-600 hover:text-red-700 font-bold"
                  >
                    ✕
                  </button>
                </div>
              )}
              {selectedFile && (
                <div className="flex items-center space-x-2">
                  <span className="text-sm">📎 File: {selectedFile.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-red-600 hover:text-red-700 font-bold"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Input Row */}
          <div className="flex gap-3 items-center">
            {/* Hidden File Inputs */}
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => setSelectedImage(e.target.files?.[0] || null)}
              className="hidden"
            />
            <input
              ref={fileInputRef}
              type="file"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="hidden"
            />

            {/* Image Upload Button */}
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={isSending || !!selectedFile}
              className="p-3 bg-gray-200 hover:bg-gray-300 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              title="Upload image"
            >
              🖼️
            </button>

            {/* File Upload Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSending || !!selectedImage}
              className="p-3 bg-gray-200 hover:bg-gray-300 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              title="Upload file"
            >
              📎
            </button>

            {/* Text Input */}
            <input
              className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Type your message..."
              disabled={isSending}
            />

            {/* Send Button */}
            <button
              type="submit"
              disabled={isSending || (!content.trim() && !selectedImage && !selectedFile)}
              className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-lg font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {isSending ? (
                <>
                  <Spinner size="sm" className="text-white" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <span>Send</span>
                  <span>📤</span>
                </>
              )}
            </button>
          </div>
        </form>
        {/* Report Modal */}
        {showReportModal && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold text-gray-900">Report this user</h3>
                <button
                  type="button"
                  onClick={() => !isReporting && setShowReportModal(false)}
                  className="text-gray-400 hover:text-gray-600 text-2xl"
                >
                  ×
                </button>
              </div>
              <p className="text-sm text-gray-600 mb-4">
                This report will be sent to the admin together with the chat history for this connection.
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Subject</label>
                  <input
                    type="text"
                    value={reportSubject}
                    onChange={(e) => setReportSubject(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="e.g. Inappropriate language during chat"
                    disabled={isReporting}
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">What happened?</label>
                  <textarea
                    value={reportDescription}
                    onChange={(e) => setReportDescription(e.target.value)}
                    rows={4}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
                    placeholder="Describe the issue in detail so the admin can review it."
                    disabled={isReporting}
                  />
                </div>
                <div className="flex space-x-3 mt-2">
                  <button
                    type="button"
                    onClick={() => !isReporting && setShowReportModal(false)}
                    disabled={isReporting}
                    className="flex-1 px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg text-gray-800 font-semibold transition-all disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitReport}
                    disabled={isReporting}
                    className="flex-1 px-4 py-2 bg-red-500 hover:bg-red-600 rounded-lg text-white font-semibold transition-all disabled:opacity-50 flex items-center justify-center space-x-2"
                  >
                    {isReporting ? (
                      <>
                        <Spinner size="sm" className="text-white" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <span>Submit report</span>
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
