import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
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
  useLoginMutation,
  useSendOtpMutation,
  useSignupMutation,
  useVerifyOtpMutation,
} from '../hooks/useOrders';
import { getApiErrorMessage } from '../lib/api';
import { DebugHealthScreen } from './AccountAndDebugScreens';

export const LoginScreen: React.FC = () => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [activeTab, setActiveTab] = useState<'password' | 'otp'>('password');

  // Sign In credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP State
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [countdown, setCountdown] = useState(0);

  // Sign Up Form (All 7 webapp fields)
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
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  const loginMutation = useLoginMutation();
  const signupMutation = useSignupMutation();
  const sendOtpMutation = useSendOtpMutation();
  const verifyOtpMutation = useVerifyOtpMutation();

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  // Sign In handler
  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    if (!email.trim() || !password) return;
    loginMutation.mutate({ email: email.trim(), password });
  };

  // Sign Up handler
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
          if (result.autoLoggedIn) return;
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
    verifyOtpMutation.isPending;

  const currentError =
    customError ||
    (loginMutation.isError && getApiErrorMessage(loginMutation.error)) ||
    (signupMutation.isError && getApiErrorMessage(signupMutation.error)) ||
    (verifyOtpMutation.isError && getApiErrorMessage(verifyOtpMutation.error));

  const isConnectivityError =
    typeof currentError === 'string' &&
    /unable to reach|cors|network|timeout/i.test(currentError);

  if (showDiagnostics) {
    return (
      <div className="min-h-screen bg-white px-4 py-8 flex justify-center items-center">
        <div className="w-full max-w-md">
          <DebugHealthScreen onBackFromGuest={() => setShowDiagnostics(false)} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col justify-between items-center px-6 py-8 sm:py-12">
      <div className="w-full max-w-sm sm:max-w-md flex flex-col items-center">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mt-2 mb-8">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center overflow-hidden shadow-sm border border-slate-100">
              <img src="/assets/aistudio/image_0c242d43.png" alt="SwiftShip" className="w-full h-full object-cover" />
            </div>
            <span className="font-display text-2xl font-black tracking-tight text-[#0F172A]">
              SwiftShip
            </span>
          </div>
          <p className="text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
            A Smart Logistics Partner
          </p>
        </div>

        {/* Headings */}
        <div className="w-full text-center mb-7">
          <h1 className="font-display text-3xl font-extrabold text-[#111827] tracking-tight mb-2">
            {authMode === 'signin'
              ? 'Welcome Back!'
              : authMode === 'signup'
              ? 'Create Account'
              : 'Reset Password'}
          </h1>
          <p className="text-sm font-medium text-[#6B7280]">
            {authMode === 'signin'
              ? 'Enter your details below'
              : authMode === 'signup'
              ? 'Fill in the information below'
              : 'Follow the steps to recover access'}
          </p>
        </div>

        {/* Feedback Banners */}
        {signupSuccessMsg && (
          <div className="w-full mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p className="font-medium leading-relaxed">{signupSuccessMsg}</p>
          </div>
        )}

        {currentError && (
          <div
            role="alert"
            className="w-full mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 font-medium leading-relaxed"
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
          <div className="w-full space-y-4">
            {/* Seamless Tab Toggle */}
            <div className="flex justify-center gap-6 mb-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('password');
                  setCustomError(null);
                }}
                className={`pb-1 border-b-2 transition ${
                  activeTab === 'password'
                    ? 'border-[#111827] text-[#111827]'
                    : 'border-transparent text-[#9CA3AF] hover:text-[#6B7280]'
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
                className={`pb-1 border-b-2 transition ${
                  activeTab === 'otp'
                    ? 'border-[#111827] text-[#111827]'
                    : 'border-transparent text-[#9CA3AF] hover:text-[#6B7280]'
                }`}
              >
                OTP Login
              </button>
            </div>

            {activeTab === 'password' ? (
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                {/* Email Input */}
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                    <Mail className="w-5 h-5 stroke-[1.5]" />
                  </div>
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="EMAIL ADDRESS"
                    className="w-full h-14 pl-12 pr-4 rounded-2xl bg-[#F0F2F5] text-sm text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
                  />
                </div>

                {/* Password Input */}
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                    <KeyRound className="w-5 h-5 stroke-[1.5]" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="PASSWORD"
                    className="w-full h-14 pl-12 pr-12 rounded-2xl bg-[#F0F2F5] text-sm text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#111827]"
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5 stroke-[1.5]" />
                    ) : (
                      <Eye className="w-5 h-5 stroke-[1.5]" />
                    )}
                  </button>
                </div>

                {/* Forgot Password Link with Correct Spelling */}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('forgot');
                      setCustomError(null);
                    }}
                    className="text-[11px] font-bold tracking-wider uppercase text-[#111827] hover:underline"
                  >
                    FORGOT YOUR PASSWORD?
                  </button>
                </div>

                {/* Log In Button */}
                <button
                  type="submit"
                  disabled={loginMutation.isPending}
                  className="w-full h-14 rounded-2xl bg-[#111111] hover:bg-black text-white text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-md shadow-black/10 mt-2"
                >
                  {loginMutation.isPending ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Signing In...</span>
                    </>
                  ) : (
                    <span>Log In</span>
                  )}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                {/* OTP Email Input */}
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                    <Mail className="w-5 h-5 stroke-[1.5]" />
                  </div>
                  <input
                    type="email"
                    required
                    disabled={otpSent && countdown > 0}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="REGISTERED EMAIL ADDRESS"
                    className="w-full h-14 pl-12 pr-4 rounded-2xl bg-[#F0F2F5] text-sm text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] disabled:opacity-75 transition"
                  />
                </div>

                {!otpSent ? (
                  <button
                    type="button"
                    onClick={() => void handleSendOtp()}
                    disabled={sendOtpMutation.isPending || !email.trim()}
                    className="w-full h-14 rounded-2xl bg-[#111111] hover:bg-black text-white text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-md shadow-black/10"
                  >
                    {sendOtpMutation.isPending ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Sending Code...</span>
                      </>
                    ) : (
                      <span>Send OTP Code</span>
                    )}
                  </button>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">Code sent to <strong>{email}</strong></span>
                    </div>

                    <div className="relative">
                      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                        <KeyRound className="w-5 h-5 stroke-[1.5]" />
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        autoFocus
                        required
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="• • • • • •"
                        className="w-full h-14 pl-12 pr-4 rounded-2xl bg-[#F0F2F5] text-base font-mono tracking-widest text-center text-[#111827] placeholder:text-[#9CA3AF] placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={verifyOtpMutation.isPending || otp.length < 4}
                      className="w-full h-14 rounded-2xl bg-[#111111] hover:bg-black text-white text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-md shadow-black/10"
                    >
                      {verifyOtpMutation.isPending ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <span>Verify &amp; Log In</span>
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
                        className="text-[#111827] font-bold disabled:text-[#9CA3AF]"
                      >
                        {countdown > 0 ? `Resend in ${countdown}s` : 'Resend Code'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        {/* SIGN UP VIEW */}
        {authMode === 'signup' && (
          <form onSubmit={handleSignupSubmit} className="w-full space-y-3.5">
            {/* Company Name */}
            <div className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                <Building className="w-5 h-5 stroke-[1.5]" />
              </div>
              <input
                type="text"
                required
                value={signupForm.companyName}
                onChange={(e) => setSignupForm({ ...signupForm, companyName: e.target.value })}
                placeholder="COMPANY NAME *"
                className="w-full h-13 pl-12 pr-4 rounded-2xl bg-[#F0F2F5] text-sm text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
              />
            </div>

            {/* GSTIN (Optional) */}
            <div className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                <FileText className="w-5 h-5 stroke-[1.5]" />
              </div>
              <input
                type="text"
                value={signupForm.gstin}
                onChange={(e) => setSignupForm({ ...signupForm, gstin: e.target.value.toUpperCase() })}
                placeholder="GSTIN NUMBER (OPTIONAL)"
                className="w-full h-13 pl-12 pr-4 rounded-2xl bg-[#F0F2F5] text-sm uppercase font-mono text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
              />
            </div>

            {/* Contact Person */}
            <div className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                <User className="w-5 h-5 stroke-[1.5]" />
              </div>
              <input
                type="text"
                required
                value={signupForm.name}
                onChange={(e) => setSignupForm({ ...signupForm, name: e.target.value })}
                placeholder="CONTACT PERSON NAME *"
                className="w-full h-13 pl-12 pr-4 rounded-2xl bg-[#F0F2F5] text-sm text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
              />
            </div>

            {/* Phone Number */}
            <div className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                <Phone className="w-5 h-5 stroke-[1.5]" />
              </div>
              <input
                type="tel"
                required
                value={signupForm.phoneNumber}
                onChange={(e) => setSignupForm({ ...signupForm, phoneNumber: e.target.value.replace(/[^\d+]/g, '') })}
                placeholder="PHONE NUMBER *"
                className="w-full h-13 pl-12 pr-4 rounded-2xl bg-[#F0F2F5] text-sm text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
              />
            </div>

            {/* Email (Login ID) */}
            <div className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                <Mail className="w-5 h-5 stroke-[1.5]" />
              </div>
              <input
                type="email"
                required
                value={signupForm.email}
                onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value.toLowerCase() })}
                placeholder="EMAIL (LOGIN ID) *"
                className="w-full h-13 pl-12 pr-4 rounded-2xl bg-[#F0F2F5] text-sm text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
              />
            </div>

            {/* Password */}
            <div className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                <Lock className="w-5 h-5 stroke-[1.5]" />
              </div>
              <input
                type={showSignupPassword ? 'text' : 'password'}
                required
                value={signupForm.password}
                onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                placeholder="PASSWORD (MIN 6 CHARS) *"
                className="w-full h-13 pl-12 pr-12 rounded-2xl bg-[#F0F2F5] text-sm text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
              />
              <button
                type="button"
                onClick={() => setShowSignupPassword((prev) => !prev)}
                aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#111827]"
              >
                {showSignupPassword ? (
                  <EyeOff className="w-5 h-5 stroke-[1.5]" />
                ) : (
                  <Eye className="w-5 h-5 stroke-[1.5]" />
                )}
              </button>
            </div>

            {/* PAN Number (Optional) */}
            <div className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                <CreditCard className="w-5 h-5 stroke-[1.5]" />
              </div>
              <input
                type="text"
                maxLength={10}
                value={signupForm.panNumber}
                onChange={(e) => setSignupForm({ ...signupForm, panNumber: e.target.value.toUpperCase() })}
                placeholder="PAN NUMBER (OPTIONAL)"
                className="w-full h-13 pl-12 pr-4 rounded-2xl bg-[#F0F2F5] text-sm uppercase font-mono text-[#111827] placeholder:text-[#9CA3AF] placeholder:font-medium placeholder:text-xs placeholder:tracking-wider focus:outline-none focus:ring-2 focus:ring-[#111827]/10 focus:bg-[#EAECEF] transition"
              />
            </div>

            {/* Sign Up Button */}
            <button
              type="submit"
              disabled={signupMutation.isPending}
              className="w-full h-14 rounded-2xl bg-[#111111] hover:bg-black text-white text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-md shadow-black/10 mt-3"
            >
              {signupMutation.isPending ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Registering...</span>
                </>
              ) : (
                <span>Sign Up</span>
              )}
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD VIEW */}
        {authMode === 'forgot' && (
          <div className="w-full space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900 space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-sm text-slate-900">Contact Your Administrator</p>
                  <p className="mt-1 leading-relaxed text-slate-700">
                    For accounts that sign in directly with email and password, password resets are handled directly by your admin in the SwiftShip panel.
                  </p>
                  <p className="mt-2 text-[11px] font-medium text-slate-600">
                    Admin Support: <a href="mailto:office@sendit.co.in" className="text-[#111827] underline font-bold">office@sendit.co.in</a>
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F9FAFB] p-4 text-xs text-slate-800 space-y-3">
              <div className="flex items-start gap-2.5">
                <Send className="w-4 h-4 text-[#111827] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">Instant Access via OTP Login</p>
                  <p className="mt-1 text-slate-600 leading-relaxed">
                    You can log in without a password right now using a 6-digit verification code sent to your registered email.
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
                className="w-full h-12 rounded-2xl bg-[#111111] hover:bg-black text-white text-xs font-bold tracking-wider uppercase flex items-center justify-center gap-2 transition shadow-sm"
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
              className="w-full h-12 rounded-2xl border border-[#E5E7EB] bg-white text-[#111827] font-semibold text-xs flex items-center justify-center hover:bg-[#F9FAFB]"
            >
              Back to Login
            </button>
          </div>
        )}
      </div>

      {/* Bottom Switcher */}
      <div className="mt-8 text-center">
        {authMode === 'signin' ? (
          <p className="text-xs text-[#6B7280]">
            Don't have an account?{' '}
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setCustomError(null);
              }}
              className="font-bold text-[#111827] hover:underline ml-1"
            >
              Sign Up
            </button>
          </p>
        ) : (
          <p className="text-xs text-[#6B7280]">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => {
                setAuthMode('signin');
                setCustomError(null);
              }}
              className="font-bold text-[#111827] hover:underline ml-1"
            >
              Log In
            </button>
          </p>
        )}
      </div>
    </div>
  );
};
