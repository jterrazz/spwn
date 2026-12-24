import { join } from 'node:path';

import type { Ran } from '../../../../engine/system/contract/local.ts';
import { lay } from '../../__setup__/laid.ts';
import { debian } from '../../__setup__/library.ts';
import { fleet } from '../../__setup__/machines.ts';
import type { Fleet, Options } from '../../__setup__/machines.ts';

const encoder = new TextEncoder();

const base = `ghcr.io/cirruslabs/ubuntu@sha256:${'2'.repeat(64)}`;

// value: the files a proof of the previews edits between two calls: a Library whose image is built here, a pack that
// holds the plugin `tool`, and the plugins: `tool` by apt, `setup` a script that names an address, and `asked`, a
// script fetched from its address.
export type Shelf = Record<'machinefile' | 'pack' | 'plugin', Map<string, string>>;

function shelf(): Shelf {
    return {
        machinefile: new Map([
            [
                '@studio/ubuntu-24.04',
                `kind: image\nsummary: 'Ubuntu 24.04.'\nfrom: ${base}\ncooked: []\n`,
            ],
        ]),
        pack: new Map([['kit', "kind: pack\nsummary: 'A kit.'\nplugins: [tool]\n"]]),
        plugin: new Map([
            ['tool', "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n"],
            [
                'setup',
                "kind: plugin\nsummary: 'Sets the tool up.'\nrequires: [tool]\napp:\n    install:\n        script:\n            - run: 'curl -fsSL https://tools.example/setup.tgz -o setup.tgz'\n              installed-if: { path: /opt/setup }\n",
            ],
            [
                'asked',
                "kind: plugin\nsummary: 'Its maker serves it.'\napp:\n    install:\n        script:\n            - url: https://tools.example/install.sh\n              installed-if: { path: /opt/asked }\n",
            ],
        ]),
    };
}

// value: what the guests of a proof answer now: the version apt holds `tool` at, what they say they are, a path they
// hold, how apt ends its dry run, what the refresh of its lists prints, what the account's own zsh says of its path (`looks`), and the words of a command root runs that is
// refused there.
export type Guest = {
    arch: string;
    dry?: Ran;
    fails?: string;
    holds?: string;
    lists?: string;
    looks?: string;
    release: string;
    version: string;
};

const reader =
    (held: ReadonlyMap<string, string>) =>
    async (_context: unknown, name: string): Promise<readonly [Uint8Array, boolean]> => {
        const raw = held.get(name);
        return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
    };

function said(output: string): Ran {
    return { errors: '', exit: 0, output };
}

// value: how a command root runs ends when the guest refuses it.
function stopped({ fails }: Guest, command: readonly string[]): Ran | undefined {
    return fails !== undefined && command[0] === 'sudo' && command.join(' ').includes(fails)
        ? { errors: '', exit: 100, output: '' }
        : undefined;
}

// value: what the shells Spwn hands words to print: the refresh of apt's lists, and the account's own zsh.
function shelled({ lists, looks }: Guest, line: string): Ran | undefined {
    if (lists !== undefined && /^\/bin\/sh -c [^]*apt-get -q /u.test(line)) {
        return said(lists);
    }
    return looks !== undefined && line.includes('-lic ') ? said(looks) : undefined;
}

function answering(guest: Guest, before: NonNullable<ReturnType<typeof debian>['answers']>) {
    return (name: string, command: readonly string[], input: string): Ran | undefined => {
        const line = command.join(' ');
        if (line.includes('uname -s; uname -m;')) {
            return said(
                `Linux\n${guest.arch}\nID=ubuntu\nID_LIKE=debian\nVERSION_ID="${guest.release}"\n`,
            );
        }
        if (command[0] === 'apt-cache') {
            return said(`Package: tool\nVersion: ${guest.version}\n`);
        }
        if (
            guest.dry !== undefined &&
            command[0] === 'apt-get' &&
            command.includes('--print-uris')
        ) {
            return guest.dry;
        }
        if (guest.holds !== undefined && line === `/bin/sh -c test -e "$1" sh ${guest.holds}`) {
            return said('');
        }
        if (command[0] === 'curl') {
            return said('echo installed\n');
        }
        return shelled(guest, line) ?? stopped(guest, command) ?? before(name, command, input);
    };
}

// value: the composed core over that Library, the owner's file `machines/dev.yaml`, the runs made as root in its guests,
// and the clock of its engine, which a proof moves.
export type Pressing = {
    readonly clock: { at: number };
    readonly guest: Guest;
    readonly on: Fleet;
    readonly rooted: string[];
    readonly shelf: Shelf;
};

export const file = 'machines/dev.yaml';
export const written = "image: '@studio/ubuntu-24.04'\npacks: [kit]\nplugins: [setup]\n";

