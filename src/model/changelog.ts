// CHANGELOG.md as data (spec 054): versions, their sections, and each change's text. A change whose
// line starts with "[major]" is major: the update dialog shows those, Help lists them first. An
// indented "  - " line is a sub-line of the line above (kept flat, marked `sub`, so older apps
// reading version.json still read it): Help shows it nested under its line.
// No "@/" imports: quasar.config.ts uses this at build time to write version.json.

export interface Change {
  text: string;
  major: boolean;
  /** A sub-line of the change before it. */
  sub?: boolean;
}
export interface ChangelogSection {
  title: string;
  changes: Change[];
}
export interface ChangelogVersion {
  version: string;
  date: string;
  sections: ChangelogSection[];
}

const MAJOR = /^\[major\]\s*/;

/** Versions newest first, as written. Bullets may wrap onto indented lines. */
export function parseChangelog(raw: string): ChangelogVersion[] {
  const out: ChangelogVersion[] = [];
  let section: ChangelogSection | undefined;
  let change: Change | undefined;
  for (const line of raw.split('\n')) {
    const v = /^## (\S+)(?: \((.*)\))?/.exec(line);
    const s = /^### (.+)/.exec(line);
    if (v) {
      out.push({ version: v[1]!, date: v[2] ?? '', sections: [] });
      section = change = undefined;
    } else if (s && out.length) {
      section = { title: s[1]!.trim(), changes: [] };
      out.at(-1)!.sections.push(section);
      change = undefined;
    } else if (line.startsWith('- ') && section) {
      const text = line.slice(2).trim();
      change = { text: text.replace(MAJOR, ''), major: MAJOR.test(text) };
      section.changes.push(change);
    } else if (/^\s+- /.test(line) && change && section) {
      const text = line.trim().slice(2).trim();
      change = { text: text.replace(MAJOR, ''), major: MAJOR.test(text), sub: true };
      section.changes.push(change);
    } else if (change && /^\s+\S/.test(line)) change.text += ' ' + line.trim();
    else change = undefined;
  }
  return out;
}

/** A section's changes as lines with their sub-lines: majors first at each level (each group in
 *  written order), sub-lines staying with their line. */
function ordered(changes: Change[]): string[] {
  const groups: { c: Change; subs: Change[] }[] = [];
  for (const c of changes)
    if (c.sub && groups.length) groups.at(-1)!.subs.push(c);
    else groups.push({ c, subs: [] });
  const majorsFirst = <T>(xs: T[], major: (x: T) => boolean) => [
    ...xs.filter(major),
    ...xs.filter((x) => !major(x)),
  ];
  return majorsFirst(groups, (g) => g.c.major).flatMap((g) => [
    `- ${g.c.text}`,
    ...majorsFirst(g.subs, (c) => c.major).map((c) => `  - ${c.text}`),
  ]);
}

/** The changelog for Help: the text before the first version, then each version with major changes
 *  first in each section (each group in written order), the marker removed. */
export function changelogMarkdown(raw: string): string {
  const intro = raw.split(/^## /m)[0]!.trimEnd();
  const versions = parseChangelog(raw).map((v) =>
    [
      `## ${v.version}${v.date ? ` (${v.date})` : ''}`,
      ...v.sections.map((s) => [`### ${s.title}`, ordered(s.changes).join('\n')].join('\n\n')),
    ].join('\n\n'),
  );
  return [intro, ...versions].filter(Boolean).join('\n\n') + '\n';
}

/** What a build publishes as version.json (spec 054). */
export interface VersionInfo {
  version: string;
  versions: ChangelogVersion[];
}

/** version.json as fetched: checked, never trusted. */
export function parseVersionInfo(x: unknown): VersionInfo | null {
  const o = x as Partial<VersionInfo> | null;
  if (!o || typeof o.version !== 'string' || !Array.isArray(o.versions)) return null;
  const versions = o.versions.filter(
    (v): v is ChangelogVersion =>
      !!v &&
      typeof v.version === 'string' &&
      Array.isArray(v.sections) &&
      v.sections.every(
        (s) =>
          typeof s?.title === 'string' &&
          Array.isArray(s.changes) &&
          s.changes.every((c) => typeof c?.text === 'string' && typeof c.major === 'boolean'),
      ),
  );
  return { version: o.version, versions };
}

/** -1, 0 or 1, comparing dotted numbers ("0.7.10" after "0.7.9"). */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** The versions after `running`, newest first, each with its major changes and a count of the rest. */
export function changesSince(info: VersionInfo, running: string) {
  return info.versions
    .filter((v) => compareVersions(v.version, running) > 0)
    .map((v) => {
      const all = v.sections.flatMap((s) => s.changes);
      return {
        version: v.version,
        date: v.date,
        major: all.filter((c) => c.major).map((c) => c.text),
        minor: all.filter((c) => !c.major).length,
      };
    });
}
