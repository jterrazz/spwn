import type { Machine } from '@spwn/test/double';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { spoken } from '../../../engine/__tests__/extensiontest/spoken.ts';
import type { KernelClock } from '../../../engine/system/contract/kernel.ts';
import type { Command, Ran, Runner } from '../../../engine/system/contract/local.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';

// value: the PATH and the variable every run of the engine's own `tart` is handed, and no other.
const environment = ['PATH=/usr/bin:/bin:/usr/sbin:/sbin', 'TART_HOME='];

// value: what the double says of the address of a guest that is running: it leases none.
const unleased = 'no IP address found';

// value: the guests of a proof, which the double of `tart` cannot stand: what a running guest answers a command run
// in it over the hypervisor's channel, with the input it was handed, none where the double's own words stand; and whether a run of a guest that is
// there boots it, held as the double holds a running guest until the proof ends, its address then the one given; and
// the machine of the double that stands for every image a registry holds, which a fetch by digest clones, each clone
// then holding in the engine's folder of guests the configuration of a Linux guest, where the engine reads its system;
// the bases of other systems a registry holds beside it, each by its repository, with the machine of the double that
// stands for it and the system a clone of it holds; the commands a running guest never ends, which run until the
// engine ends their run; whether a resize of a stopped guest, which the double proves no answer of, is done; what the
// Mac's table of routes says of its default route, which no double of a program of the Mac stands for; and, by guest,
// the lease the hypervisor lists and the address the wire answers through the ARP resolver, which may differ.
export type Guests = {
    readonly address?: string;
    readonly answers?: (name: string, command: readonly string[], input: string) => Ran | undefined;
    readonly bases?: Readonly<Record<string, { readonly machine: string; readonly os: string }>>;
    readonly boots?: boolean;
    readonly holds?: (name: string, command: readonly string[]) => boolean;
    readonly leases?: Readonly<Record<string, string>>;
    readonly registry?: string;
    readonly resizes?: boolean;
    readonly route?: string;
    // value: what a program of this Mac answers to one line of words; none is a program the proof did not lay.
    readonly says?: (line: string) => Promise<string | undefined> | string | undefined;
    readonly wires?: Readonly<Record<string, string>>;
};

// value: what a proof saw of the engine's own `tart`: every run asked of it, each one the double did not answer, the
// end of every guest a proof booted, and what it is told once a guest holds a command.
export type Seen = {
    readonly asked: string[][];
    readonly ending: (() => void)[];
    readonly holds: () => void;
    readonly unanswered: string[];
};

// value: the double, the guests a proof lays over it, the engine's folder of guests, the input of the run, and what the
// proof sees.
type Stood = {
    readonly double: Machine;
    readonly folder: string;
    readonly guests: Guests;
    readonly input: string;
    readonly seen: Seen;
};

// value: the words a Linux guest is powered off with from inside, which end the double's hold of it once they ran.
const poweroff = 'systemctl --no-block poweroff';

// value: what a guest's shell says of a command it does not have.
const missing: Ran = {
    errors: 'the guest of the proof has no such command\n',
    exit: 127,
    output: '',
};

function asks(double: Machine, args: readonly string[]): Ran {
    const said = double.run({ argv: ['tart', ...args] });
    return { errors: said.stderr, exit: said.exit, output: said.stdout };
}

// value: whether the double lists a machine, and running: its own word, whatever the proof's guests are.
export function listed(double: Machine, name: string): boolean | undefined {
    const found: unknown = JSON.parse(asks(double, ['list', '--format', 'json']).output);
    if (!Array.isArray(found)) {
        return undefined;
    }
    const one = found.find(
        (each: unknown): each is { Name: string; Running: boolean } =>
            typeof each === 'object' && each !== null && 'Name' in each && each.Name === name,
    );
    return one?.Running;
}

