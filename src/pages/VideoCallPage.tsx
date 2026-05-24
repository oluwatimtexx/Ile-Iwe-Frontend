import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api';
import { AuthLayout } from '../components/AuthLayout';
import { useToast } from '../components/Toast';
import { Spinner } from '../components/Spinner';

interface VideoSession {
  session_id: number;
  scheduled_at: string;
  duration_minutes: number;
  learner: string;
  tutor: string;
  current_user: string;
}

// WebRTC Configuration - Using free Google STUN servers
const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const VideoCallPage: React.FC = () => {
  const { videoToken } = useParams<{ videoToken: string }>();
  const [sessionData, setSessionData] = useState<VideoSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [callEnded, setCallEnded] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteUserConnected, setRemoteUserConnected] = useState(false);
  const { showToast } = useToast();
  const navigate = useNavigate();
  
  // Refs for WebRTC
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const loadSession = async () => {
      try {
        const res = await api.get(`/core/video/${videoToken}/`);
        setSessionData(res.data);
        
        // Calculate time remaining
        const scheduledTime = new Date(res.data.scheduled_at).getTime();
        const endTime = scheduledTime + (res.data.duration_minutes * 60 * 1000);
        const now = Date.now();
        const remaining = Math.max(0, endTime - now);
        setTimeRemaining(remaining);
        
        if (remaining === 0) {
          setCallEnded(true);
        }
      } catch (err: any) {
        showToast(err.response?.data?.detail || 'Could not load video session', 'error');
        setTimeout(() => navigate('/dashboard/learner'), 2000);
      } finally {
        setIsLoading(false);
      }
    };
    void loadSession();
  }, [videoToken, showToast, navigate]);

  // Timer countdown
  useEffect(() => {
    if (timeRemaining === null || timeRemaining === 0) return;

    timerRef.current = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev === null || prev <= 1000) {
          setCallEnded(true);
          return 0;
        }
        
        // Show 10-minute warning
        if (prev <= 10 * 60 * 1000 && prev > 10 * 60 * 1000 - 1000) {
          showToast('10 minutes remaining in this session!', 'info');
        }
        
        return prev - 1000;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timeRemaining, showToast]);

  const createPeerConnection = useCallback(() => {
    if (peerConnectionRef.current) {
      return peerConnectionRef.current;
    }

    const pc = new RTCPeerConnection(ICE_SERVERS);
    peerConnectionRef.current = pc;

    // Add local stream tracks to peer connection
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    // Handle incoming tracks
    pc.ontrack = (event) => {
      console.log('Received remote track:', event.streams[0]);
      if (remoteVideoRef.current && event.streams[0]) {
        remoteVideoRef.current.srcObject = event.streams[0];
        console.log('Set remote video source');
      }
      // Once we start receiving a remote track, we know the peer is connected
      setRemoteUserConnected(true);
    };

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: 'ice-candidate',
          candidate: event.candidate.toJSON(),
        }));
        console.log('Sent ICE candidate');
      }
    };

    // Monitor connection state
    pc.onconnectionstatechange = () => {
      console.log('Connection state:', pc.connectionState);
      if (pc.connectionState === 'connected') {
        setRemoteUserConnected(true);
        showToast('Video call connected!', 'success');
      } else if (
        pc.connectionState === 'disconnected' ||
        pc.connectionState === 'failed' ||
        pc.connectionState === 'closed'
      ) {
        setRemoteUserConnected(false);
        showToast('Connection lost. Reconnecting...', 'error');
      }
    };

    return pc;
  }, [showToast]);

  // Initialize WebRTC when session loads
  useEffect(() => {
    if (!sessionData || callEnded) return;

    const handleSignalingMessage = async (message: any) => {
      switch (message.type) {
        case 'user_joined':
          console.log('User joined:', message.username);
          setRemoteUserConnected(true);
          showToast(`${message.username} joined the call`, 'info');
          // Create offer for new user
          await (async () => {
            try {
              const pc = createPeerConnection();
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);

              if (wsRef.current?.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({
                  type: 'offer',
                  sdp: offer.sdp,
                  offerType: offer.type,
                }));
                console.log('Sent offer');
              }
            } catch (err) {
              console.error('Error creating offer:', err);
            }
          })();
          break;

        case 'user_left':
          console.log('User left:', message.username);
          setRemoteUserConnected(false);
          showToast(`${message.username} left the call`, 'info');
          break;

        case 'offer':
          await (async () => {
            try {
              console.log('Received offer:', message.data);
              const pc = createPeerConnection();
              const offerDesc = new RTCSessionDescription({
                type: 'offer',
                sdp: message.data.sdp,
              });
              await pc.setRemoteDescription(offerDesc);

              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);

              if (wsRef.current?.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({
                  type: 'answer',
                  sdp: answer.sdp,
                  answerType: answer.type,
                }));
                console.log('Sent answer');
              }

              // We are now in the process of connecting to a remote peer
              setRemoteUserConnected(true);
            } catch (err) {
              console.error('Error handling offer:', err);
            }
          })();
          break;

        case 'answer':
          await (async () => {
            try {
              console.log('Received answer:', message.data);
              const pc = peerConnectionRef.current;
              if (pc) {
                const answerDesc = new RTCSessionDescription({
                  type: 'answer',
                  sdp: message.data.sdp,
                });
                await pc.setRemoteDescription(answerDesc);
                console.log('Set remote description from answer');
                // Remote has accepted our offer, mark as connected
                setRemoteUserConnected(true);
              }
            } catch (err) {
              console.error('Error handling answer:', err);
            }
          })();
          break;

        case 'ice-candidate':
          await (async () => {
            try {
              const pc = peerConnectionRef.current;
              if (pc && message.data.candidate) {
                await pc.addIceCandidate(new RTCIceCandidate(message.data.candidate));
                console.log('Added ICE candidate');
              }
            } catch (err) {
              console.error('Error handling ICE candidate:', err);
            }
          })();
          break;
      }
    };

    const initializeMedia = async () => {
      try {
        // Get user media
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 },
          audio: true,
        });
        
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        // If a peer connection already exists (e.g., signaling started first),
        // make sure we attach our local tracks to it now.
        if (peerConnectionRef.current) {
          const pc = peerConnectionRef.current;
          stream.getTracks().forEach(track => {
            const alreadySending = pc
              .getSenders()
              .some(sender => sender.track && sender.track.kind === track.kind);
            if (!alreadySending) {
              pc.addTrack(track, stream);
            }
          });
        }

        // Initialize WebSocket for signaling
        const token = localStorage.getItem('access');
        const wsBase = process.env.REACT_APP_WS_BASE || `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.hostname}:8000/ws`;
        const wsUrl = `${wsBase}/video/${videoToken}/?token=${token}`;
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          console.log('WebSocket connected');
          showToast('Connected to video session', 'success');
        };

        ws.onmessage = async (event) => {
          const message = JSON.parse(event.data);
          console.log('WebSocket message received:', message);
          await handleSignalingMessage(message);
        };

        ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          showToast('Connection error. Please refresh.', 'error');
        };

        ws.onclose = () => {
          console.log('WebSocket disconnected');
        };

      } catch (err) {
        console.error('Error accessing media devices:', err);
        showToast('Could not access camera/microphone. Please grant permissions.', 'error');
      }
    };

    void initializeMedia();

    // Cleanup on unmount
    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
      }
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [sessionData, callEnded, videoToken, showToast, createPeerConnection]);

  // WebRTC helpers are now inlined in the signaling handler above to keep
  // hook dependencies simple and avoid unnecessary re-renders.

  const toggleAudio = () => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsAudioMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoOff(!videoTrack.enabled);
      }
    }
  };

  const toggleScreenShare = async () => {
    try {
      if (!isScreenSharing) {
        // Start screen sharing
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });

        const screenTrack = screenStream.getVideoTracks()[0];
        const pc = peerConnectionRef.current;
        
        if (pc && localStreamRef.current) {
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender) {
            sender.replaceTrack(screenTrack);
          }

          // When screen sharing stops
          screenTrack.onended = () => {
            const videoTrack = localStreamRef.current?.getVideoTracks()[0];
            if (videoTrack && sender) {
              sender.replaceTrack(videoTrack);
            }
            setIsScreenSharing(false);
          };

          setIsScreenSharing(true);
          showToast('Screen sharing started', 'success');
        }
      } else {
        // Stop screen sharing and switch back to camera
        const pc = peerConnectionRef.current;
        if (pc && localStreamRef.current) {
          const videoTrack = localStreamRef.current.getVideoTracks()[0];
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender && videoTrack) {
            sender.replaceTrack(videoTrack);
          }
        }
        setIsScreenSharing(false);
        showToast('Screen sharing stopped', 'info');
      }
    } catch (err) {
      console.error('Error toggling screen share:', err);
      showToast('Could not share screen', 'error');
    }
  };

  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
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

  if (!sessionData) {
    return (
      <AuthLayout>
        <div className="text-center py-12">
          <div className="text-6xl mb-4">❌</div>
          <p className="text-gray-600">Session not found</p>
        </div>
      </AuthLayout>
    );
  }

  if (callEnded) {
    return (
      <AuthLayout>
        <div className="text-center py-12">
          <div className="text-6xl mb-4">✅</div>
          <h2 className="text-2xl font-bold mb-2">Session Ended</h2>
          <p className="text-gray-600 mb-6">Thank you for participating!</p>
          <button
            onClick={() => navigate('/dashboard/learner')}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700"
          >
            Return to Dashboard
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="space-y-6">
        {/* Session Info Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl p-6 text-white shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold mb-2">
                📹 Live Video Session
              </h1>
              <p className="text-blue-100">
                {sessionData.current_user === sessionData.learner ? (
                  <>Session with {sessionData.tutor} (Tutor)</>
                ) : (
                  <>Session with {sessionData.learner} (Learner)</>
                )}
              </p>
              {remoteUserConnected && (
                <span className="inline-block mt-2 px-3 py-1 bg-green-500 text-white text-xs rounded-full">
                  ● Connected
                </span>
              )}
            </div>
            <div className="text-center bg-white/20 backdrop-blur-sm rounded-lg px-6 py-3">
              <div className="text-sm text-blue-100 mb-1">Time Remaining</div>
              <div className="text-3xl font-bold font-mono">
                {timeRemaining !== null ? formatTime(timeRemaining) : '--:--'}
              </div>
            </div>
          </div>
        </div>

        {/* Video Call Area */}
        <div className="bg-gray-900 rounded-2xl overflow-hidden shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4">
            {/* Remote Video (Main) */}
            <div className="lg:col-span-2 relative bg-black rounded-xl overflow-hidden aspect-video">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted={false}
                className="w-full h-full object-cover"
              />
              {!remoteUserConnected && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-800">
                  <div className="text-center">
                    <div className="text-6xl mb-4">⏳</div>
                    <p className="text-white text-xl font-semibold">Waiting for other participant...</p>
                  </div>
                </div>
              )}
              {timeRemaining !== null && timeRemaining <= 10 * 60 * 1000 && timeRemaining > 0 && (
                <div className="absolute top-4 left-1/2 transform -translate-x-1/2 bg-yellow-500 text-yellow-900 px-6 py-3 rounded-lg font-bold shadow-lg animate-pulse">
                  ⚠️ Less than 10 minutes remaining!
                </div>
              )}
            </div>

            {/* Local Video (Picture-in-Picture) */}
            <div className="relative bg-black rounded-xl overflow-hidden aspect-video lg:aspect-auto">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {isVideoOff && (
                <div className="absolute inset-0 flex items-center justify-center bg-gray-700">
                  <div className="text-center">
                    <div className="text-4xl mb-2">📹</div>
                    <p className="text-white text-sm">Camera Off</p>
                  </div>
                </div>
              )}
              <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-sm px-3 py-1 rounded-lg">
                <span className="text-white text-sm font-medium">You</span>
              </div>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="bg-white rounded-2xl p-6 shadow-lg">
          <div className="flex items-center justify-center space-x-4 flex-wrap gap-3">
            {/* Mute/Unmute Audio */}
            <button
              onClick={toggleAudio}
              className={`p-4 rounded-full transition-all shadow-lg ${
                isAudioMuted
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-gray-200 hover:bg-gray-300 text-gray-800'
              }`}
              title={isAudioMuted ? 'Unmute' : 'Mute'}
            >
              <span className="text-2xl">{isAudioMuted ? '🔇' : '🎤'}</span>
            </button>

            {/* Toggle Video */}
            <button
              onClick={toggleVideo}
              className={`p-4 rounded-full transition-all shadow-lg ${
                isVideoOff
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-gray-200 hover:bg-gray-300 text-gray-800'
              }`}
              title={isVideoOff ? 'Turn on camera' : 'Turn off camera'}
            >
              <span className="text-2xl">{isVideoOff ? '📹' : '📷'}</span>
            </button>

            {/* Screen Share */}
            <button
              onClick={toggleScreenShare}
              className={`p-4 rounded-full transition-all shadow-lg ${
                isScreenSharing
                  ? 'bg-blue-600 hover:bg-blue-700 text-white'
                  : 'bg-gray-200 hover:bg-gray-300 text-gray-800'
              }`}
              title={isScreenSharing ? 'Stop sharing' : 'Share screen'}
            >
              <span className="text-2xl">{isScreenSharing ? '🖥️' : '💻'}</span>
            </button>

            {/* End Call */}
            <button
              onClick={() => {
                if (window.confirm('Are you sure you want to end the call?')) {
                  setCallEnded(true);
                }
              }}
              className="px-8 py-4 bg-red-600 hover:bg-red-700 text-white rounded-full font-bold transition-all shadow-lg"
            >
              End Call
            </button>
          </div>

          {/* Control Labels */}
          <div className="mt-4 text-center text-sm text-gray-600">
            <p>Click buttons to control your audio, video, and screen sharing</p>
          </div>
        </div>

        {/* Session Details */}
        <div className="bg-white rounded-2xl p-6 shadow-lg">
          <h3 className="font-bold text-gray-900 mb-4">Session Details</h3>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-600">Duration:</span>
              <div className="font-semibold">{sessionData.duration_minutes} minutes</div>
            </div>
            <div>
              <span className="text-gray-600">Scheduled:</span>
              <div className="font-semibold">
                {new Date(sessionData.scheduled_at).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AuthLayout>
  );
};
