import type { Files } from '@spwn/core/engine/system';
import { UnstartedError } from '@spwn/core/engine/system/contract';
import type { Ran, Runner } from '@spwn/core/engine/system/contract';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { Value } from '@spwn/core/kernel/secret/value';
import { ForeignError } from '@spwn/primitives/library';
import { basename, dirname, join } from 'node:path';

// value: how a copy of a file of the owner's is made with all that is his on it: the programs of this computer, whether
// it is a Mac, and the folder the names stand in.
export type Twins = { readonly mac: boolean; readonly programs: Runner; readonly root: string };

// value: how a file below a folder of this computer is copied.
export function twinsBy(programs: Runner): (root: string) => Twins {
    return (root) => ({ mac: process.platform === 'darwin', programs, root });
}

// value: what a file carries beside its text: its rights, its owner and its group, its flags, its access list, and its
// extended attributes, each with its size.
type Carried = {
    readonly attributes: readonly string[];
    readonly list: readonly string[];
    readonly plain: readonly string[];
};

// value: the attributes the system alone writes, on any file it likes, and no program can give back.
const systems = new Set(['com.apple.macl', 'com.apple.provenance']);

// value: the flags that lock a file, as the system lists them.
const locks = new Set(['sappnd', 'schg', 'uappnd', 'uchg']);

const full = /no space left|disk quota|file too large/iu;

// invariant: a program runs in the folder by its number on a Mac, so one moved or traded for a link meanwhile is not
// the one written in. A disk that gives its folders no such number cannot trade two names either.
async function runnerIn(
    context: Context,
    files: Files,
    { mac, programs, root }: Twins,
    at: string,
) {
    const identity = mac ? await files.identity(context, at) : undefined;
    const dir =
        identity === undefined
            ? join(root, at)
            : join('/.vol', String(identity.dev), String(identity.ino));
    return async (program: string, args: readonly string[], input?: Uint8Array): Promise<Ran> => {
        try {
            return await programs.run(context, {
                args,
                dir,
                env: ['LC_ALL=C'],
                program,
                ...(input === undefined ? {} : { input: new Value('', input) }),
            });
        } catch (error) {
            throw mac && error instanceof UnstartedError
                ? new ForeignError('its disk cannot trade two names in one step', 'disk')
                : error;
        }
    };
}

type Running = Awaited<ReturnType<typeof runnerIn>>;

function failing(ran: Ran, says: string): Error {
    const why = ran.errors.trim();
    return full.test(why)
        ? new ForeignError(`${says}: the disk is full`, 'full')
        : new ForeignError(`${says}: ${why}`, 'kept');
}

async function carriedBy(run: Running, mac: boolean, name: string): Promise<Carried> {
    const ran = await run('/bin/ls', [mac ? '-lneO@' : '-ln', `./${name}`]);
    if (ran.exit !== 0) {
        throw failing(ran, `what ${name} carries cannot be read`);
    }
    const [first = '', ...rest] = ran.output.split('\n').filter((line) => line.trim() !== '');
    const [mode = '', uid = '', gid = '', flags = ''] = first.trim().split(/\s+/u).toSpliced(1, 1);
    return {
        attributes: rest
            .filter((line) => line.startsWith('\t'))
            .map((line) => line.trim())
            .filter((line) => !systems.has(line.split('\t')[0] ?? '')),
        list: rest.filter((line) => !line.startsWith('\t')).map((line) => line.trim()),
        plain: mac ? [mode.slice(0, 10), uid, gid, flags] : [mode, uid, gid],
    };
}

// invariant: a file its owner locked, made read only, or whose access list forbids something, is his word that it does
// not change, and is left so.
function open(name: string, { list, plain }: Carried): void {
    const [mode = ''] = plain;
    const flags = plain[3] ?? '';
    const lock = flags.split(',').find((flag) => locks.has(flag));
    if (lock !== undefined) {
        throw new ForeignError(`${name} is locked (${lock})`, 'locked');
    }
    if (mode[2] !== 'w') {
        throw new ForeignError(`${name} is read only`, 'locked');
    }
    const denied = list.find((line) => line.includes(' deny '));
    if (denied !== undefined) {
        throw new ForeignError(`the access list of ${name} says \`${denied}\``, 'locked');
    }
}

// value: the first thing a file carries that its copy does not, in words.
function lostBy(was: Carried, is: Carried): string | undefined {
    const words = ['rights', 'owner', 'group', 'flags'];
    const at = was.plain.findIndex((one, index) => one !== is.plain[index]);
    if (at !== -1) {
        return `its ${words[at] ?? 'rights'}, ${was.plain[at] ?? ''}`;
    }
    if (was.list.join('\n') !== is.list.join('\n')) {
        return 'its access list';
    }
    const attribute = was.attributes.find((one) => !is.attributes.includes(one));
    return attribute === undefined ? undefined : `its attribute ${attribute.split('\t')[0] ?? ''}`;
}

// invariant: the copy carries all the file carries before it takes its name, and holds the new text whole on the disk.
// One thing it cannot carry, and the file is refused and left as it is. Whoever asks removes a copy left by a refusal.
export async function twinned(
    context: Context,
    files: Files,
    twins: Twins,
    {
        aside,
        data,
        name,
    }: { readonly aside: string; readonly data: Uint8Array; readonly name: string },
): Promise<void> {
    const run = await runnerIn(context, files, twins, dirname(name));
    const [from, to] = [basename(name), basename(aside)];
    const was = await carriedBy(run, twins.mac, from);
    open(from, was);
    const copy = await run('/bin/cp', [
        twins.mac ? '-p' : '--preserve=all',
        `./${from}`,
        `./${to}`,
    ]);
    if (copy.exit !== 0) {
        throw failing(copy, `${from} cannot be copied with all it carries`);
    }
    const wrote = await run('/bin/dd', [`of=./${to}`, 'conv=fsync', 'status=none'], data);
    if (wrote.exit !== 0) {
        throw failing(wrote, `the new text of ${from} cannot be written`);
    }
    const lost = lostBy(was, await carriedBy(run, twins.mac, to));
    if (lost !== undefined) {
        throw new ForeignError(`${from} would lose ${lost}`, 'kept');
    }
}

// value: a file of ours left beside by a change that was cut, by its exact name.
const ours = /^\.spwn-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;

// invariant: what a change cut short left beside is removed by the next one in that folder, once it is over an hour old
// and by our own name alone. Nothing here refuses the change.
export async function swept(
    context: Context,
    files: Files,
    twins: Twins,
    at: string,
): Promise<void> {
    try {
        const run = await runnerIn(context, files, twins, at);
        const found = await run('/usr/bin/find', [
            '.',
            '-maxdepth',
            '1',
            '-type',
            'f',
            '-name',
            '.spwn-*',
            '-mmin',
            '+60',
        ]);
        const names = found.output.split('\n').map((line) => line.replace(/^\.\//u, ''));
        for (const one of names.filter((name) => ours.test(name))) {
            const read = await files.read(context, join(at, one), 16 * 1024 * 1024);
            await files.remove(context, join(at, one), read.seen);
        }
    } catch {
        // value: a leftover nobody can remove stays, and the next change tries again.
    }
}
