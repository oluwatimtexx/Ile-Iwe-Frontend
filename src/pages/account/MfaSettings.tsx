import React, { useState } from 'react';
import QRCode from 'react-qr-code';
import api from '../../api';

export const MfaSettings: React.FC = () => {
  const [secret, setSecret] = useState<string | null>(null);
  const [otpUri, setOtpUri] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const startEnable = async () => {
    setMessage(null);
    try {
      const res = await api.post('/users/mfa/', { enabled: true });
      if (res.data.pending && res.data.secret) {
        setSecret(res.data.secret);
        setOtpUri(res.data.otp_auth_uri || null);
        setMessage('Scan the QR code with your authenticator app, then enter the 6-digit code below.');
      }
    } catch {
      setMessage('Could not start MFA setup.');
    }
  };

  const confirmEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      const res = await api.post('/users/mfa/', { enabled: true, mfa_code: code });
      if (res.data.enabled) {
        setEnabled(true);
        setSecret(null);
          setOtpUri(null);
        setMessage('MFA enabled successfully.');
      }
    } catch {
      setMessage('Invalid MFA code, please try again.');
    }
  };

  const disableMfa = async () => {
    setMessage(null);
    try {
      const res = await api.post('/users/mfa/', { enabled: false });
      if (res.data.enabled === false) {
        setEnabled(false);
        setSecret(null);
          setOtpUri(null);
        setMessage('MFA disabled.');
      }
    } catch {
      setMessage('Could not disable MFA.');
    }
  };

  return (
    <div className="bg-white shadow rounded p-4 mt-4">
      <h2 className="font-semibold mb-2">Multi-factor Authentication (MFA)</h2>
      {message && <p className="text-sm text-blue-600 mb-2">{message}</p>}
      {enabled && <p className="text-sm text-green-600 mb-2">MFA is currently enabled.</p>}
      {enabled === false && <p className="text-sm text-gray-600 mb-2">MFA is currently disabled.</p>}

      {!secret && (
        <div className="space-x-2 mb-2">
          <button
            className="px-3 py-1 bg-blue-600 text-white rounded text-sm"
            onClick={startEnable}
          >
            Enable MFA
          </button>
          <button
            className="px-3 py-1 bg-gray-200 rounded text-sm"
            onClick={disableMfa}
          >
            Disable MFA
          </button>
        </div>
      )}

      {secret && (
        <form onSubmit={confirmEnable} className="space-y-2 mt-2">
          {otpUri && (
            <div className="mb-2">
              <QRCode value={otpUri} size={128} />
            </div>
          )}
          <p className="text-xs text-gray-700 break-all">Backup secret: {secret}</p>
          <input
            className="border rounded px-3 py-2 text-sm w-full max-w-xs"
            placeholder="Enter 6-digit code from app"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button
            type="submit"
            className="px-3 py-1 bg-green-600 text-white rounded text-sm"
          >
            Confirm
          </button>
        </form>
      )}
    </div>
  );
};
