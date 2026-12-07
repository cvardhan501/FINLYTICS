import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalLayout } from '@/components/legal/LegalLayout';

export const metadata: Metadata = {
  title: 'Privacy Policy — FINLYTICS',
  description:
    'Learn how Finalytics collects, stores, uses, and protects your account and personal financial information.',
};

const SUPPORT_EMAIL = 'nexora.projecthub2026@gmail.com';

export default function PrivacyPolicyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      subtitle="This Privacy Policy explains what information Finalytics collects, how it is stored and used, and how you can contact us regarding your privacy or data deletion."
      lastUpdated="December 8, 2026"
      activePage="privacy"
    >
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          1. Overview and Scope
        </h2>
        <p>
          Finalytics (accessible at{' '}
          <span className="font-medium text-gray-900 dark:text-slate-100">
            https://finlytics-blue.vercel.app
          </span>
          ) is a personal finance web application and Progressive Web App (PWA) for tracking
          expenses, income, budgets, savings goals, loans, bills, subscriptions, net worth, and
          personal financial notes. This Privacy Policy describes how data is handled within the
          Finalytics application.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          2. Information We Collect and Store
        </h2>
        <p>We collect and store only the information you provide when using Finalytics:</p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Account &amp; Profile Information:</strong> Your name, email address (normalized
            to lowercase), password hash, optional profile image URL, preferred currency (default
            INR; supports INR, USD, EUR, GBP), timezone, UI preferences (dark mode, compact view),
            in-app notification preferences, account creation/update timestamps, and last login
            timestamp.
          </li>
          <li>
            <strong>Personal Financial Records You Enter:</strong> Accounts and balances, income and
            expense transactions (amounts, categories, payment methods, dates, times, descriptions,
            notes, and optional receipt URLs), budgets, savings goals, savings contributions and
            transactions, loans and loan repayments, recurring transactions, bills and
            subscriptions, assets, liabilities (including optional notes or attachment text), ledger
            contacts (person name and optional phone, email, or notes if you enter them in your
            debt/loan ledger), custom categories, private Financial Log Book entries, and in-app
            notifications.
          </li>
          <li>
            <strong>Password-Reset &amp; Rate-Limiting Metadata:</strong> Temporary SHA-256 hashes of
            password-reset tokens, expiration timestamps, used status flags, and short-lived
            in-memory request timestamps per IP address and email address used solely to enforce
            rate limits on password-reset requests.
          </li>
          <li>
            <strong>Legacy Account Migration Data:</strong> If you use the legacy restoration flow
            (<Link href="/restore-account" className="text-[#187A4E] dark:text-emerald-400 underline">/restore-account</Link>),
            your legacy username and credentials are checked to migrate your prior financial
            records to your email-based Finalytics account and record migration status counts.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          3. How Your Information Is Processed
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Core Personal Finance Functionality:</strong> To authenticate your account,
            isolate your database records by your user ID, calculate balances, net worth, loan
            interest, budget progress, and savings totals, and create in-app reminders and
            notifications.
          </li>
          <li>
            <strong>Deterministic Server-Side Insights (No External AI APIs):</strong> In-app
            financial insights and alert wording are generated deterministically on the Finalytics
            server directly from your stored transactions, budgets, and loans. Finalytics does{' '}
            <strong>not</strong> send your personal or financial records to external third-party AI
            or LLM services.
          </li>
          <li>
            <strong>Transactional Account Emails Only:</strong> Your email address is used to send
            password-reset links when requested. In-app financial reminders are stored inside the
            application&apos;s Notifications feed rather than sent by email. Finalytics does not use
            your email address for promotional campaigns or third-party marketing.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          4. Authentication, Cookies, Logout, and Browser Storage
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Session Cookie:</strong> Upon sign-in or registration, Finalytics sets an
            HTTP-only authentication cookie (
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              expense_tracker_auth
            </code>
            ) storing a signed JSON Web Token (JWT) containing your user ID, email, name, and
            currency preference, valid for 7 days. It is configured with{' '}
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              httpOnly
            </code>
            ,{' '}
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              sameSite: lax
            </code>
            , and{' '}
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              secure
            </code>{' '}
            (in production).
          </li>
          <li>
            <strong>No Advertising or Behavioral Tracking:</strong> Finalytics does not use
            advertising cookies, ad networks, or third-party behavioral tracking scripts.
          </li>
          <li>
            <strong>Offline Storage &amp; Service Worker Cache:</strong> If you add transactions
            while offline, drafts are saved locally in your browser&apos;s IndexedDB (
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              finlytics_db
            </code>
            ) until synced back to the server when online. The PWA Service Worker caches static
            assets and page shells while bypassing cache for{' '}
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              /api/*
            </code>{' '}
            endpoints.
          </li>
          <li>
            <strong>What Happens on Logout:</strong> Signing out invalidates the{' '}
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              expense_tracker_auth
            </code>{' '}
            cookie and clears{' '}
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              localStorage
            </code>{' '}
            and{' '}
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              sessionStorage
            </code>
            . Any unsynced offline transaction drafts stored in your browser&apos;s IndexedDB remain
            in that browser until synced or cleared through your browser&apos;s site-data settings.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          5. Password-Reset Emails &amp; Google Gmail API
        </h2>
        <p>
          When a password reset is requested at{' '}
          <Link href="/auth/forgot-password" className="text-[#187A4E] dark:text-emerald-400 underline">
            /auth/forgot-password
          </Link>
          :
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            The backend generates a 32-byte cryptographically random token, stores only its SHA-256
            hash in MongoDB, and sets a 15-minute expiration. Raw reset tokens are never stored in
            the database.
          </li>
          <li>
            Tokens are single-use and are invalidated upon password reset, when a newer token is
            created for the same account, or if email sending fails.
          </li>
          <li>
            Rate limiting (by IP address and email address) and a generic API response are applied
            for both registered and unregistered addresses to prevent account enumeration.
          </li>
          <li>
            Password-reset emails are sent server-side through the{' '}
            <strong>Google Gmail API (OAuth 2.0)</strong> using the application&apos;s configured
            sender Gmail account and the minimal{' '}
            <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
              https://www.googleapis.com/auth/gmail.send
            </code>{' '}
            scope. Finalytics does not request OAuth access to your personal Gmail account or read
            your inbox.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          6. Third-Party Services and Infrastructure
        </h2>
        <p>
          Finalytics uses the following infrastructure providers strictly to operate the
          application:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Vercel:</strong> Web hosting, edge delivery, and serverless API execution.
          </li>
          <li>
            <strong>MongoDB Atlas:</strong> Cloud database hosting for account profiles, hashed
            passwords, password-reset token hashes, and user financial records.
          </li>
          <li>
            <strong>Google Gmail API:</strong> Outbound delivery of password-reset emails.
          </li>
        </ul>
        <p>
          Finalytics does not sell, rent, or share your personal or financial data with third-party
          data brokers or advertisers.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          7. Data Security Practices
        </h2>
        <p>
          Account passwords are hashed using{' '}
          <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
            bcryptjs
          </code>{' '}
          (cost factor 12) before storage and are never stored in plain text. Authenticated API
          routes verify JWT session cookies and scope database queries by the authenticated user&apos;s{' '}
          <code className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800">
            userId
          </code>
          . Request payloads are validated using Zod schemas. While we take reasonable technical
          measures to protect your data, no hosted system or internet transmission can guarantee
          complete security.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          8. Data Export, Retention, and Account Deletion Requests
        </h2>
        <p>
          You can export your transaction history in CSV format at any time from{' '}
          <Link href="/more/settings" className="text-[#187A4E] dark:text-emerald-400 underline">
            Settings
          </Link>
          . Your account and financial records remain stored while your account is active so you can
          access your history across sessions. Unused password-reset tokens expire after 15 minutes.
        </p>
        <p>
          Finalytics does not currently offer an automated self-service account deletion button in
          Settings. To request deletion of your Finalytics account and associated personal data,
          please email{' '}
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=Finalytics%20Account%20Deletion%20Request`}
            className="font-semibold text-[#187A4E] dark:text-emerald-400 underline"
          >
            {SUPPORT_EMAIL}
          </a>{' '}
          with your registered account email address. Deletion requests will be reviewed and
          processed appropriately. Please note that:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Database infrastructure snapshots, server logs, or records needed for security, abuse
            prevention, or legal compliance may persist temporarily in backups and are not
            necessarily erased instantaneously across all backup archives.
          </li>
          <li>
            Any offline data cached locally in your browser (such as IndexedDB drafts or Service
            Worker caches) remains on your device until cleared through your browser settings.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          9. Changes to This Privacy Policy
        </h2>
        <p>
          We may update this Privacy Policy as Finalytics changes. Updates will be posted on this
          page with a revised &ldquo;Last updated&rdquo; date.
        </p>
      </section>

      <section
        aria-labelledby="privacy-contact-heading"
        className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 p-5 space-y-2"
      >
        <h2
          id="privacy-contact-heading"
          className="text-base font-bold text-gray-900 dark:text-white"
        >
          10. Contact Us / Privacy Contact
        </h2>
        <p className="text-sm text-gray-700 dark:text-slate-300">
          If you have any questions about this Privacy Policy, want to request access to or deletion
          of your account and personal data, or have data-related concerns, contact Finalytics
          Privacy &amp; Support at:{' '}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-semibold text-[#187A4E] dark:text-emerald-400 underline break-all"
          >
            {SUPPORT_EMAIL}
          </a>
        </p>
      </section>
    </LegalLayout>
  );
}
