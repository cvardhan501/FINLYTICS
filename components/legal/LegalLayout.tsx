import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';

interface LegalLayoutProps {
  title: string;
  subtitle: string;
  lastUpdated: string;
  activePage: 'privacy' | 'terms';
  children: React.ReactNode;
}

export function LegalLayout({
  title,
  subtitle,
  lastUpdated,
  activePage,
  children,
}: LegalLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAF9] dark:bg-slate-950 text-gray-900 dark:text-slate-100">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-gray-200 dark:border-slate-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#187A4E] rounded-lg"
          >
            <div className="w-9 h-9 rounded-xl overflow-hidden border border-gray-100 dark:border-slate-800 shadow-xs shrink-0">
              <Image
                src="/logo.png"
                alt="Finalytics Logo"
                width={36}
                height={36}
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <span className="block text-sm font-extrabold tracking-tight text-gray-900 dark:text-white leading-none">
                FINLYTICS
              </span>
              <span className="block text-[10px] font-semibold text-[#187A4E] dark:text-emerald-400 mt-0.5">
                Track • Plan • Save • Grow
              </span>
            </div>
          </Link>

          <nav aria-label="Legal navigation" className="flex items-center gap-2 sm:gap-4 text-xs font-semibold">
            <Link
              href="/privacy"
              className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                activePage === 'privacy'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#187A4E] dark:text-emerald-400'
                  : 'text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800'
              }`}
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                activePage === 'terms'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-[#187A4E] dark:text-emerald-400'
                  : 'text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800'
              }`}
            >
              Terms of Service
            </Link>
            <Link
              href="/auth/login"
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#187A4E] hover:bg-[#13633F] text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>App Sign In</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <article className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 sm:p-10 space-y-8">
          <div className="border-b border-gray-100 dark:border-slate-800 pb-6 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#187A4E] dark:text-emerald-400">
              Finalytics Legal Documentation
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
              {title}
            </h1>
            <p className="text-sm text-gray-600 dark:text-slate-300 leading-relaxed">
              {subtitle}
            </p>
            <p className="text-xs text-gray-500 dark:text-slate-400 pt-1">
              Last updated: {lastUpdated} &bull; Application URL:{' '}
              <span className="font-medium text-gray-700 dark:text-slate-200">
                https://finlytics-blue.vercel.app
              </span>
            </p>
          </div>

          <div className="space-y-7 text-sm text-gray-700 dark:text-slate-300 leading-relaxed">
            {children}
          </div>
        </article>
      </main>

      <footer className="border-t border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500 dark:text-slate-400">
          <p>&copy; {new Date().getFullYear()} Finalytics. Personal Finance Management.</p>
          <div className="flex items-center gap-4 font-medium">
            <Link href="/privacy" className="hover:text-[#187A4E] dark:hover:text-emerald-400 transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#187A4E] dark:hover:text-emerald-400 transition-colors">
              Terms of Service
            </Link>
            <Link href="/auth/login" className="hover:text-[#187A4E] dark:hover:text-emerald-400 transition-colors">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
