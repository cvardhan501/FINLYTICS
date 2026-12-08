'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

interface SiteFooterProps {
  className?: string;
  showLegalLinks?: boolean;
  showSignInLink?: boolean;
}

export function SiteFooter({
  className = '',
  showLegalLinks = true,
  showSignInLink = false,
}: SiteFooterProps) {
  const footerRef = useRef<HTMLElement | null>(null);
  const [hasEntered, setHasEntered] = useState(false);

  useEffect(() => {
    const el = footerRef.current;
    if (!el) return;

    const triggerEnter = () => {
      setHasEntered(true);
    };

    if (
      typeof window !== 'undefined' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        !('IntersectionObserver' in window))
    ) {
      const immediateTimer = window.setTimeout(triggerEnter, 0);
      return () => window.clearTimeout(immediateTimer);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          triggerEnter();
          observer.disconnect();
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px -8px 0px' }
    );

    observer.observe(el);

    // Guarantee visibility even inside custom scroll containers or slow paint frames
    const safetyTimer = window.setTimeout(() => {
      triggerEnter();
      observer.disconnect();
    }, 650);

    return () => {
      observer.disconnect();
      window.clearTimeout(safetyTimer);
    };
  }, []);

  return (
    <footer
      ref={footerRef}
      aria-label="FINLYTICS footer"
      className={`w-full border-t border-gray-200/80 dark:border-slate-800/80 bg-transparent mt-8 sm:mt-10 ${
        hasEntered ? 'finlytics-footer-enter' : 'finlytics-footer-pre'
      } ${className}`.trim()}
    >
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-6 space-y-3">
        {/* First Row: Brand (Left) & Legal Links (Right) */}
        <div className="flex flex-col gap-2 min-[481px]:flex-row min-[481px]:items-center min-[481px]:justify-between min-[481px]:gap-4">
          <div className={hasEntered ? 'finlytics-footer-brand-enter' : ''}>
            <span className="inline-flex items-center gap-2 text-sm sm:text-[15px] font-extrabold tracking-tight text-gray-900 dark:text-white">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#187A4E] dark:bg-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span>FINLYTICS</span>
            </span>
          </div>

          {showLegalLinks && (
            <nav
              aria-label="Legal and navigation links"
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-gray-600 dark:text-slate-300"
            >
              <Link
                href="/privacy"
                className="finlytics-footer-link min-h-[36px] min-[481px]:min-h-[28px] inline-flex items-center px-1 -mx-1 hover:text-[#187A4E] dark:hover:text-emerald-400 active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#187A4E] dark:focus-visible:ring-emerald-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 rounded-sm"
              >
                Privacy Policy
              </Link>
              <Link
                href="/terms"
                className="finlytics-footer-link min-h-[36px] min-[481px]:min-h-[28px] inline-flex items-center px-1 -mx-1 hover:text-[#187A4E] dark:hover:text-emerald-400 active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#187A4E] dark:focus-visible:ring-emerald-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 rounded-sm"
              >
                Terms of Service
              </Link>
              {showSignInLink && (
                <Link
                  href="/auth/login"
                  className="finlytics-footer-link min-h-[36px] min-[481px]:min-h-[28px] inline-flex items-center px-1 -mx-1 hover:text-[#187A4E] dark:hover:text-emerald-400 active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#187A4E] dark:focus-visible:ring-emerald-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 rounded-sm"
                >
                  Sign In
                </Link>
              )}
            </nav>
          )}
        </div>

        {/* Subtle Animated Divider */}
        <div
          aria-hidden="true"
          className={`h-px w-full bg-gray-200/90 dark:bg-slate-800/90 ${
            hasEntered ? 'finlytics-footer-divider-enter' : 'finlytics-footer-divider'
          }`}
        />

        {/* Second Row: Description (Left) & Developer Credit (Right) */}
        <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between md:gap-4">
          <p className="text-xs text-gray-500 dark:text-slate-400 leading-relaxed">
            Loan Statement &amp; Payment History
          </p>
          <p
            className={`text-[11px] sm:text-xs font-semibold tracking-wider text-[#187A4E] dark:text-emerald-400 leading-relaxed whitespace-pre-wrap break-words ${
              hasEntered ? 'finlytics-footer-credit-enter' : ''
            }`}
          >
            {'DESIGNED & DEVELOPED BY C  VISHNU VARDHAN'}
          </p>
        </div>

        {/* Third Row: Copyright */}
        <p
          className={`text-[11px] text-gray-400 dark:text-slate-500 leading-relaxed ${
            hasEntered ? 'finlytics-footer-copy-enter' : ''
          }`}
        >
          © 2026 C VISHNU VARDHAN. ALL RIGHTS RESERVED.
        </p>
      </div>
    </footer>
  );
}
