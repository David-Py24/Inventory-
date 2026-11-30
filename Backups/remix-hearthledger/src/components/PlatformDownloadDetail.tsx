import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  FileJson,
  HardDrive,
  Monitor,
  Terminal,
} from 'lucide-react';
import { DownloadPlatformId } from '../types';
import { PLATFORM_PACKAGES, PlatformDownloadPackage } from '../data/downloadPlatforms';
import { ScrollReveal } from './ScrollReveal';

interface PlatformDownloadDetailProps {
  pkg: PlatformDownloadPackage;
  storeName: string;
  isDownloaded: boolean;
  isCopiedSha: boolean;
  onDownload: (pkg: PlatformDownloadPackage) => void;
  onCopySha: (pkg: PlatformDownloadPackage) => void;
  onBackToDirectory: () => void;
  onSelectPlatformPage: (platformId: DownloadPlatformId) => void;
  onPrimaryAction: () => void;
  primaryActionLabel: string;
}

function PlatformIcon({
  platformId,
  className = 'h-5 w-5',
}: {
  platformId: DownloadPlatformId;
  className?: string;
}) {
  if (platformId === 'linux') return <Terminal className={className} />;
  if (platformId === 'web') return <FileJson className={className} />;
  return <Monitor className={className} />;
}

export const PlatformDownloadDetail: React.FC<PlatformDownloadDetailProps> = ({
  pkg,
  storeName,
  isDownloaded,
  isCopiedSha,
  onDownload,
  onCopySha,
  onBackToDirectory,
  onSelectPlatformPage,
  onPrimaryAction,
  primaryActionLabel,
}) => {
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14 space-y-10 animate-page-enter">
      {/* Top Breadcrumb & Platform Page Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#E6E0D3] dark:border-[#2D3227] pb-5">
        <div className="flex flex-wrap items-center gap-3 text-[13px]">
          <button
            type="button"
            onClick={onBackToDirectory}
            className="inline-flex items-center gap-1.5 font-medium text-[#2C3327] hover:text-[#B89260] dark:text-[#D4AE78] dark:hover:text-[#F5F2EB] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Platforms</span>
          </button>
          <span className="text-[#9E9F96] dark:text-[#6B7064]" aria-hidden="true">
            /
          </span>
          <span className="font-medium text-[#6E7166] dark:text-[#9A9E92]">{pkg.platform}</span>
        </div>

        {/* Designated Platform Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Platform release pages"
          className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EFEAE0] dark:bg-[#161813] dark:border dark:border-[#2D3227] p-1 self-start sm:self-auto"
        >
          {PLATFORM_PACKAGES.map((item) => {
            const isActive = item.platformId === pkg.platformId;
            return (
              <button
                key={item.platformId}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectPlatformPage(item.platformId)}
                className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#FCFBF8] text-[#23281E] shadow-xs dark:bg-[#282D22] dark:text-[#F5F2EB]'
                    : 'text-[#6E7166] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:text-[#F5F2EB]'
                }`}
              >
                {item.platform}
              </button>
            );
          })}
        </div>
      </div>

      {/* Platform Hero Card */}
      <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-9">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#7D8075] dark:text-[#9A9E92]">
              <span>{pkg.platform} Edition</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Version {pkg.version}</span>
              <span aria-hidden="true">·</span>
              <span>{pkg.releaseDate}</span>
              <span aria-hidden="true">·</span>
              <span>{pkg.buildChannel}</span>
            </div>

            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] text-[#2C3327] dark:border-[#34392E] dark:bg-[#1D2019] dark:text-[#D4AE78]">
                <PlatformIcon platformId={pkg.platformId} className="h-6 w-6" />
              </div>
              <div>
                <h1
                  className="font-serif font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] leading-[1.12]"
                  style={{ fontSize: 'clamp(1.85rem, 3vw, 2.5rem)', textWrap: 'balance' }}
                >
                  {storeName} for {pkg.platform}
                </h1>
                <p className="mt-2 max-w-[650px] text-[15px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                  {pkg.tagline} {pkg.notes}
                </p>
              </div>
            </div>

            {/* File Verification Bar */}
            <div className="rounded-lg border border-[#EFEAE0] bg-[#F8F5EE] dark:border-[#272B22] dark:bg-[#1D2019] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-0.5">
                <div className="text-[11px] font-medium text-[#7D8075] dark:text-[#7E8276]">
                  Supported Systems &amp; File Verification Code ({pkg.arch})
                </div>
                <div className="truncate font-mono text-[12px] text-[#23281E] dark:text-[#D7D4CA]">
                  {pkg.sha256}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onCopySha(pkg)}
                className="shrink-0 self-start sm:self-auto inline-flex items-center gap-1.5 rounded-md border border-[#DDD6C7] bg-[#FCFBF8] px-3 py-1.5 text-[12px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#161813] dark:text-[#D7D4CA] dark:hover:bg-[#22261D] transition-colors whitespace-nowrap"
              >
                {isCopiedSha ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#2E5A36] dark:text-[#7BC488]" />
                    <span>Code Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Verification Code</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Package Download Action Box */}
          <div className="lg:col-span-4 rounded-xl border border-[#E6E0D3] bg-[#F8F5EE] dark:border-[#2D3227] dark:bg-[#1D2019] p-5 space-y-4">
            <div className="flex items-baseline justify-between border-b border-[#E6E0D3] dark:border-[#2D3227] pb-3.5">
              <div>
                <div className="text-[11.5px] font-medium text-[#7D8075] dark:text-[#9A9E92]">
                  Download Size
                </div>
                <div className="mt-0.5 font-serif text-[26px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-none">
                  {pkg.size}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11.5px] font-medium text-[#7D8075] dark:text-[#9A9E92]">
                  Space Needed
                </div>
                <div className="mt-0.5 font-mono text-[14px] font-semibold text-[#2C3327] dark:text-[#D4AE78] tabular-nums">
                  {pkg.installedSize}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-medium text-[#7D8075] dark:text-[#7E8276]">
                File Name
              </div>
              <div className="font-mono text-[12px] text-[#23281E] dark:text-[#F5F2EB] break-all">
                {pkg.filename}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDownload(pkg)}
              className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-[13.5px] font-semibold transition-colors whitespace-nowrap ${
                isDownloaded
                  ? 'bg-[#2E5A36] text-[#FCFBF8] dark:bg-[#7BC488] dark:text-[#161813]'
                  : 'bg-[#2C3327] text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78]'
              }`}
            >
              {isDownloaded ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Download Ready</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>
                    {pkg.platformId === 'web'
                      ? 'Download Starter Backup'
                      : `Download for ${pkg.platform}`}
                  </span>
                </>
              )}
            </button>

            {pkg.platformId === 'web' && (
              <button
                type="button"
                onClick={onPrimaryAction}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#DDD6C7] bg-[#FCFBF8] px-4 py-2.5 text-[13px] font-medium text-[#2C3327] hover:bg-[#EFEAE0] dark:border-[#34392E] dark:bg-[#161813] dark:text-[#F5F2EB] dark:hover:bg-[#22261D] transition-colors whitespace-nowrap"
              >
                <span>{primaryActionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Section 1: Storage Volume & Footprint */}
      <ScrollReveal>
        <section className="space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between border-b border-[#E6E0D3] dark:border-[#2D3227] pb-3.5">
            <div>
              <h2 className="font-serif text-[22px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                Storage &amp; Space Needed
              </h2>
              <p className="mt-0.5 text-[13.5px] text-[#6E7166] dark:text-[#9A9E92]">
                Download size, storage space used after installation, and typical memory usage on {pkg.platform}.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#7D8075] dark:text-[#9A9E92]">
              <HardDrive className="h-3.5 w-3.5 text-[#9B7849] dark:text-[#D4AE78]" />
              <span>Verified Version {pkg.version}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {pkg.volumeMetrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-5 flex flex-col justify-between"
              >
                <div className="text-[12px] font-medium text-[#6E7166] dark:text-[#9A9E92]">
                  {metric.label}
                </div>
                <div className="mt-2 font-serif text-[28px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums leading-tight">
                  {metric.value}
                </div>
                <div className="mt-2 border-t border-[#EFEAE0] dark:border-[#272B22] pt-2.5 text-[12px] text-[#7D8075] dark:text-[#7E8276]">
                  {metric.detail}
                </div>
              </div>
            ))}
          </div>
        </section>
      </ScrollReveal>

      {/* Section 2: System Requirements */}
      <ScrollReveal>
        <section className="rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] overflow-hidden">
          <div className="border-b border-[#EFEAE0] dark:border-[#272B22] px-6 py-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                System Requirements — {pkg.platform}
              </h2>
              <p className="mt-0.5 text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                Minimum and recommended computer setup for smooth daily store operations.
              </p>
            </div>
            <span className="text-[12px] text-[#7D8075] dark:text-[#9A9E92] shrink-0">
              {pkg.arch}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="border-b border-[#EFEAE0] bg-[#F8F5EE] text-[12px] font-semibold text-[#5C6055] dark:border-[#272B22] dark:bg-[#1D2019] dark:text-[#9A9E92]">
                <tr>
                  <th className="px-6 py-3 w-[220px]">Component</th>
                  <th className="px-6 py-3">Minimum Required</th>
                  <th className="px-6 py-3">Recommended</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0] dark:divide-[#272B22] tabular-nums">
                {pkg.requiredSpecs.map((spec) => (
                  <tr key={spec.component}>
                    <td className="px-6 py-3.5 font-semibold text-[#23281E] dark:text-[#F5F2EB] whitespace-nowrap">
                      {spec.component}
                    </td>
                    <td className="px-6 py-3.5 text-[#5C6055] dark:text-[#B5BAAC]">
                      {spec.minimum}
                    </td>
                    <td className="px-6 py-3.5 font-medium text-[#23281E] dark:text-[#F5F2EB]">
                      {spec.recommended}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </ScrollReveal>

      {/* Section 3: Installation & What's New */}
      <ScrollReveal>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* What's New */}
          <section className="lg:col-span-7 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-7 space-y-6">
            <div className="border-b border-[#EFEAE0] dark:border-[#272B22] pb-4">
              <h2 className="font-serif text-[21px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                What&apos;s New &amp; Update History
              </h2>
              <p className="mt-1 text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                Recent improvements, speed upgrades, and fixes included for {pkg.platform}.
              </p>
            </div>

            <div className="space-y-7">
              {pkg.changelog.map((release) => (
                <div
                  key={release.version}
                  className="space-y-3 border-b last:border-b-0 border-[#EFEAE0] dark:border-[#272B22] pb-6 last:pb-0"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-serif text-[18px] font-semibold text-[#23281E] dark:text-[#F5F2EB] tabular-nums">
                      Version {release.version}
                    </h3>
                    <span className="text-[12px] text-[#7D8075] dark:text-[#9A9E92]">
                      {release.date}
                    </span>
                  </div>
                  <p className="text-[13.5px] text-[#5C6055] dark:text-[#B5BAAC]">
                    {release.summary}
                  </p>

                  <ul className="space-y-2.5 pt-1">
                    {release.changes.map((entry) => (
                      <li
                        key={entry.description}
                        className="flex items-start gap-3 text-[13.5px] leading-relaxed text-[#23281E] dark:text-[#F5F2EB]"
                      >
                        <span
                          className={`font-mono text-[11.5px] font-semibold shrink-0 w-[68px] mt-0.5 ${
                            entry.type === 'Added'
                              ? 'text-[#2E5A36] dark:text-[#7BC488]'
                              : entry.type === 'Improved'
                                ? 'text-[#9B7849] dark:text-[#D4AE78]'
                                : 'text-[#5C6055] dark:text-[#9A9E92]'
                          }`}
                        >
                          {entry.type}
                        </span>
                        <span>{entry.description}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* Installation & Verification Guide */}
          <aside className="lg:col-span-5 rounded-xl border border-[#E6E0D3] bg-[#FCFBF8] dark:border-[#2D3227] dark:bg-[#161813] p-6 sm:p-7 space-y-5">
            <div className="border-b border-[#EFEAE0] dark:border-[#272B22] pb-4">
              <h2 className="font-serif text-[20px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                Setup Steps
              </h2>
              <p className="mt-1 text-[13px] text-[#6E7166] dark:text-[#9A9E92]">
                Quick installation guide for {pkg.platform}.
              </p>
            </div>

            <ol className="space-y-3">
              {pkg.installSteps.map((step, idx) => (
                <li
                  key={step}
                  className="flex items-start gap-3 text-[13.5px] leading-relaxed text-[#23281E] dark:text-[#D7D4CA]"
                >
                  <span className="font-mono text-[12px] font-semibold text-[#9B7849] dark:text-[#D4AE78] mt-0.5 shrink-0">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            {pkg.setupCommand && (
              <div className="space-y-1.5 pt-2">
                <div className="text-[11.5px] font-medium text-[#7D8075] dark:text-[#9A9E92]">
                  Quick Tip
                </div>
                <div className="rounded-lg border border-[#2D3227] bg-[#1F221B] dark:border-[#34392E] dark:bg-[#1D2019] px-4 py-3 text-[12.5px] text-[#E6E2D8] overflow-x-auto">
                  {pkg.setupCommand}
                </div>
              </div>
            )}

            <div className="border-t border-[#EFEAE0] dark:border-[#272B22] pt-4 flex items-center justify-between text-[12.5px]">
              <span className="text-[#6E7166] dark:text-[#9A9E92]">Switching devices?</span>
              <button
                type="button"
                onClick={onBackToDirectory}
                className="font-medium text-[#2C3327] hover:text-[#B89260] dark:text-[#D4AE78] transition-colors"
              >
                Compare All Platforms →
              </button>
            </div>
          </aside>
        </div>
      </ScrollReveal>
    </div>
  );
};
