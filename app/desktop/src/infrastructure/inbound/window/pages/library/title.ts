import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { iconNamed } from './acted.ts';

export const shortName = (entry: LibraryEntry): string => entry.name.replace(/^@spwn\//u, '');

export function identity(entry: LibraryEntry) {
    const words = entry.name
        .replace(/^@[^/]+\//u, '')
        .replaceAll(/[-_]+/gu, ' ')
        .trim();
    const title =
        entry.title ?? (words ? words.charAt(0).toUpperCase() + words.slice(1) : entry.name);
    const source = entry.source === 'project' ? entry.source : `@${entry.source}`;
    return {
        title,
        source,
        target: servedOf(entry.shipped) === undefined ? `${title} from ${source}` : title,
        icon: iconNamed(servedOf(entry.icon), entry.kind),
    };
}

export function headingOf(entry: LibraryEntry): string {
    return servedOf(entry.shipped) === undefined ? identity(entry).title : entry.name;
}
