import { useCallback, useEffect, useState } from 'react';
import { fetchAuthConfig } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import { ALLOWED_DOMAIN } from '../utils/authRouting';

const GSI_SRC = 'https://accounts.google.com/gsi/client';
const CLIENT_ID_PATTERN = /^[0-9]+-[a-zA-Z0-9_]+\.apps\.googleusercontent\.com$/;

function loadGoogleSdk(timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) {
      resolve(window.google);
      return;
    }
    if (!document.querySelector(`script[src="${GSI_SRC}"]`)) {
      const script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    const started = Date.now();
    const timer = setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        clearInterval(timer);
        resolve(window.google);
      } else if (Date.now() - started >= timeoutMs) {
        clearInterval(timer);
        reject(new Error('Google sign-in could not load. Check your connection and try again.'));
      }
    }, 100);
  });
}

/**
 * Google Workspace sign-in. `available` is false when the server has no Google client configured,
 * so the screen can simply hide the button.
 */
export default function useGoogleSignIn({ onSuccess, rememberMe = true }) {
  const { loginGoogle } = useAuth();
  const [clientId, setClientId] = useState(() => {
    const fromEnv = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
    return CLIENT_ID_PATTERN.test(fromEnv) ? fromEnv : '';
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (clientId) return;
    let cancelled = false;
    fetchAuthConfig()
      .then((cfg) => {
        const id = (cfg?.google_client_id || '').trim();
        if (!cancelled && CLIENT_ID_PATTERN.test(id)) setClientId(id);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  const start = useCallback(async () => {
    setError(null);
    if (!clientId) return;
    setLoading(true);
    try {
      await loadGoogleSdk();
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: async (response) => {
          if (response.error) {
            setError(response.error_description || 'Google sign-in was cancelled.');
            setLoading(false);
            return;
          }
          try {
            const user = await loginGoogle({
              access_token: response.access_token,
              hd: ALLOWED_DOMAIN,
              remember_me: rememberMe,
            });
            onSuccess(user);
          } catch (err) {
            setError(err.response?.data?.detail || err.message || 'Google sign-in failed.');
          } finally {
            setLoading(false);
          }
        },
        error_callback: () => {
          setError('Google sign-in was closed before it finished.');
          setLoading(false);
        },
      });
      client.requestAccessToken({ prompt: 'select_account' });
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }, [clientId, loginGoogle, onSuccess, rememberMe]);

  return { available: Boolean(clientId), loading, error, start };
}
