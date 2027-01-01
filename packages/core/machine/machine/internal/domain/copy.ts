import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { closedPath, noRoom, tooBig } from '../../contract/big.ts';
import { badPath } from '../../contract/modes.ts';
import { unshared } from './machine.ts';
import { called, folded } from './name.ts';
import type { Named } from './name.ts';
import { clean, isAbsolute } from './paths.ts';

// value: the most bytes the files of a folder copied may hold, how many files and folders it may hold, the bytes one read
// of a machine's file answers at most, and the bound of a file copied alone, which has none.
export const mostCopied = 256 * 1024 * 1024;
export const unbounded = Number.MAX_SAFE_INTEGER;
export const mostEntries = 10_000;
export const chunk = 512 * 1024;

const mebi = 1024 * 1024;

// value: a size as a person reads it, to a tenth.
function amount(bytes: number, round: (tenths: number) => number): string {
    const [unit, name] = bytes < mebi * 1024 ? [mebi, 'MiB'] : [mebi * 1024, 'GiB'];
    return `${String(round((bytes / unit) * 10) / 10)} ${name}`;
}

// value: what a copy refuses that would fill the disk it lands on: where it lands, the room it needs, rounded up, and
// the room that disk has, rounded down.
export function pastRoom(at: string, wanted: number, free: number): FailureError {
    const has = amount(free, Math.floor);
    return noRoom.of(
        `${at}: it needs ${amount(wanted, Math.ceil)} and the disk there has ${has} free`,
    );
}

// value: what a system says of a write its disk, or the quota of who writes on it, had no room for: its number, or its
// words.
const full = /\bENOSPC\b|no space left on device/iu;
const pastQuota = /\bEDQUOT\b|dis[ck] quota exceeded/iu;

// value: whether a machine's own words say that its disk had no room for a write.
export function crammed(said: string): boolean {
    return full.test(said);
}

// value: what a copy says of a disk that filled while it was written, or of a quota there that did, once what it had
// written is taken away; nothing when neither is what was said.
export function filled(at: string, said: string): FailureError | undefined {
    if (pastQuota.test(said)) {
        return noRoom.of(`${at}: the quota on the disk there filled during the copy`);
    }
    return full.test(said) ? noRoom.of(`${at}: the disk there filled during the copy`) : undefined;
}

// value: what a system says of a path its rights, or a Mac's privacy, keep from who asks.
const denied = /\bE(?:ACCES|PERM)\b|permission denied|operation not permitted/iu;

// value: what a copy says of a path of a machine that its user may not open; nothing when that is not what was said.
export function shut(at: string, said: string): FailureError | undefined {
    return denied.test(said) ? closedPath.of(at) : undefined;
}

// value: what a copy refuses of a folder past the bytes it carries: its name, its size when it is known, rounded up so
// that it never reads as the limit itself, and the limit.
export function pastBound(at: string, size?: number): FailureError {
    const limit = `${String(mostCopied / mebi)} MiB`;
    const held =
        size === undefined
            ? `it holds more than the limit of ${limit}`
            : `${amount(size, Math.ceil)}, past the limit of ${limit}`;
    return tooBig.of(`${at}: ${held}`);
}

// value: the statuses the scripts end with when the path is not there to read, when one is there to keep, when the disk
// has no room for what comes, and when the path read is a file, which is read as it is.
export const noFile = 20;
export const taken = 21;
export const crowded = 22;
export const aFile = 23;

// value: why a path of a machine is refused when the script found nothing at it.
export const nothingThere = 'nothing is there';

// value: one end of a copy, as it is written: a machine and a path in it, or a path of this Mac.
export type End = { readonly mac: string } | { readonly machine: string; readonly path: string };

// invariant: an end is a machine's when it holds a colon and no slash before its first one: its machine is then
// called by its id or its name, as every command calls one. Every other end is a path of this Mac.
export function ended(raw: string): End {
    const colon = raw.indexOf(':');
    if (colon === -1 || raw.slice(0, colon).includes('/')) {
        return { mac: raw };
    }
    return { machine: called(raw.slice(0, colon)), path: raw.slice(colon + 1) };
}

// invariant: a name that holds a colon or a slash is cut by the grammar of an end, so an end that writes one is refused
// with the id to write: it is never read as another machine, nor as a path of this Mac.
export function uncut(raw: string, fleet: readonly Named[]): void {
    const end = folded(raw);
    const cut = fleet.find(({ name }) => /[/:]/u.test(name) && end.startsWith(`${folded(name)}:`));
    if (cut !== undefined) {
        throw badPath.of(
            `${raw}: the name ${JSON.stringify(cut.name)} holds a colon or a slash, which a copy reads as its own; write its id, ${cut.id}`,
        );
    }
}

// invariant: a path of a machine holds something, no NUL, climbs by no `..` and is no address of a URL (`//`), so
// `build:../x` is a bad path; it is then handed to the scripts with `~` and a path below it written from the user's
// home, which a path that is not absolute is read from.
export function homed(raw: string, at: string): string {
    if (at === '' || at.includes('\0') || at.startsWith('//') || at.split('/').includes('..')) {
        throw badPath.of(
            `${raw}: a path of a machine holds no \`..\`, opens with no \`//\` and is not empty`,
        );
    }
    if (at === '~') {
        return '.';
    }
    if (at.startsWith('~/')) {
        return at.slice(2) === '' ? '.' : at.slice(2);
    }
    return at;
}

// value: where a machine's file landed, as a script prints it: by `~/` and its path from the user's home when it is
// not absolute.
export function landed(machine: string, said: string): string {
    const at = said.trim();
    return `${machine}:${isAbsolute(at) ? at : `~/${at}`}`;
}

// invariant: a path of this Mac a copy reaches, by its path from the home: below it, clean, never the home whole, and
// never under a folder whose name starts with a dot or Library at its top, in any case, where keys and the files of
// each Spwn live.
function copied(below: string): boolean {
    if (
        below === '' ||
        clean(below) !== below ||
        isAbsolute(below) ||
        below === '.' ||
        below === '..' ||
        below.startsWith('../')
    ) {
        return false;
    }
    const first = below.split('/')[0] ?? '';
    return !first.startsWith('.') && first.toLowerCase() !== 'library';
}

// value: why a path of this Mac is refused, by its path from the home, empty when it is not below it; absent when a copy
// reaches it.
export function unreachable(below: string): string | undefined {
    if (copied(below)) {
        return undefined;
    }
    return below === ''
        ? 'a copy reaches a file or a folder below your home alone'
        : 'a copy never reaches Library nor a hidden file or folder of your home, where keys are kept';
}

// value: why a path of this Mac no word refuses is refused still: a folder of the home no machine shares stands there,
// when one of them is a link to a folder in sight.
export const keptApart = `one of the private folders of your home (${unshared.join(', ')}) really lies there, and a copy never reaches them`;

// value: the name a copy read is known by, the last word of its path; a name that is the home or the root whole names
// nothing a copy may read.
export function readName(machine: string, path: string, name: string): string {
    if (['.', '~', '/', '..'].includes(name)) {
        throw badPath.of(
            `${machine}:${path}: a copy names what it reads, never the home or the root whole`,
        );
    }
    return name;
}