export async function pressing(extensions: Options['extensions'] = []): Promise<Pressing> {
    const held = shelf();
    const rooted: string[] = [];
    const clock = { at: Date.parse('2026-11-30T00:00:00Z') };
    const guest: Guest = { arch: 'aarch64', release: '24.04', version: '1.0' };
    const guests = debian(rooted);
    const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
        besides: () => ({
            images: async () => await Promise.resolve(['@studio/ubuntu-24.04']),
            library: reader(held.machinefile),
            pack: reader(held.pack),
            plugin: reader(held.plugin),
            plugins: async () => await Promise.resolve([...held.plugin.keys()]),
        }),
        extensions,
        guests: { ...guests, answers: answering(guest, guests.answers ?? (() => undefined)) },
        world: { clock: { now: () => new Date(clock.at) } },
    });
    lay(join(on.project, file), written);
    await on.run('images', 'update', 'ubuntu-24.04');
    return { clock, guest, on, rooted, shelf: held };
}

type Previewed = {
    readonly digest: string;
    readonly target: object;
    readonly plugins: readonly object[];
    readonly sources: readonly { readonly kind: string; readonly name: string }[];
    readonly steps: readonly { readonly does: string; readonly key: string }[];
    readonly coverable: boolean;
    readonly unknown: readonly {
        readonly key: string;
        readonly kind: string;
        readonly says: string;
    }[];
};

export type Covered = {
    readonly absent: readonly string[];
    readonly covered: boolean;
    readonly changes: readonly {
        readonly about: string;
        readonly key: string;
        readonly kind: string;
        readonly says: string;
    }[];
    readonly differences: readonly string[];
    readonly plan: {
        readonly digest: string;
        readonly notices?: readonly { readonly key: string; readonly says: string }[];
        readonly steps: readonly { readonly does: string }[];
    };
};

// value: whether an answer is a document that holds every key given, which its proof then reads.
function holding(read: unknown, ...keys: readonly string[]): boolean {
    return typeof read === 'object' && read !== null && keys.every((key) => key in read);
}

function isPreviewed(read: unknown): read is Previewed {
    return holding(read, 'coverable', 'digest', 'plugins', 'sources', 'steps', 'target', 'unknown');
}

function isCovered(read: unknown): read is Covered {
    return holding(read, 'absent', 'covered', 'differences', 'plan');
}

async function answered(on: Fleet, ...args: readonly string[]): Promise<unknown> {
    const [exit, out, told] = await on.run(...args);
    if (exit !== 0) {
        throw new Error(`${args.join(' ')}: ${String(exit)}: ${told}`);
    }
    return JSON.parse(out);
}

const ubuntu = ['ubuntu', '--release', '24.04', '--arch', 'arm64'] as const;

export async function preview(
    on: Fleet,
    of = file,
    system: readonly string[] = ubuntu,
): Promise<Previewed> {
    const flags = system.length === 0 ? [] : ['--system', ...system];
    const read = await answered(on, 'machinefile', 'preview', of, ...flags);
    if (!isPreviewed(read)) {
        throw new Error('the preview answered another document');
    }
    return read;
}

// value: the word each machine of a fleet was last created with, one of its own unless a proof gives it.
const words = new WeakMap<Fleet, Map<string, string>>();
let given = 0;

function wordOf(on: Fleet, name: string, press?: string): string {
    given += 1;
    const word = press ?? `word-${String(given)}`;
    words.set(on, new Map([...(words.get(on) ?? []), [name, word]]));
    return word;
}

// value: a machine made from a file with the preview of that digest, and started.
export async function create(
    on: Fleet,
    digest: string,
    of: {
        readonly from?: string;
        readonly image?: string;
        readonly name?: string;
        readonly press?: string;
    } = {},
): Promise<void> {
    const { from = file, image, name = 'dev', press } = of;
    await answered(
        on,
        'machines',
        'create',
        name,
        '--from',
        from,
        ...(digest === '' ? [] : ['--preview', digest, '--press', wordOf(on, name, press)]),
        ...(image === undefined ? [] : ['--image', image]),
    );
    await answered(on, 'machines', 'start', name);
}

export async function covered(
    on: Fleet,
    digest: string,
    name = 'dev',
    press = words.get(on)?.get(name) ?? '',
): Promise<Covered> {
    const word = press === '' ? [] : ['--press', press];
    const read = await answered(on, 'machinefile', 'covered', digest, '--on', name, ...word);
    if (!isCovered(read)) {
        throw new Error('the coverage answered another document');
    }
    return read;
}

// value: a create tied to a preview, its answer, and the machines there once it answered.
export async function tried(
    on: Fleet,
    ...asked: readonly string[]
): Promise<readonly [exit: number, code: string | undefined, made: boolean]> {
    const [exit, , told] = await on.run('machines', 'create', 'dev', '--from', file, ...asked);
    const [, listed] = await on.run('machines', 'list');
    return [exit, told.split(':')[0], listed.includes('"id":"dev"')];
}
