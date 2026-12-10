import documentationRaw from '../../Documentation.md?raw';

export interface ChangelogEntry {
  id: string;
  date: string;
  title: string;
  bullets: string[];
}

function stripFrontmatter(markdown: string): string {
  if (!markdown.startsWith('---')) return markdown;
  const endIdx = markdown.indexOf('\n---', 3);
  if (endIdx === -1) return markdown;
  return markdown.slice(endIdx + 4);
}

export function parseDocumentationChangelogs(markdown: string): ChangelogEntry[] {
  const body = stripFrontmatter(markdown);
  const lines = body.split(/\r?\n/);
  const entries: ChangelogEntry[] = [];
  let current: ChangelogEntry | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const headingMatch = line.match(/^##\s+(\d{4}-\d{2}-\d{2})\s+[—–-]\s+(.+)$/);
    if (headingMatch) {
      if (current) entries.push(current);
      const date = headingMatch[1];
      const title = headingMatch[2].trim();
      const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      current = {
        id: `${date}-${slug}`,
        date,
        title,
        bullets: [],
      };
      continue;
    }

    if (current && line.startsWith('- ')) {
      current.bullets.push(line.slice(2).trim());
    }
  }

  if (current) entries.push(current);
  return entries;
}

export const CHANGELOG_ENTRIES: ChangelogEntry[] = parseDocumentationChangelogs(documentationRaw);
export const LATEST_CHANGELOG_ENTRY: ChangelogEntry | null = CHANGELOG_ENTRIES[0] ?? null;