// invariant: a guest is a guest's alone. What `tart` says of a machine stopped or not there is always the double's;
// only where the double itself lists the machine running does a proof's guest answer a command run in it, in the
// place of the double's word that it holds no agent; `true` alone is always answered. A guest powered off from inside is the double's hold ended.
function executed(stood: Stood, name: string, command: readonly string[]): Ran {
    const { double, guests } = stood;
    if (command.join(' ') === 'true' && listed(double, name) === true) {
        return { errors: '', exit: 0, output: '' };
    }
    if (guests.answers === undefined) {
        return asks(double, ['exec', name, ...command]);
    }
    if (listed(double, name) !== true) {
        return asks(double, ['exec', name, command[0] ?? '']);
    }
    const ran = guests.answers(name, spoken(command).argv, stood.input) ?? missing;
    if (ran.exit === 0 && command.slice(-3).join(' ') === poweroff) {
        asks(double, ['stop', '--timeout', '0', name]);
    }
    return ran;
}

// invariant: a guest the proof gives a lease or a wire answer is answered at it, the wire's on a run asked through the
// ARP resolver and the lease's on any other, whatever the guest runs or not; any other guest's address is the proof's
// only where the double says the guest runs and leases none.
function addressed(stood: Stood, args: readonly string[]): Ran {
    const [, name = ''] = args;
    const table = args.includes('arp') ? stood.guests.wires : stood.guests.leases;
    const given = table?.[name];
    if (given !== undefined) {
        return { errors: '', exit: 0, output: `${given}\n` };
    }
    const said = asks(stood.double, args);
    const { address } = stood.guests;
    if (address === undefined || said.exit !== 1 || said.errors.trim() !== unleased) {
        return said;
    }
    return { errors: '', exit: 0, output: `${address}\n` };
}

// invariant: a fetch from a registry by digest is a clone of the machine of the double that stands for its images, or
// for the base of its repository where the proof lays one, and every clone then holds the configuration of that base's
// system, a Linux guest's otherwise, where the engine reads its system; a clone of a guest of the folder holds the
// system that guest holds.
function cloned(stood: Stood, registry: string, args: readonly string[]): Ran {
    const [, source = '', name = ''] = args;
    const { from, os } = sourceOf(stood, registry, source);
    const said = asks(stood.double, ['clone', from, name]);
    if (said.exit === 0) {
        const folder = join(stood.folder, 'vms', name);
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, 'disk.img'), '', { mode: 0o600 });
        writeFileSync(join(folder, 'config.json'), `${JSON.stringify({ os })}\n`);
    }
    return said;
}

// value: the machine of the double a clone is made from, and the system the clone holds.
function sourceOf(
    stood: Stood,
    registry: string,
    source: string,
): { readonly from: string; readonly os: string } {
    if (!source.includes('@sha256:')) {
        return { from: source, os: systemOfGuest(stood.folder, source) };
    }
    const base = stood.guests.bases?.[source.split('@sha256:')[0] ?? ''];
    return base === undefined
        ? { from: registry, os: 'linux' }
        : { from: base.machine, os: base.os };
}

// value: the system a guest of the folder holds, read from its configuration; a Linux guest's where none is read.
function systemOfGuest(folder: string, guest: string): string {
    const config = join(folder, 'vms', guest, 'config.json');
    if (!existsSync(config)) {
        return 'linux';
    }
    const read: unknown = JSON.parse(readFileSync(config, 'utf8'));
    const os: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'os') : undefined;
    return typeof os === 'string' ? os : 'linux';
}

// invariant: a run of a guest the double lists stopped is, where the proof's guests boot, the double's own hold of
// that guest, and lasts until the proof ends.
async function booted(stood: Stood, name: string): Promise<Ran> {
    stood.double.serve({ env: { MACHINE: name }, process: 'held', program: 'tart' });
    return await new Promise<Ran>((resolve) => {
        stood.seen.ending.push(() => {
            resolve({ errors: '', exit: 0, output: '' });
        });
    });
}

