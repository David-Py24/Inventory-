import { Download, Globe, LogOut, Smartphone } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';

const DESKTOP_RELEASES_URL = 'https://github.com/David-Py24/Inventory-/releases';

interface WebAccountPageProps {
  storeName: string;
  userName: string;
  userEmail: string;
  onOpenLanding: () => void;
  onLogout: () => void;
}

/**
 * Browser-only signed-in screen. The workspace is intentionally not available on the web:
 * it opens only in the installed desktop app (mobile app coming soon).
 */
export function WebAccountPage({ storeName, userName, userEmail, onOpenLanding, onLogout }: WebAccountPageProps) {
  return (
    <div className="min-h-screen bg-[#F5F1E8] text-[#23281E] flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-[520px] rounded-2xl border border-[#E6E0D3] bg-[#FCFBF8] p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" surface="light" />
          <span className="text-[15px] font-semibold">{storeName}</span>
        </div>

        <h1 className="mt-6 text-[22px] font-semibold">You're signed in</h1>
        <p className="mt-1 text-[14px] text-[#5C6055]">
          {userName ? `${userName} · ` : ''}
          {userEmail}
        </p>

        <div className="mt-6 rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] p-4 text-[13.5px] text-[#5C6055]">
          The workspace opens only in the installed desktop app. Install it, then sign in with this same account.
        </div>

        <div className="mt-6 flex flex-col gap-3">
          <a
            href={DESKTOP_RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2C3327] px-4 py-2.5 text-[13.5px] font-semibold text-[#FCFBF8] hover:bg-[#3A4333]"
          >
            <Download className="h-4 w-4" />
            Download desktop app
          </a>
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#EFEAE0] px-4 py-2.5 text-[13.5px] font-semibold text-[#7D8075] cursor-not-allowed"
          >
            <Smartphone className="h-4 w-4" />
            Mobile app — coming soon
          </button>
          <button
            type="button"
            onClick={onOpenLanding}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#DDD6C7] px-4 py-2.5 text-[13.5px] font-medium text-[#2C3327] hover:bg-[#F5F1E8]"
          >
            <Globe className="h-4 w-4" />
            Back to website
          </button>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="mt-6 inline-flex items-center gap-2 text-[13px] font-medium text-[#5C6055] hover:text-[#23281E]"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );
}
