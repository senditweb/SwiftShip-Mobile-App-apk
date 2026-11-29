import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Package,
  RefreshCw,
} from 'lucide-react';
import {
  useGoogleLoginMutation,
  useLoginMutation,
  useSendOtpMutation,
  useVerifyOtpMutation,
} from '../hooks/useOrders';
import { getApiErrorMessage, isCapacitorNative } from '../lib/api';
import { DebugHealthScreen } from './AccountAndDebugScreens';

const GOOGLE_CLIENT_ID = '720935302133-utd2asf5upbcl79p5f0hn89sj292e3vl.apps.googleusercontent.com';

interface GoogleResponse {
  credential?: string;
  select_by?: string;
}

interface GoogleIdentityServices {
  accounts?: {
    id?: {
      initialize: (config: {
        client_id: string;
        callback: (response: GoogleResponse) => void;
        auto_select?: boolean;
        cancel_on_tap_outside?: boolean;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          type?: 'standard' | 'icon';
          theme?: 'outline' | 'filled_blue' | 'filled_black';
          size?: 'large' | 'medium' | 'small';
          text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
          shape?: 'rectangular' | 'pill' | 'circle' | 'square';
          width?: number | string;
        }
      ) => void;
      prompt?: () => void;
      cancel?: () => void;
    };
  };
}

function getGoogleId() {
  if (typeof window === 'undefined') return undefined;
  const win = window as unknown as { google?: GoogleIdentityServices };
  return win.google?.accounts?.id;
}

