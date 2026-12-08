'use client';

import React, { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { Mail, ArrowLeft, Send, CheckCircle2, AlertCircle, RotateCcw, Loader2 } from 'lucide-react';
import {
  ForgotPasswordStatus,
  submitForgotPasswordRequest,
  validateAndNormalizeEmail,
} from '@/lib/auth/forgotPasswordClient';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { Toast, ToastState } from '@/components/common/Toast';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<ForgotPasswordStatus>('idle');
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successRunId, setSuccessRunId] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const isSubmittingRef = useRef(false);
  const toastSeqRef = useRef(0);

  const isLoading = status === 'loading';
  const isSuccess = status === 'success' && Boolean(successMsg);

  const showToast = useCallback((variant: ToastState['variant'], message: string) => {
    toastSeqRef.current += 1;
    setToast({
      id: toastSeqRef.current,
      variant,
      message,
    });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const runSubmit = async () => {
    if (isSubmittingRef.current || status === 'loading') {
      return;
    }

    const validation = validateAndNormalizeEmail(email);
    if (!validation.valid) {
      setSuccessMsg('');
      setErrorMsg(validation.error);
      setStatus('error');
      showToast('error', validation.error);
      return;
    }

    // Reflect normalized email consistently in the input
    setEmail(validation.email);

    isSubmittingRef.current = true;
    setStatus('loading');
    setSuccessMsg('');
    setErrorMsg('');
    setToast(null);

    try {
      const outcome = await submitForgotPasswordRequest(validation.email);

      if (outcome.status === 'success') {
        setSuccessRunId((prev) => prev + 1);
        setSuccessMsg(outcome.message);
        setStatus('success');
        showToast('success', outcome.message);
      } else {
        setSuccessMsg('');
        setErrorMsg(outcome.message);
        setStatus('error');
        showToast('error', outcome.message);
      }
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSubmit();
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] dark:bg-slate-950 flex flex-col justify-center items-center p-4">
      <Toast toast={toast} onDismiss={dismissToast} />

      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
        <div>
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-3 overflow-hidden shadow-md border border-gray-100 dark:border-slate-800">
            <img src="/logo.png" alt="FINLYTICS Logo" className="w-full h-full object-contain" />
          </div>
          <Link
            href="/auth/login"
            className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-slate-200 mb-4"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Sign In
          </Link>
          <h1 className="text-xl font-extrabold text-gray-900 dark:text-white">Forgot Password</h1>
          <p className="text-xs text-gray-500 mt-1">
            Enter your registered email address to receive a secure password reset link.
          </p>
        </div>

        {/* Success Card: rendered strictly after HTTP 200 + success: true, animates once */}
        {isSuccess ? (
          <div
            key={successRunId}
            className="p-6 bg-emerald-50/80 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl text-center space-y-3"
          >
            <div className="w-14 h-14 bg-emerald-500 text-white rounded-full flex items-center justify-center mx-auto shadow-md animate-success-pop">
              <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
            </div>
            <h3 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
              Email Sent
            </h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed font-medium">
              {successMsg}
            </p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
              Check your inbox and spam folder. The reset link is valid for 15 minutes.
            </p>
            <div className="pt-2">
              <Link
                href="/auth/login"
                className="inline-block px-4 py-2 bg-[#187A4E] text-white font-bold text-xs rounded-lg shadow-xs hover:bg-[#13633F] transition-colors"
              >
                Return to Sign In
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4 text-xs">
            <div>
              <label
                htmlFor="forgot-password-email"
                className="block font-semibold text-gray-700 dark:text-slate-300 mb-1"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  id="forgot-password-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  className="w-full pl-9 pr-3 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#187A4E] disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* Inline Error Banner with Retry action */}
            {status === 'error' && errorMsg && (
              <div
                role="alert"
                className="p-3 bg-red-50 text-red-800 dark:bg-red-950/70 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-lg font-medium flex items-start justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={runSubmit}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-md bg-red-100 hover:bg-red-200 dark:bg-red-900/50 dark:hover:bg-red-900 text-red-800 dark:text-red-200 font-semibold transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              aria-busy={isLoading}
              className="w-full py-3 bg-[#187A4E] hover:bg-[#13633F] text-white font-bold text-sm rounded-lg shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Send Reset Link</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
      <SiteFooter className="mt-8 bg-transparent border-t-0" />
    </div>
  );
}
