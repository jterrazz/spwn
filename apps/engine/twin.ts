import type { Files } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { ForeignError } from '@spwn/primitives/library';
import { basename, join } from 'node:path';

// value: the attributes the system alone writes, on any file it likes, and no program can give back.
const systems = new Set(['com.apple.macl', 'com.apple.provenance']);

// value: the flags of a Mac that lock a file, each by its bit, as `chflags` names them.
const locks = [
    [0x2, 'uchg'],
    [0x4, 'uappnd'],
    [0x2_00_00, 'schg'],
    [0x4_00_00, 'sappnd'],
] as const;

// value: the bit of a mode that lets the owner write.
const writes = 0o200;

const full = /ENOSPC|EDQUOT|EFBIG/u;

function failing(error: unknown, says: string): Error {
    const why = error instanceof Error ? error.message : String(error);
    return full.test(why)
        ? new ForeignError(`${says}: the disk is full`, 'full')
        : new ForeignError(`${says}: ${why}`, 'kept');
}

// value: what the marks of a file say of one thing, in their order.
function saidOf(marks: readonly string[], kind: string): readonly string[] {
    return marks.flatMap((mark) =>
        mark.startsWith(`${kind} `) ? [mark.slice(kind.length + 1)] : [],
    );
}

// value: whether a number holds one bit.
function holds(number: number, bit: number): boolean {
    return Math.floor(number / bit) % 2 === 1;
}

// value: a line of an access list that forbids something, in words: whom, and what.
function forbidding(line: string): string | undefined {
    const [, id = '', name = '', , how = '', what = ''] = line.split(':');
    return how.split(',').includes('deny') ? `${name === '' ? id : name} deny ${what}` : undefined;
}

// invariant: a file its owner locked, made read only, or whose access list forbids something, is his word that it does
// not change, and is left so. It is judged before the copy is made, since a copy locked the same could not be removed.
function open(name: string, marks: readonly string[]): void {
    const flags = Number(saidOf(marks, 'flags')[0] ?? 0);
    const lock = locks.find(([bit]) => holds(flags, bit));
    if (lock !== undefined) {
        throw new ForeignError(`${name} is locked (${lock[1]})`, 'locked');
    }
    if (!holds(Number.parseInt(saidOf(marks, 'mode')[0] ?? '0', 8), writes)) {
        throw new ForeignError(`${name} is read only`, 'locked');
    }
    const [denied] = saidOf(marks, 'list').flatMap((line) => forbidding(line) ?? []);
    if (denied !== undefined) {
        throw new ForeignError(`the access list of ${name} says \`${denied}\``, 'locked');
    }
}

// value: the first thing a file carries that its copy does not, in words.
function lostBy(was: readonly string[], is: readonly string[]): string | undefined {
    for (const [kind, word] of [
        ['mode', 'rights'],
        ['owner', 'owner'],
        ['group', 'group'],
        ['flags', 'flags'],
    ] as const) {
        const [had = ''] = saidOf(was, kind);
        if (had !== (saidOf(is, kind)[0] ?? '')) {
            return `its ${word}, ${had}`;
        }
    }
    if (saidOf(was, 'list').join('\n') !== saidOf(is, 'list').join('\n')) {
        return 'its access list';
    }
    const kept = new Set(saidOf(is, 'attribute'));
    const lost = saidOf(was, 'attribute')
        .filter((one) => !kept.has(one))
        .map((one) => one.slice(0, one.lastIndexOf(' ')))
        .find((name) => !systems.has(name));
    return lost === undefined ? undefined : `its attribute ${lost}`;
}

// invariant: the copy carries all the file carries before it takes its name, and holds the new text whole on the disk.
// One thing it cannot carry, and the file is refused and left as it is. Whoever asks removes a copy left by a refusal.
export async function twinned(
    context: Context,
    files: Files,
    {
        aside,
        data,
        name,
    }: { readonly aside: string; readonly data: Uint8Array; readonly name: string },
): Promise<void> {
    const from = basename(name);
    const marked = async (at: string): Promise<readonly string[]> => {
        try {
            const marks = await files.marks?.(context, at);
            return marks ?? (await Promise.reject(new Error('this system does not say it')));
        } catch (error) {
            throw failing(error, `what ${basename(at)} carries cannot be read`);
        }
    };
    const was = await marked(name);
    open(from, was);
    try {
        await files.twin?.(context, name, { aside, data });
    } catch (error) {
        throw failing(error, `${from} cannot be copied with all it carries`);
    }
    const lost = lostBy(was, await marked(aside));
    if (lost !== undefined) {
        throw new ForeignError(`${from} would lose ${lost}`, 'kept');
    }
}

// value: a file of ours left beside by a change that was cut, by its exact name, which starts with the instant it was
// made, in milliseconds.
const ours = /^\.spwn-(?<high>[\da-f]{8})-(?<low>[\da-f]{4})-7[\da-f]{3}-[\da-f]{4}-[\da-f]{12}$/u;

const hour = 3_600_000;

// value: a name for what stands beside a file while it is changed.
export function besideName(): string {
    return `.spwn-${Bun.randomUUIDv7()}`;
}

function madeAt(name: string): number | undefined {
    const { high, low } = ours.exec(name)?.groups ?? {};
    return high === undefined || low === undefined ? undefined : Number.parseInt(high + low, 16);
}

// invariant: what a change cut short left beside is removed by the next one in that folder, once it is over an hour old
// and by our own name alone. Nothing here refuses the change.
export async function swept(context: Context, files: Files, at: string): Promise<void> {
    const now = madeAt(besideName()) ?? 0;
    try {
        for (const one of await files.list(context, at)) {
            const made = madeAt(one);
            if (made !== undefined && now - made > hour) {
                const read = await files.read(context, join(at, one), 16 * 1024 * 1024);
                await files.remove(context, join(at, one), read.seen);
            }
        }
    } catch {
        // value: a leftover nobody can remove stays, and the next change tries again.
    }
}
