import Link from 'next/link';

interface LegalFooterLinksProps {
  className?: string;
}

export function LegalFooterLinks({ className = '' }: LegalFooterLinksProps) {
  return (
    <footer
      aria-label="Legal links"
      className={`flex items-center justify-center gap-3 text-[11px] text-gray-500 dark:text-slate-400 ${className}`.trim()}
    >
      <Link href="/privacy" className="hover:text-[#187A4E] dark:hover:text-emerald-400 transition-colors">
        Privacy Policy
      </Link>
      <span aria-hidden="true">&bull;</span>
      <Link href="/terms" className="hover:text-[#187A4E] dark:hover:text-emerald-400 transition-colors">
        Terms of Service
      </Link>
    </footer>
  );
}