export const LoginScreen: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [customError, setCustomError] = useState<string | null>(null);
  const [googleReady, setGoogleReady] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  const googleBtnContainerRef = useRef<HTMLDivElement | null>(null);

  const loginMutation = useLoginMutation();
  const sendOtpMutation = useSendOtpMutation();
  const verifyOtpMutation = useVerifyOtpMutation();
  const googleLoginMutation = useGoogleLoginMutation();

  // Countdown timer for OTP resend
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  // Google Identity Services button setup (web browsers only; blocked in native WebViews)
  const nativeShell = isCapacitorNative();

  useEffect(() => {
    if (nativeShell) return;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const setupGoogle = () => {
      const googleId = getGoogleId();
      if (!googleId || !googleBtnContainerRef.current) {
        return false;
      }

      try {
        googleId.cancel?.();
        googleId.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response: GoogleResponse) => {
            if (!response.credential) {
              setCustomError('Google credential was not returned. Please try again.');
              return;
            }
            setCustomError(null);
            googleLoginMutation.mutate(
              { idToken: response.credential },
              {
                onError: (err) => {
                  const msg = getApiErrorMessage(err);
                  if (msg.toLowerCase().includes('password')) {
                    setCustomError('This email is registered with password. Please sign in with email & password.');
                  } else {
                    setCustomError(msg || 'Google authentication failed.');
                  }
                },
              }
            );
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        googleBtnContainerRef.current.innerHTML = '';
        const containerWidth = googleBtnContainerRef.current.clientWidth || 280;
        const buttonWidth = Math.min(320, Math.max(220, containerWidth));
        googleId.renderButton(googleBtnContainerRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          width: buttonWidth,
        });

        setGoogleReady(true);
        return true;
      } catch (err) {
        console.error('Failed to initialize Google Sign-In:', err);
        return false;
      }
    };

    if (!setupGoogle()) {
      intervalId = setInterval(() => {
        if (setupGoogle() && intervalId) {
          clearInterval(intervalId);
        }
      }, 350);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
      try {
        getGoogleId()?.cancel?.();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [googleLoginMutation, nativeShell]);

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    if (!email.trim() || !password) return;
    loginMutation.mutate({ email: email.trim(), password });
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setCustomError(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setCustomError('Please enter your email address to receive an OTP.');
      return;
    }
    if (!trimmed.includes('@')) {
      setCustomError('Please enter a valid email address.');
      return;
    }

    sendOtpMutation.mutate(
      { email: trimmed },
      {
        onSuccess: () => {
          setOtpSent(true);
          setCountdown(60);
          setCustomError(null);
        },
        onError: (err) => {
          setCustomError(getApiErrorMessage(err) || 'Failed to send OTP. Please try again.');
        },
      }
    );
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    const trimmedOtp = otp.trim();
    if (!trimmedOtp || trimmedOtp.length < 4) {
      setCustomError('Please enter the 6-digit verification code.');
      return;
    }

    verifyOtpMutation.mutate(
      { email: email.trim(), otp: trimmedOtp },
      {
        onError: (err) => {
          setCustomError(getApiErrorMessage(err) || 'Invalid or expired OTP code.');
        },
      }
    );
  };

  const isPending =
    loginMutation.isPending ||
    sendOtpMutation.isPending ||
    verifyOtpMutation.isPending ||
    googleLoginMutation.isPending;

  const currentError =
    customError ||
    (loginMutation.isError && getApiErrorMessage(loginMutation.error)) ||
    (verifyOtpMutation.isError && getApiErrorMessage(verifyOtpMutation.error)) ||
    (googleLoginMutation.isError && getApiErrorMessage(googleLoginMutation.error));

  const isConnectivityError =
    typeof currentError === 'string' &&
    /unable to reach|cors|network|timeout/i.test(currentError);

  if (showDiagnostics) {
    return (
      <div className="min-h-screen bg-[#F5F6FA] px-4 py-6 sm:px-6 flex justify-center">
        <div className="w-full max-w-2xl">
          <DebugHealthScreen onBackFromGuest={() => setShowDiagnostics(false)} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F6FA] flex flex-col justify-center items-center px-4 py-8 sm:px-6">
      {/* Centered Native App Card */}
      <div className="w-full max-w-sm sm:max-w-md bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-8 shadow-sm">
        {/* App Identity */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#2563EB] to-[#3B82F6] flex items-center justify-center text-white shadow-md shadow-blue-500/20 mb-3">
            <Package className="w-7 h-7" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
            SwiftShip
          </h1>
          <p className="text-xs text-[#6B7280] mt-1">
            Merchant Logistics &amp; Shipping Portal
          </p>
        </div>

        {/* Tab Toggle: Password vs OTP */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F5F6FA] border border-[#E5E7EB] mb-5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('password');
              setCustomError(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition ${
              activeTab === 'password'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            Password
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('otp');
              setCustomError(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition ${
              activeTab === 'otp'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            OTP Login
          </button>
        </div>

        {/* Error Alert */}
        {currentError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 font-medium leading-relaxed"
          >
            <p>{currentError}</p>
            {isConnectivityError && (
              <button
                type="button"
                onClick={() => setShowDiagnostics(true)}
                className="mt-1.5 inline-flex items-center text-[11px] font-semibold text-rose-800 underline underline-offset-2 hover:text-rose-950"
              >
                Run Connection Diagnostic
              </button>
            )}
          </div>
        )}

        {/* PASSWORD LOGIN FORM */}
        {activeTab === 'password' && (
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[#374151] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full h-11 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] pl-10 pr-3.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/25 focus:border-[#3B82F6] focus:bg-white transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-xs font-medium text-[#374151]">
                  Password
                </label>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-11 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] pl-10 pr-11 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/25 focus:border-[#3B82F6] focus:bg-white transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#111827]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginMutation.isPending}
              className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99] transition shadow-xs mt-1"
            >
              {loginMutation.isPending ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* OTP LOGIN FORM */}
        {activeTab === 'otp' && (
          <div className="space-y-4">
            <div>
              <label htmlFor="otp-email" className="block text-xs font-medium text-[#374151] mb-1.5">
                Registered Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="otp-email"
                  type="email"
                  required
                  disabled={otpSent && countdown > 0}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full h-11 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] pl-10 pr-3.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/25 focus:border-[#3B82F6] focus:bg-white disabled:opacity-75 transition"
                />
              </div>
            </div>

            {!otpSent ? (
              <button
                type="button"
                onClick={() => void handleSendOtp()}
                disabled={sendOtpMutation.isPending || !email.trim()}
                className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99] transition shadow-xs mt-1"
              >
                {sendOtpMutation.isPending ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Sending Code...</span>
                  </>
                ) : (
                  <>
                    <span>Send Verification Code</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4 pt-1">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">Code sent to <strong>{email}</strong></span>
                </div>

                <div>
                  <label htmlFor="otp-code" className="block text-xs font-medium text-[#374151] mb-1.5">
                    6-Digit Verification Code
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      autoFocus
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="• • • • • •"
                      className="w-full h-11 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] pl-10 pr-3.5 text-base font-mono tracking-widest text-[#111827] placeholder:text-[#9CA3AF] placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/25 focus:border-[#3B82F6] focus:bg-white transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={verifyOtpMutation.isPending || otp.length < 4}
                  className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99] transition shadow-xs"
                >
                  {verifyOtpMutation.isPending ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify &amp; Sign In</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtp('');
                    }}
                    className="text-[#6B7280] hover:text-[#111827] font-medium"
                  >
                    Change Email
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendOtp()}
                    disabled={countdown > 0 || sendOtpMutation.isPending}
                    className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold disabled:text-[#9CA3AF]"
                  >
                    {countdown > 0 ? `Resend in ${countdown}s` : 'Resend Code'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Divider */}
        <div className="relative flex items-center justify-center my-5">
          <div className="border-t border-[#E5E7EB] w-full" />
          <span className="bg-white px-3 text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider absolute">
            or
          </span>
        </div>

        {/* Google Sign-In */}
        <div className="space-y-2">
          <div className="flex justify-center min-h-[44px] items-center">
            <div ref={googleBtnContainerRef} className="w-full flex justify-center" />
            {!googleReady && (
              <button
                type="button"
                onClick={() => {
                  const googleId = getGoogleId();
                  if (googleId?.prompt) {
                    googleId.prompt();
                  } else if (nativeShell) {
                    // On native Android APK without GIS SDK loaded in webview, direct user to email/password or open auth web view
                    setCustomError('Google Sign-In in native APK requires signing in via Email & Password or OTP.');
                  } else {
                    setCustomError('Google Identity service is initializing. Please try again.');
                  }
                }}
                disabled={isPending}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-xs font-semibold text-[#374151] flex items-center justify-center gap-2.5 transition shadow-xs"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            )}
          </div>
        </div>

        {/* Legal note */}
        <p className="text-center text-[11px] text-[#9CA3AF] mt-6 leading-relaxed">
          By signing in, you agree to SwiftShip Merchant Terms of Service and Privacy Policy.
        </p>
      </div>
    </div>
  );
};
