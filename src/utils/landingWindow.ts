import { LandingSection } from '../types';
import { isWebRuntime } from '../api/client';

const LANDING_SECTIONS: LandingSection[] = ['overview', 'features', 'download', 'docs'];

export function parseLandingHash(hash: string): LandingSection | null {
  const cleaned = hash.replace(/^#\/?/, '').toLowerCase();
  if (cleaned === 'landing' || cleaned === 'landing/') {
    return 'overview';
  }
  if (cleaned.startsWith('landing/')) {
    const sub = cleaned.slice('landing/'.length) as LandingSection;
    return LANDING_SECTIONS.includes(sub) ? sub : 'overview';
  }
  return null;
}

export function isLandingWindowQuery(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('window') === 'landing';
}

export function buildLandingHash(section: LandingSection): string {
  return section === 'overview' ? '#/landing' : `#/landing/${section}`;
}

export function openLandingWindow(section: LandingSection = 'overview'): void {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const targetUrl = `${baseUrl}?window=landing${buildLandingHash(section)}`;

  // Desktop app: open the landing page in the system browser instead of an in-app window.
  if (!isWebRuntime) {
    if (window.tallyLedger?.openExternal) {
      void window.tallyLedger.openExternal(targetUrl).catch(() => {
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
      });
      return;
    }
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    return;
  }

  // Web app: open in another tab only (not a popup window).
  const tab = window.open(targetUrl, '_blank', 'noopener,noreferrer');
  if (!tab) {
    window.location.hash = buildLandingHash(section);
  }
}
