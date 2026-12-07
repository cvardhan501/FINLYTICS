import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalLayout } from '@/components/legal/LegalLayout';

export const metadata: Metadata = {
  title: 'Terms of Service — FINLYTICS',
  description:
    'Read the Terms of Service governing your use of the Finalytics personal finance management application.',
};

const SUPPORT_EMAIL = 'nexora.projecthub2026@gmail.com';

export default function TermsOfServicePage() {
  return (
    <LegalLayout
      title="Terms of Service"
      subtitle="These Terms of Service govern your access to and use of the Finalytics personal finance tracking application."
      lastUpdated="December 8, 2026"
      activePage="terms"
    >
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          1. Acceptance of Terms
        </h2>
        <p>
          By creating an account or using Finalytics at{' '}
          <span className="font-medium text-gray-900 dark:text-slate-100">
            https://finlytics-blue.vercel.app
          </span>
          , you agree to be bound by these Terms of Service and our{' '}
          <Link href="/privacy" className="text-[#187A4E] dark:text-emerald-400 underline">
            Privacy Policy
          </Link>
          . If you do not agree to these terms, do not use the application.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          2. What Finalytics Provides
        </h2>
        <p>
          Finalytics is a personal finance tracking and organization application. Registered users
          can manually record and manage accounts, income and expense transactions, category
          budgets, savings goals and contributions, loans and repayments (including simple/compound
          interest calculations), recurring transactions, bills and subscriptions, assets and
          liabilities for net worth tracking, private financial log book notes, in-app reminders,
          optional legacy account migration, and CSV transaction exports.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          3. Informational Purpose Only — No Financial Advice or Banking Services
        </h2>
        <p>
          All figures, summaries, budget alerts, interest calculations, and insights displayed in
          Finalytics are provided solely for personal tracking and informational purposes. They do{' '}
          <strong>not</strong> constitute professional financial, investment, tax, accounting, or
          legal advice. Finalytics does <strong>not</strong> connect directly to bank accounts,
          verify external financial balances, process payments, or execute money transfers. You are
          solely responsible for verifying your own financial records and decisions.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          4. Account Registration and Security Responsibilities
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            You must register with an accurate email address and choose a password of at least 6
            characters.
          </li>
          <li>
            You are responsible for keeping your password, active browser sessions, and any
            password-reset links sent to your email address confidential.
          </li>
          <li>
            You must not share your account credentials, attempt to access another user&apos;s
            data, or circumvent authentication cookies or rate-limiting controls.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          5. User Ownership of Financial Data and CSV Export
        </h2>
        <p>
          You retain ownership of all financial records, notes, and entries you submit to
          Finalytics. You may export your transaction records in CSV format at any time from{' '}
          <Link href="/more/settings" className="text-[#187A4E] dark:text-emerald-400 underline">
            Settings
          </Link>
          . For details on how your data is stored, protected, and how to request account deletion,
          please review our{' '}
          <Link href="/privacy" className="text-[#187A4E] dark:text-emerald-400 underline">
            Privacy Policy
          </Link>
          .
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          6. Acceptable and Prohibited Use
        </h2>
        <p>You agree to use Finalytics lawfully and responsibly. You may not:</p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Probe, scrape, overload, or send automated bulk traffic to authentication, password
            reset, or API endpoints.
          </li>
          <li>
            Attempt unauthorized access to the database, server environment, or other users&apos;
            accounts.
          </li>
          <li>
            Submit malicious payloads, interfere with service operation, or use Finalytics for any
            unlawful purpose.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          7. Third-Party Infrastructure and Service Availability
        </h2>
        <p>
          Finalytics relies on third-party infrastructure providers, including{' '}
          <strong>Vercel</strong> (application hosting), <strong>MongoDB Atlas</strong> (database
          storage), and the <strong>Google Gmail API</strong> (outbound password-reset email
          delivery). Features may be updated, modified, or temporarily unavailable during
          maintenance or third-party outages. We do not guarantee uninterrupted, error-free, or
          continuous availability of the service or email delivery.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          8. Disclaimer of Warranties and Limitation of Liability
        </h2>
        <p>
          Finalytics is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis
          without warranties of any kind, whether express or implied, including implied warranties of
          merchantability, fitness for a particular purpose, or non-infringement. To the maximum
          extent permitted by applicable law, Finalytics and its operators are not liable for any
          indirect, incidental, special, consequential, or financial losses, or for any loss of
          data or decisions made in reliance on figures or calculations shown in the application.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          9. Changes to These Terms of Service
        </h2>
        <p>
          We may update these Terms of Service from time to time. Revised terms take effect when
          published on this page with an updated &ldquo;Last updated&rdquo; date. Your continued
          use of Finalytics after changes are posted constitutes acceptance of the updated terms.
        </p>
      </section>

      <section
        aria-labelledby="terms-contact-heading"
        className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 p-5 space-y-2"
      >
        <h2
          id="terms-contact-heading"
          className="text-base font-bold text-gray-900 dark:text-white"
        >
          10. Official Support Contact
        </h2>
        <p className="text-sm text-gray-700 dark:text-slate-300">
          For support questions, account issues, or inquiries regarding these Terms of Service,
          please contact Finalytics Support at:{' '}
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
