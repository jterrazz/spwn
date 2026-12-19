import { Key } from '../../../../extension/key.ts';
import { refusal } from '../../../../extension/strict.ts';
import type { Night } from '../../contract/documents.ts';
import { badNightly } from '../../contract/modes.ts';

const hour = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;

// invariant: the hour of a nightly update is a time of day as HH:MM, from 00:00 to 23:59, and nothing else.
export function hourOf(said: string): void {
    if (!hour.test(said)) {
        throw badNightly.of(`${said} is no time of day as HH:MM`);
    }
}

// value: the key of a Machinefile that says when Spwn updates what it installed (K8): a time of day, or `never`.
export const updateAtKey = 'update-at';

// value: the word of `update-at` that turns the night off for every machine of the file.
export const never = 'never';

// invariant: `update-at` is a time of day as HH:MM, or `never`, written as a text: anything else refuses the file, by
// the words a nightly hour is refused with. None written answers none.
export function updateAtOf(raw: string | undefined): string | undefined {
    const written: unknown =
        raw === undefined || raw === '' || raw === 'null' ? undefined : JSON.parse(raw);
    if (written === undefined) {
        return undefined;
    }
    if (typeof written !== 'string') {
        throw badNightly.of(`${JSON.stringify(written)} is no time of day as HH:MM`);
    }
    if (written !== never) {
        hourOf(written);
    }
    return written;
}

// invariant: a Machinefile's `update-at` is the brick's own key (K8), beside the keys the program was given unless one
// of them is that key: it plans nothing, since the night reads it, and a document that is neither a time of day as
// HH:MM nor `never` is refused when the file is read.
export function updateAt(given: readonly Key[]): readonly Key[] {
    if (given.some((key) => key.name === updateAtKey)) {
        return [];
    }
    return [
        new Key({
            accepts: (raw) => refusal(() => updateAtOf(raw)),
            name: updateAtKey,
            plan: async () => await Promise.resolve([]),
        }),
    ];
}

// invariant: the flags of a follow are an hour as HH:MM, `--no-nightly` alone, or neither: both, or an hour that is no
// time of day, are refused. The flag is answered as given, none when neither was.
export function flagOf(nightly: null | string, off: boolean): string | undefined {
    if (nightly !== null && off) {
        throw badNightly.of(`--nightly ${nightly} and --no-nightly were both given`);
    }
    if (nightly !== null) {
        hourOf(nightly);
        return `--nightly ${nightly}`;
    }
    return off ? '--no-nightly' : undefined;
}

// value: an hour as a follow keeps and answers it: none is no `nightly` at all.
type Hour = { readonly nightly?: string };

function hourAt(said: string | undefined): Hour {
    return said === undefined || said === '' ? {} : { nightly: said };
}

// invariant: a file whose chain declares `update-at` holds the hour of its night alone: a flag given to follow it is
// refused under that key, never kept to be overridden in silence. Otherwise `--nightly` keeps its hour, `--no-nightly`
// none, and neither the one kept before; the hour answered is the one the night reads (`nightHour`).
export function hourFollowed(said: {
    readonly declared: string | undefined;
    readonly flag: string | undefined;
    readonly nightly: null | string;
    readonly last: string | undefined;
}): { readonly kept: Hour; readonly answered: Hour } {
    const file = updateAtOf(said.declared);
    if (file !== undefined && said.flag !== undefined) {
        throw badNightly.of(
            `${said.flag} was given, while ${updateAtKey} of the file sets the hour to ${file}`,
        );
    }
    const kept = hourAt(said.flag === undefined ? said.last : (said.nightly ?? undefined));
    return { answered: hourAt(nightHour({ file, followed: kept.nightly })), kept };
}

// invariant: the one place the hour of a machine's night is read: the file's own `update-at`, `never` turning the night
// off, wins over the hour the machine was made to follow the file at (`--nightly`), and with neither there is no night.
// The fleet's default hour, once the engine keeps one, is read here too, under both.
export function nightHour(said: {
    readonly file: string | undefined;
    readonly followed: string | undefined;
}): string {
    const { file, followed } = said;
    if (file !== undefined) {
        return file === never ? '' : file;
    }
    return followed ?? '';
}

// value: the hour of a machine's night, read where `nightHour` says, from the keys its file declares: a file that
// cannot be read, or whose `update-at` is refused, is read as saying none, and its plan says why.
export async function hourRead(
    read: () => Promise<ReadonlyMap<string, string>>,
    followed: string | undefined,
): Promise<string> {
    let file: string | undefined;
    try {
        const declared = await read();
        file = updateAtOf(declared.get(updateAtKey));
    } catch {
        file = undefined;
    }
    return nightHour({ file, followed });
}

// value: the last time the hour came, at or before `at`, in the time zone of this computer, as the engine's clock
// tells it.
function lastNight(said: string, at: Date): Date {
    const [hours, minutes] = said.split(':').map(Number);
    const night = new Date(at.getFullYear(), at.getMonth(), at.getDate(), hours, minutes);
    if (night.getTime() > at.getTime()) {
        night.setDate(night.getDate() - 1);
    }
    return night;
}

function twoDigits(value: number): string {
    return String(Math.trunc(value)).padStart(2, '0');
}

// value: a moment as Go's `time.RFC3339` writes it in the time zone of this computer: to the second, with its offset.
export function rfc3339(moment: Date): string {
    const offset = -moment.getTimezoneOffset();
    const zone =
        offset === 0
            ? 'Z'
            : `${offset > 0 ? '+' : '-'}${twoDigits(Math.abs(offset) / 60)}:${twoDigits(Math.abs(offset) % 60)}`;
    return `${String(moment.getFullYear()).padStart(4, '0')}-${twoDigits(moment.getMonth() + 1)}-${twoDigits(moment.getDate())}T${twoDigits(moment.getHours())}:${twoDigits(moment.getMinutes())}:${twoDigits(moment.getSeconds())}${zone}`;
}

// value: how many times one night is begun at most: once, and once again after it was cut.
const triesMost = 2;

// invariant: a night is taken once it came, and ended once it ran to its end. The first time a machine's hour is read,
// at any time of the day, the night that last came is taken as passed, so setting the hour runs nothing; from then on,
// each time the hour comes again it is taken, and nights missed while the engine was not running are taken as one, at
// the first beat after it runs again. A night begun and never ended, since it was cut, is taken again once, at the
// next beat before the hour comes again, and never a third time. `tries` is the count of the begin it would be, none
// when it is not taken.
export function due(
    said: string,
    last: Night | undefined,
    at: Date,
): { readonly night: Date; readonly seen: boolean; readonly tries: number } {
    const night = lastNight(said, at);
    if (last?.hour !== said) {
        return { night, seen: true, tries: 0 };
    }
    const before = Date.parse(last.at);
    if (Number.isNaN(before)) {
        return { night, seen: true, tries: 0 };
    }
    if (night.getTime() > before) {
        return { night, seen: true, tries: 1 };
    }
    const begun = last.begun ?? 0;
    return begun > 0 && begun < triesMost && night.getTime() === before
        ? { night, seen: false, tries: begun + 1 }
        : { night, seen: false, tries: 0 };
}
