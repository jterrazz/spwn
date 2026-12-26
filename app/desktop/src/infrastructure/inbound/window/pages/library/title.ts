import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { capital } from '../../../../../application/fleet/said.ts';
import { iconNamed } from '../../parts/machine-icon.ts';

export const shortName = (entry: LibraryEntry): string => entry.name.replace(/^@spwn\//u, '');

// value: a job's word nobody can say is a set of initials: « sdr » is SDR, never Sdr. A program keeps its own spelling.
const spelled = (word: string): string =>
    /^[b-df-hj-np-tv-xz]{2,4}$/u.test(word) ? word.toUpperCase() : word;

// value: a system's image is said with the names its maker writes: « macos-xcode » is macOS Xcode.
const MADE: ReadonlyMap<string, string> = new Map([
    ['macos', 'macOS'],
    ['xcode', 'Xcode'],
]);

// value: a file on a disk is its own name as it is written there, with no folder, and never words made out of it.
const fileName = (path: string): string => path.split('/').at(-1) ?? path;

function titled(entry: LibraryEntry): string {
    if (/\.ya?ml$/u.test(entry.name)) {
        return fileName(entry.name);
    }
    const words = entry.name
        .replace(/^@[^/]+\//u, '')
        .split(/[-_]+/u)
        .map((word) => MADE.get(word) ?? (entry.kind === 'machinefile' ? spelled(word) : word))
        .join(' ')
        .trim();
    return words ? capital(words) : entry.name;
}

export function identity(entry: LibraryEntry) {
    const title = entry.title ?? titled(entry);
    const source = entry.source === 'project' ? entry.source : `@${entry.source}`;
    return {
        title,
        source,
        target: servedOf(entry.shipped) === undefined ? `${title} from ${source}` : title,
        icon: iconNamed(servedOf(entry.icon), entry.kind),
    };
}

// value: how a machine names the Machinefile it follows: by its title in the Library, or by the name of its own file.
export function followedName(file: string, library: readonly LibraryEntry[]): string {
    const entry = library.find((one) => one.id === file && one.kind === 'machinefile');
    return entry === undefined ? fileName(file) : identity(entry).title;
}

export function headingOf(entry: LibraryEntry): string {
    return servedOf(entry.shipped) === undefined ? identity(entry).title : entry.name;
}
