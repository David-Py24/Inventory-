import React, { useEffect, useState } from 'react';
import { BookOpen, CircleHelp, Lightbulb, X } from 'lucide-react';
import { PAGE_GUIDE_ORDER, PAGE_GUIDES, PageGuideId } from '../data/pageGuides';

interface PageGuideButtonProps {
  pageId: PageGuideId;
  /** Use 'dark' when placed on a dark surface (e.g. mobile balance card). */
  surface?: 'default' | 'dark';
  className?: string;
}

export const PageGuideButton: React.FC<PageGuideButtonProps> = ({
  pageId,
  surface = 'default',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [activeGuideId, setActiveGuideId] = useState<PageGuideId>(pageId);

  // Always reset to the host page's guide when reopened or when pageId changes
  useEffect(() => {
    if (open) {
      setActiveGuideId(pageId);
    }
  }, [open, pageId]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const guide = PAGE_GUIDES[activeGuideId];
  const hostGuide = PAGE_GUIDES[pageId];

  const triggerClasses =
    surface === 'dark'
      ? 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-[#E6E2D8] hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0B75E] transition-colors cursor-pointer'
      : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E3DDD0] bg-[#FCFBF8] text-[#6E7166] hover:border-[#CFC6B4] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:border-[#2D3227] dark:bg-[#161813] dark:text-[#9A9E92] dark:hover:border-[#43493B] dark:hover:bg-[#22261D] dark:hover:text-[#F5F2EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B89260] transition-colors cursor-pointer';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`${hostGuide.title} — How to use this page`}
        aria-label={`Open ${hostGuide.title}`}
        className={`${triggerClasses} ${className}`}
      >
        <CircleHelp className="h-4 w-4" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#1B1F17]/45 dark:bg-black/65 backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={guide.title}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-[440px] flex-col border-l border-[#E6E0D3] bg-[#FCFBF8] text-[#23281E] dark:border-[#2D3227] dark:bg-[#161813] dark:text-[#F5F2EB] shadow-2xl animate-page-enter"
          >
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#EFEAE0] dark:border-[#272B22] px-5 py-4 sm:px-6">
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFEAE0] text-[#8C6D43] dark:bg-[#22261D] dark:text-[#D4AE78]">
                  <BookOpen className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-serif text-[19px] font-semibold tracking-tight text-[#23281E] dark:text-[#F5F2EB] leading-snug">
                    {guide.title}
                  </h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[#6E7166] dark:text-[#9A9E92]">
                    {guide.summary}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close guide"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#F5F2EB] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Page Switcher inside Drawer */}
            <div className="border-b border-[#EFEAE0] dark:border-[#272B22] px-5 py-2.5 sm:px-6">
              <div
                role="tablist"
                aria-label="Browse other workspace guides"
                className="flex items-center gap-1 overflow-x-auto pb-0.5"
              >
                {PAGE_GUIDE_ORDER.map((id) => {
                  const item = PAGE_GUIDES[id];
                  const isSelected = id === activeGuideId;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setActiveGuideId(id)}
                      className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#2C3327] text-[#FCFBF8] dark:bg-[#B89260] dark:text-[#161813]'
                          : 'text-[#6E7166] hover:bg-[#EFEAE0] hover:text-[#23281E] dark:text-[#9A9E92] dark:hover:bg-[#22261D] dark:hover:text-[#F5F2EB]'
                      }`}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Guide Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-6">
              {/* Section 1: What You Can Do Here */}
              <section className="space-y-3">
                <h3 className="text-[12px] font-semibold tracking-wide text-[#8C6D43] dark:text-[#D4AE78]">
                  What you can do here
                </h3>
                <div className="divide-y divide-[#EFEAE0] dark:divide-[#272B22]">
                  {guide.actions.map((action) => (
                    <div key={action.title} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="text-[13.5px] font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        {action.title}
                      </div>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]">
                        {action.description}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Section 2: Quick Workflow */}
              <section className="border-t border-[#EFEAE0] dark:border-[#272B22] pt-5 space-y-3">
                <h3 className="text-[12px] font-semibold tracking-wide text-[#8C6D43] dark:text-[#D4AE78]">
                  Quick workflow
                </h3>
                <ol className="space-y-2.5">
                  {guide.steps.map((step, index) => (
                    <li key={step} className="flex items-start gap-3 text-[12.5px] leading-relaxed">
                      <span className="mt-0.5 font-mono text-[11.5px] font-semibold text-[#9B7849] dark:text-[#D4AE78] tabular-nums shrink-0">
                        0{index + 1}.
                      </span>
                      <span className="text-[#4B4E44] dark:text-[#C5C9BC]">{step}</span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Section 3: Key Terms & Numbers */}
              <section className="border-t border-[#EFEAE0] dark:border-[#272B22] pt-5 space-y-3">
                <h3 className="text-[12px] font-semibold tracking-wide text-[#8C6D43] dark:text-[#D4AE78]">
                  Key terms explained
                </h3>
                <dl className="space-y-2.5">
                  {guide.terms.map((item) => (
                    <div key={item.term} className="text-[12.5px] leading-relaxed">
                      <dt className="font-semibold text-[#23281E] dark:text-[#F5F2EB]">
                        {item.term}
                      </dt>
                      <dd className="mt-0.5 text-[#5C6055] dark:text-[#B5BAAC]">{item.meaning}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {/* Section 4: Helpful Tips */}
              <section className="border-t border-[#EFEAE0] dark:border-[#272B22] pt-5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-[#8C6D43] dark:text-[#D4AE78]">
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>Helpful tips</span>
                </div>
                <ul className="space-y-2">
                  {guide.tips.map((tip) => (
                    <li
                      key={tip}
                      className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-[#5C6055] dark:text-[#B5BAAC]"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1 w-1 rounded-full bg-[#B89260] shrink-0"
                      />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Quiet Drawer Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-[#EFEAE0] dark:border-[#272B22] bg-[#F8F5EE] dark:bg-[#1B1E17] px-5 py-3.5 sm:px-6">
              <span className="text-[11.5px] text-[#7D8075] dark:text-[#8E9285]">
                Press Esc or click outside to close
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-[#2C3327] px-4 py-1.5 text-[12.5px] font-medium text-[#FCFBF8] hover:bg-[#3A4333] dark:bg-[#B89260] dark:text-[#161813] dark:hover:bg-[#D4AE78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Got it
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
