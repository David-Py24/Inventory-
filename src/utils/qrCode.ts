import { InventoryItem } from '../types';

export type ScanMatchKind = 'sku' | 'alias' | 'id';

export function createInventoryItemQrPayload(itemId: string): string {
  return `tallyledger:item:${itemId}`;
}

export interface ScannedInventoryMatch {
  item: InventoryItem;
  matchedBy: ScanMatchKind;
}

function normalizeCompact(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, '');
}

/**
 * Extracts candidate SKU/code tokens from plain text, key-value prefixes,
 * URLs (?sku=... / ?code=...), or JSON QR payloads.
 */
export function extractScanCandidates(rawCode: string): string[] {
  const trimmed = rawCode.trim();
  if (!trimmed) return [];

  const candidates = new Set<string>([trimmed]);

  // JSON payload: {"sku":"...","code":"...","barcode":"...","id":"..."}
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      for (const key of ['sku', 'SKU', 'code', 'barcode', 'id', 'inventoryId']) {
        const val = parsed[key];
        if (typeof val === 'string' && val.trim()) {
          candidates.add(val.trim());
        }
      }
    } catch {
      // Not valid JSON; keep raw string
    }
  }

  // URL payload: https://example.com/item?sku=HL-EQ-104
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      for (const param of ['sku', 'code', 'barcode', 'id']) {
        const val = url.searchParams.get(param);
        if (val && val.trim()) {
          candidates.add(val.trim());
        }
      }
      const lastSegment = url.pathname.split('/').filter(Boolean).pop();
      if (lastSegment) {
        candidates.add(decodeURIComponent(lastSegment).trim());
      }
    } catch {
      // Ignore malformed URL
    }
  }

  // Prefixed key-value: SKU:HL-EQ-104 or sku=HL-EQ-104
  const inventoryItemMatch = trimmed.match(/^tallyledger:item:([\w-]+)$/i);
  if (inventoryItemMatch?.[1]) candidates.add(inventoryItemMatch[1]);

  const prefixMatch = trimmed.match(/^(?:sku|code|barcode|item)\s*[:=]\s*(.+)$/i);
  if (prefixMatch && prefixMatch[1]?.trim()) {
    candidates.add(prefixMatch[1].trim());
  }

  return Array.from(candidates);
}

/**
 * Resolves a scanned QR/barcode/SKU string to an InventoryItem using exact
 * SKU/ID match, alias match, and compact (space/hyphen-insensitive) fallback.
 */
export function findInventoryByScan(
  items: InventoryItem[],
  rawCode: string
): ScannedInventoryMatch | null {
  const candidates = extractScanCandidates(rawCode);
  if (candidates.length === 0) return null;

  const lowerCandidates = candidates.map((c) => c.toLowerCase());

  // 1. Exact case-insensitive SKU or ID match
  for (const candidate of lowerCandidates) {
    const bySku = items.find((item) => item.sku.toLowerCase() === candidate);
    if (bySku) return { item: bySku, matchedBy: 'sku' };

    const byId = items.find((item) => item.id.toLowerCase() === candidate);
    if (byId) return { item: byId, matchedBy: 'id' };
  }

  // 2. Exact case-insensitive alias match
  for (const candidate of lowerCandidates) {
    const byAlias = items.find((item) =>
      (item.aliases ?? []).some((alias) => alias.trim().toLowerCase() === candidate)
    );
    if (byAlias) return { item: byAlias, matchedBy: 'alias' };
  }

  // 3. Compact normalized match (ignoring spaces and hyphens)
  const compactCandidates = candidates.map(normalizeCompact).filter(Boolean);
  for (const compact of compactCandidates) {
    const byCompactSku = items.find((item) => normalizeCompact(item.sku) === compact);
    if (byCompactSku) return { item: byCompactSku, matchedBy: 'sku' };

    const byCompactAlias = items.find((item) =>
      (item.aliases ?? []).some((alias) => normalizeCompact(alias) === compact)
    );
    if (byCompactAlias) return { item: byCompactAlias, matchedBy: 'alias' };
  }

  return null;
}

export function getItemRetailPrice(item: InventoryItem): number {
  if (typeof item.unitPrice === 'number' && item.unitPrice > 0) {
    return item.unitPrice;
  }
  return Math.round(item.unitCost * 1.4 * 100) / 100;
}
