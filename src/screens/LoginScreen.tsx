import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  Mail,
  Package,
  Phone,
  RefreshCw,
  Send,
  User,
} from 'lucide-react';
import {
  useGoogleLoginMutation,
  useLoginMutation,
  useSendOtpMutation,
  useSignupMutation,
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
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [activeTab, setActiveTab] = useState<'password' | 'otp'>('password');

  // Sign In State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP State
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [countdown, setCountdown] = useState(0);

  // Sign Up State (All 7 webapp fields)
  const [signupForm, setSignupForm] = useState({
    companyName: '',
    gstin: '',
    name: '',
    phoneNumber: '',
    email: '',
    password: '',
    panNumber: '',
  });
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupSuccessMsg, setSignupSuccessMsg] = useState<string | null>(null);

  // Feedback State
  const [customError, setCustomError] = useState<string | null>(null);
  const [googleReady, setGoogleReady] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  const googleBtnContainerRef = useRef<HTMLDivElement | null>(null);

  const loginMutation = useLoginMutation();
  const signupMutation = useSignupMutation();
  const sendOtpMutation = useSendOtpMutation();
  const verifyOtpMutation = useVerifyOtpMutation();
  const googleLoginMutation = useGoogleLoginMutation();

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const nativeShell = isCapacitorNative();

  useEffect(() => {
    if (nativeShell || authMode !== 'signin') return;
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
        const buttonWidth = Math.min(360, Math.max(240, containerWidth));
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
  }, [googleLoginMutation, nativeShell, authMode]);

  // Sign In handler
  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    if (!email.trim() || !password) return;
    loginMutation.mutate({ email: email.trim(), password });
  };

  // Sign Up handler matching Webapp
  const handleSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    setSignupSuccessMsg(null);

    const trimmedEmail = signupForm.email.trim().toLowerCase();
    if (!trimmedEmail) {
      setCustomError('Email address is required.');
      return;
    }
    if (!trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setCustomError('Please enter a valid email address.');
      return;
    }
    if (!signupForm.name.trim()) {
      setCustomError('Contact person name is required.');
      return;
    }
    if (!signupForm.companyName.trim()) {
      setCustomError('Company name is required.');
      return;
    }
    if (!signupForm.phoneNumber.trim()) {
      setCustomError('Phone number is required.');
      return;
    }
    if (!signupForm.password || signupForm.password.length < 6) {
      setCustomError('Password must be at least 6 characters long.');
      return;
    }

    signupMutation.mutate(
      {
        name: signupForm.name.trim(),
        email: trimmedEmail,
        password: signupForm.password,
        phoneNumber: signupForm.phoneNumber.trim(),
        companyName: signupForm.companyName.trim(),
        gstin: signupForm.gstin.trim() ? signupForm.gstin.trim().toUpperCase() : null,
        panNumber: signupForm.panNumber.trim() ? signupForm.panNumber.trim().toUpperCase() : null,
      },
      {
        onSuccess: (result) => {
          if (result.autoLoggedIn) {
            return;
          }
          setSignupSuccessMsg(
            'Merchant registered successfully. Sign in next to add your Manage Ecom Pickup Address.'
          );
          setEmail(trimmedEmail);
          setSignupForm({
            companyName: '',
            gstin: '',
            name: '',
            phoneNumber: '',
            email: '',
            password: '',
            panNumber: '',
          });
          setTimeout(() => {
            setAuthMode('signin');
            setActiveTab('password');
          }, 2000);
        },
        onError: (err) => {
          setCustomError(getApiErrorMessage(err) || 'Registration failed. Please try again.');
        },
      }
    );
  };

  // OTP handlers
  const handleSendOtp = async (targetEmail?: string) => {
    setCustomError(null);
    const trimmed = (targetEmail || email).trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setCustomError('Please enter a valid registered email address.');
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
      { email: email.trim().toLowerCase(), otp: trimmedOtp },
      {
        onError: (err) => {
          setCustomError(getApiErrorMessage(err) || 'Invalid or expired verification code.');
        },
      }
    );
  };

  const isPending =
    loginMutation.isPending ||
    signupMutation.isPending ||
    sendOtpMutation.isPending ||
    verifyOtpMutation.isPending ||
    googleLoginMutation.isPending;

  const currentError =
    customError ||
    (loginMutation.isError && getApiErrorMessage(loginMutation.error)) ||
    (signupMutation.isError && getApiErrorMessage(signupMutation.error)) ||
    (verifyOtpMutation.isError && getApiErrorMessage(verifyOtpMutation.error)) ||
    (googleLoginMutation.isError && getApiErrorMessage(googleLoginMutation.error));

  const isConnectivityError =
    typeof currentError === 'string' &&
    /unable to reach|cors|network|timeout/i.test(currentError);

  if (showDiagnostics) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 flex justify-center items-center">
        <div className="w-full max-w-2xl">
          <DebugHealthScreen onBackFromGuest={() => setShowDiagnostics(false)} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center items-center px-4 py-8 sm:px-6">
      <div className={`w-full ${authMode === 'signup' ? 'max-w-xl' : 'max-w-md'} bg-white rounded-3xl border border-[#E2E8F0] shadow-xl shadow-slate-100 p-6 sm:p-8 transition-all`}>
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#2563EB] to-[#3B82F6] flex items-center justify-center text-white shadow-lg shadow-blue-500/25 mb-3">
            <Package className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            SwiftShip
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5 font-medium">
            Merchant Logistics &amp; Shipping Portal
          </p>
        </div>

        {/* Mode Selector Pill Toggle */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0] mb-6">
          <button
            type="button"
            onClick={() => {
              setAuthMode('signin');
              setCustomError(null);
            }}
            className={`min-h-[42px] rounded-xl text-xs font-semibold transition ${
              authMode === 'signin'
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('signup');
              setCustomError(null);
            }}
            className={`min-h-[42px] rounded-xl text-xs font-semibold transition ${
              authMode === 'signup'
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Global Feedback Banner */}
        {signupSuccessMsg && (
          <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p className="font-medium leading-relaxed">{signupSuccessMsg}</p>
          </div>
        )}

        {currentError && (
          <div
            role="alert"
            className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 font-medium leading-relaxed"
          >
            <p>{currentError}</p>
            {isConnectivityError && (
              <button
                type="button"
                onClick={() => setShowDiagnostics(true)}
                className="mt-2 inline-flex items-center text-[11px] font-semibold text-rose-800 underline underline-offset-2 hover:text-rose-950"
              >
                Run Connection Diagnostic
              </button>
            )}
          </div>
        )}

        {/* SIGN IN VIEW */}
        {authMode === 'signin' && (
          <div className="space-y-5">
            {/* Password vs OTP Mode Tabs */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('password');
                  setCustomError(null);
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition ${
                  activeTab === 'password'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Password Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('otp');
                  setCustomError(null);
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition ${
                  activeTab === 'otp'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                OTP Login
              </button>
            </div>

            {activeTab === 'password' ? (
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="username"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-xs font-semibold text-[#334155]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('forgot');
                        setCustomError(null);
                      }}
                      className="text-xs text-[#2563EB] hover:text-[#1D4ED8] font-semibold"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-12 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginMutation.isPending}
                  className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99] transition shadow-md shadow-blue-500/15"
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
            ) : (
              <div className="space-y-4">
                <div>
                  <label htmlFor="otp-email" className="block text-xs font-semibold text-[#334155] mb-1.5">
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="otp-email"
                      type="email"
                      required
                      disabled={otpSent && countdown > 0}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white disabled:opacity-75 transition"
                    />
                  </div>
                </div>

                {!otpSent ? (
                  <button
                    type="button"
                    onClick={() => void handleSendOtp()}
                    disabled={sendOtpMutation.isPending || !email.trim()}
                    className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99] transition shadow-md shadow-blue-500/15"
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
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">Code sent to <strong>{email}</strong></span>
                    </div>

                    <div>
                      <label htmlFor="otp-code" className="block text-xs font-semibold text-[#334155] mb-1.5">
                        6-Digit Verification Code
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                          className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-4 text-base font-mono tracking-widest text-[#0F172A] placeholder:text-[#94A3B8] placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition text-center"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={verifyOtpMutation.isPending || otp.length < 4}
                      className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99] transition shadow-md shadow-blue-500/15"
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
                        className="text-[#64748B] hover:text-[#0F172A] font-medium"
                      >
                        Change Email
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSendOtp()}
                        disabled={countdown > 0 || sendOtpMutation.isPending}
                        className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold disabled:text-[#94A3B8]"
                      >
                        {countdown > 0 ? `Resend in ${countdown}s` : 'Resend Code'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Divider */}
            <div className="relative flex items-center justify-center my-4">
              <div className="border-t border-[#E2E8F0] w-full" />
              <span className="bg-white px-3 text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider absolute">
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
                        setCustomError('Google Sign-In in native APK requires signing in via Email & Password or OTP.');
                      } else {
                        setCustomError('Google Identity service is initializing. Please try again.');
                      }
                    }}
                    disabled={isPending}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#334155] flex items-center justify-center gap-3 transition shadow-xs"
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
                    <span>Sign in with Google</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SIGN UP VIEW (Webapp Parity Form) */}
        {authMode === 'signup' && (
          <form onSubmit={handleSignupSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="signup-company" className="block text-xs font-semibold text-[#334155] mb-1">
                  Company Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-company"
                    type="text"
                    required
                    value={signupForm.companyName}
                    onChange={(e) => setSignupForm({ ...signupForm, companyName: e.target.value })}
                    placeholder="Sendit Logistics"
                    className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-3.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signup-gstin" className="block text-xs font-semibold text-[#334155] mb-1">
                  GSTIN Number (Optional)
                </label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-gstin"
                    type="text"
                    value={signupForm.gstin}
                    onChange={(e) => setSignupForm({ ...signupForm, gstin: e.target.value.toUpperCase() })}
                    placeholder="29AAAAA0000A1Z5"
                    className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-3.5 text-xs uppercase font-mono text-[#0F172A] placeholder:text-[#94A3B8] placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signup-name" className="block text-xs font-semibold text-[#334155] mb-1">
                  Contact Person <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-name"
                    type="text"
                    required
                    value={signupForm.name}
                    onChange={(e) => setSignupForm({ ...signupForm, name: e.target.value })}
                    placeholder="Shiva Shankar"
                    className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-3.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signup-phone" className="block text-xs font-semibold text-[#334155] mb-1">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-phone"
                    type="tel"
                    required
                    value={signupForm.phoneNumber}
                    onChange={(e) => setSignupForm({ ...signupForm, phoneNumber: e.target.value.replace(/[^\d+]/g, '') })}
                    placeholder="9876543210"
                    className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-3.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signup-email" className="block text-xs font-semibold text-[#334155] mb-1">
                  Email (Login ID) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-email"
                    type="email"
                    required
                    value={signupForm.email}
                    onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value.toLowerCase() })}
                    placeholder="name@company.com"
                    className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-3.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signup-pan" className="block text-xs font-semibold text-[#334155] mb-1">
                  PAN Number (Optional)
                </label>
                <div className="relative">
                  <CreditCard className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-pan"
                    type="text"
                    maxLength={10}
                    value={signupForm.panNumber}
                    onChange={(e) => setSignupForm({ ...signupForm, panNumber: e.target.value.toUpperCase() })}
                    placeholder="ABCDE1234F"
                    className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-3.5 text-xs uppercase font-mono text-[#0F172A] placeholder:text-[#94A3B8] placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-semibold text-[#334155] mb-1">
                Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="signup-password"
                  type={showSignupPassword ? 'text' : 'password'}
                  required
                  value={signupForm.password}
                  onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                  placeholder="At least 6 characters"
                  className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-11 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] focus:bg-white transition"
                />
                <button
                  type="button"
                  onClick={() => setShowSignupPassword((prev) => !prev)}
                  aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A]"
                >
                  {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signupMutation.isPending}
              className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.99] transition shadow-md shadow-blue-500/15 mt-2"
            >
              {signupMutation.isPending ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Registering Merchant...</span>
                </>
              ) : (
                <>
                  <span>Create Merchant Account</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD VIEW (Webapp Parity Guidance & Instant OTP Bypass) */}
        {authMode === 'forgot' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900 space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-sm text-slate-900">Contact your Administrator</p>
                  <p className="mt-1 leading-relaxed text-slate-700">
                    For accounts that sign in directly with email and password, password resets are handled directly by your admin in the SwiftShip admin panel.
                  </p>
                  <p className="mt-2 text-[11px] font-medium text-slate-600">
                    Support Contact: <a href="mailto:office@sendit.co.in" className="text-[#2563EB] underline font-semibold">office@sendit.co.in</a>
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-800 space-y-3">
              <div className="flex items-start gap-2.5">
                <Send className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">Instant Access via OTP Login</p>
                  <p className="mt-1 text-slate-600 leading-relaxed">
                    You don’t need to wait for a password reset. You can sign in immediately using a one-time verification code sent to your registered email.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setActiveTab('otp');
                  setCustomError(null);
                  if (email.trim()) {
                    void handleSendOtp(email);
                  }
                }}
                className="w-full h-11 rounded-xl bg-[#2563EB] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition shadow-sm"
              >
                <KeyRound className="w-4 h-4" />
                <span>{email.trim() ? `Send OTP to ${email}` : 'Sign In via OTP Instead'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setAuthMode('signin');
                setActiveTab('password');
                setCustomError(null);
              }}
              className="w-full h-11 rounded-xl border border-[#CBD5E1] bg-white text-[#334155] font-semibold text-xs flex items-center justify-center hover:bg-[#F8FAFC]"
            >
              Return to Password Login
            </button>
          </div>
        )}

        {/* Footer info */}
        <p className="text-center text-[10px] text-[#94A3B8] mt-6 leading-relaxed">
          By continuing, you agree to SwiftShip Merchant Terms of Service &amp; Privacy Policy.
        </p>
      </div>
    </div>
  );
};
