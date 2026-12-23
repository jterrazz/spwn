import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { iconNamed } from '../../parts/machine-icon.ts';

export const shortName = (entry: LibraryEntry): string => entry.name.replace(/^@spwn\//u, '');

// value: a job's word nobody can say is a set of initials: « sdr » is SDR, never Sdr. A program keeps its own spelling.
const spelled = (word: string): string =>
    /^[b-df-hj-np-tv-xz]{2,4}$/u.test(word) ? word.toUpperCase() : word;

export function identity(entry: LibraryEntry) {
    const words = entry.name
        .replace(/^@[^/]+\//u, '')
        .split(/[-_]+/u)
        .map((word) => (entry.kind === 'machinefile' ? spelled(word) : word))
        .join(' ')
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