// invariant: a command a running guest holds ends only when the engine ends its run, and answers then as a command
// killed; one handed an input is asked with `-i` before its guest; the proof is told it holds one. Every other command is answered as `executed` says.
async function exec(stood: Stood, context: Context, asked: readonly string[]): Promise<Ran> {
    const [name = '', ...command] = asked[0] === '-i' ? asked.slice(1) : asked;
    if (listed(stood.double, name) !== true || stood.guests.holds?.(name, command) !== true) {
        return executed(stood, name, command);
    }
    stood.seen.holds();
    const killed: Ran = { errors: '', exit: 137, output: '' };
    if (context.signal.aborted) {
        return killed;
    }
    return await new Promise<Ran>((resolve) => {
        context.signal.addEventListener(
            'abort',
            () => {
                resolve(killed);
            },
            { once: true },
        );
    });
}

// value: a clock over the kernel's that the proof moves past every wait longer than `span` once a guest holds a
// command, a wait cancelled ending at once; every shorter wait is the kernel's own.
export function moving(clock: KernelClock, span: number, held: Promise<boolean>): KernelClock {
    return {
        monotonic: () => clock.monotonic(),
        now: () => clock.now(),
        timer: async (at, cancelled) => {
            if (at - clock.now() <= span) {
                await clock.timer(at, cancelled);
                return;
            }
            const ended = Promise.withResolvers<boolean>();
            cancelled?.addEventListener(
                'abort',
                () => {
                    ended.resolve(true);
                },
                { once: true },
            );
            await Promise.race([held, ended.promise]);
        },
    };
}

async function answered(stood: Stood, context: Context, args: readonly string[]): Promise<Ran> {
    const { double, guests } = stood;
    const [verb, name = ''] = args;
    const last = args.at(-1) ?? '';
    if (verb === 'run' && guests.boots === true && listed(double, last) === false) {
        return await booted(stood, last);
    }
    if (verb === 'clone' && guests.registry !== undefined) {
        return cloned(stood, guests.registry, args);
    }
    if (verb === 'exec') {
        return await exec(stood, context, args.slice(1));
    }
    if (verb === 'set') {
        return resized(stood, name, args);
    }
    return verb === 'ip' ? addressed(stood, args) : asks(double, args);
}

// invariant: a resize of a stopped guest is done where the proof's guests say so; any other is the double's word.
function resized(stood: Stood, name: string, args: readonly string[]): Ran {
    return stood.guests.resizes === true && listed(stood.double, name) === false
        ? { errors: '', exit: 0, output: '' }
        : asks(stood.double, args);
}

// invariant: a run of `tart` is answered by the double only when it is the engine's own `tart`, handed the engine's
// folder of guests and nothing else; any other run is a finding the proof fails on.
export function tartOf(
    double: Machine,
    place: { readonly binary: string; readonly guests: string },
    seen: Seen,
    guests: Guests = {},
): Runner {
    const want = [environment[0], `${environment[1]}${place.guests}`];
    const stood = { double, folder: place.guests, guests, seen };
    const own = (command: Command): boolean =>
        command.program === place.binary &&
        command.env?.length === want.length &&
        command.env.every((one, at) => one === want[at]);
    return {
        run: async (context, command: Command): Promise<Ran> => {
            const args = command.args ?? [];
            seen.asked.push([...args]);
            if (
                command.program === '/sbin/route' &&
                args.join(' ') === '-n get default' &&
                guests.route !== undefined
            ) {
                return { errors: '', exit: 0, output: guests.route };
            }
            const says = await guests.says?.([command.program, ...args].join(' '));
            if (says !== undefined) {
                return { errors: '', exit: 0, output: says };
            }
            if (!own(command)) {
                seen.unanswered.push(
                    `${command.program} ${args.join(' ')}: env ${(command.env ?? []).join(' ')}`,
                );
                return { errors: '', exit: 127, output: '' };
            }
            try {
                const input = new TextDecoder().decode(command.input?.reveal());
                return await answered({ ...stood, input }, context, args);
            } catch (error) {
                const why = error instanceof Error ? error.message : String(error);
                seen.unanswered.push(why);
                return { errors: why, exit: 127, output: '' };
            }
        },
    };
}
