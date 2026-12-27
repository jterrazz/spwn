import { accounts } from '@spwn/extensions/accounts';
import { automations } from '@spwn/extensions/automations';
import { ports } from '@spwn/extensions/ports';
import { servers } from '@spwn/extensions/servers';
import { storage } from '@spwn/extensions/storage';

import type { Ran } from '../../../engine/system/contract/local.ts';
import type { Extension } from '../../../extension/extension.ts';
import { writes } from '../../../extension/vocabulary.ts';
import { given, named } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import { shownAs } from '../../../kernel/confirmation/known.ts';
import { from } from '../../../kernel/failure/mode.ts';
import { homeAnswers } from '../../../machine/plugin/specs/plugin/__setup__/home.adapter.ts';
import { Effect } from '../../../plugin/plugin.ts';
import { debian, library } from './library.ts';
import { fleet } from './machines.ts';

const context = background();

// value: a setting of the proofs, as a plugin of the store gives one.
const welcoming = new Effect({
    name: 'welcome',
    set: () => [writes('say the word of welcome', ['motd'])],
    summary: 'Whether the machine says its word of welcome.',
    undo: [writes('say it one last time', ['motd'])],
});

// value: the job of a Mac whose program is gone, and its file.
const job = 'com.example.sync';
const file = `<plist version="1.0"><dict><key>Label</key><string>${job}</string><key>ProgramArguments</key><array><string>/Applications/Gone.app/gone</string></array></dict></plist>`;

const said = (output: string, exit = 0): Ran => ({ errors: '', exit, output });

const encoded = (text: string): string => `${Buffer.from(text).toString('base64')}\n`;

// value: what the homes of the guests hold: a file of the job, and an npm that left `.npm` for the place its settings
// name; a folder is told by one identity, the same on a machine made again.
function held(command: readonly string[]): Ran | undefined {
    const at = command.indexOf('spwn-door');
    const [, script = ''] = command.slice(1);
    const [folder = '', name = ''] = command.slice(at + 1);
    if (at === -1) {
        return undefined;
    }
    if (script.includes('base64')) {
        const files: Readonly<Record<string, string>> = {
            '.npmrc': 'cache=~/kept/npm\n',
            [`${job}.plist`]: file,
        };
        const found = files[name] ?? files[folder];
        return found === undefined ? undefined : said(encoded(found));
    }
    if (script.includes('[ -d "$p" ] || exit 1') && name === '') {
        const identity = script.includes('/usr/bin/stat') ? '1:22:333' : '';
        return folder === '.npm' ? said(identity) : said('', 1);
    }
    return undefined;
}

const answers: Readonly<Record<string, string>> = {
    'df -Pk /':
        'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/vda1 100000 40000 60000 40% /\n',
    'gh api user --jq .login': 'ada\n',
    'id -u': '501\n',
    'launchctl list': `PID\tStatus\tLabel\n-\t0\t${job}\n`,
    'printenv HOME': '/home/me\n',
};

const darwin = said('Darwin\narm64\nProductName: macOS\nProductVersion: 26.0\n');

// value: what a guest answers beside the Debian of the proofs: its home, its sign-in, and on `mac` a Mac's own words.
function beside(name: string, command: readonly string[]): Ran | undefined {
    const line = command.join(' ');
    if (name === 'mac' && line.startsWith('sh -c uname -s')) {
        return darwin;
    }
    if (command.includes('motd')) {
        return said('');
    }
    const known = answers[line];
    return known === undefined ? held(command) : said(known);
}

// value: what a guest answers of `tool`, whose version in apt is the one given.
function packaged(command: readonly string[], version: string): Ran | undefined {
    if (command[1] === '-ec' && command.at(-1) === 'tool') {
        return said(`${version}\n31:1700000000.123456789\n`);
    }
    if (command[0] === 'sudo' && command.includes('install')) {
        return said(`Unpacking tool (${version}) ...\n`);
    }
    return command.join(' ').endsWith('apt-get -s remove tool')
        ? said('Remv tool [1.0]\n')
        : undefined;
}

type Asked = { readonly code: string; readonly seen: string; readonly subject: string };

// value: the words that make a machine of a proof, `job` a throwaway.
const made = (name: string): readonly string[] => [
    'create',
    name,
    '--image',
    'base',
    ...(name === 'job' ? ['--ephemeral'] : []),
];

// value: the version of the package apt has, and the one in the machine where it is another, which an update moves.
type World = { held?: string | undefined; now: Date; version: string };

function upgraded(world: World, command: readonly string[]): void {
    if (world.held !== undefined && command[0] === 'sudo' && command.includes('--only-upgrade')) {
        world.held = command.at(-1)?.replace('tool=', '');
    }
}

async function stood(world: World, rooted: string[], more: readonly Extension[]) {
    const guest = debian(rooted);
    return await fleet(
        [
            { name: 'dev', running: true, whole: true },
            { image: 'macos', name: 'mac', running: true, whole: true },
            { name: 'base', recorded: false, running: false, whole: true },
        ],
        {
            besides: library,
            extensions: [accounts(), automations(), ports(), servers(), storage(), ...more],
            guests: {
                ...guest,
                answers: (name, command, input) => {
                    const ran = guest.answers?.(name, command, input);
                    upgraded(world, command);
                    const own =
                        packaged(command, world.held ?? world.version) ?? beside(name, command);
                    if (own !== undefined) {
                        return own;
                    }
                    const home = homeAnswers(new Map(), new Set(), command);
                    const answer = home ? { errors: '', ...home } : ran;
                    const at = command[0] === 'dpkg-query' ? world.held : undefined;
                    return (
                        answer && {
                            ...answer,
                            output: answer.output.replace('1.0', at ?? world.version),
                        }
                    );
                },
                registry: 'base',
                resizes: true,
            },
            world: { clock: { now: () => world.now }, effects: [welcoming] },
        },
    );
}

// value: dev and a Mac, running, beside the image they are made from: the version of the package apt has, the clock
// their creation is read on, what ran as root in them, and each call asked in a context; with `more` parts beside its own.
export async function dev(...more: readonly Extension[]) {
    const world: World = { now: new Date('2026-11-30T00:00:00Z'), version: '1.0' };
    const rooted: string[] = [];
    const on = await stood(world, rooted, more);
    const told = async (name: string, input: object, asked: Context): Promise<Asked> => {
        const call = on.calls.find((one) => one.meta().name === name);
        try {
            await call?.invoke(asked, JSON.stringify(input));
            return { code: 'ran', seen: '', subject: '' };
        } catch (error) {
            const { mode, seen, subject } = from(error);
            return { code: mode.code, seen, subject };
        }
    };
    // value: the exits of a machine deleted and made again under its name, started unless it is to stay stopped.
    const remade = async (name = 'dev', stopped = false): Promise<readonly number[]> => {
        world.now = new Date('2026-12-01T00:00:00Z');
        const exits: number[] = [];
        if (name === 'mac') {
            on.double.run({ argv: ['tart', 'stop', '--timeout', '0', name] });
        }
        for (const line of [
            ['stop', name, '--yes'],
            ['delete', name, '--confirm', name],
            made(name),
            ...(stopped ? [] : [['start', name]]),
        ]) {
            const [exit] = await on.run('machines', ...line);
            exits.push(exit);
        }
        return exits;
    };
    return { on, remade, rooted, told, world };
}

// value: dev() with the machine of an asking call as that call needs it.
export async function readied({ machine: on = machine, ready = [], stopped }: Asking) {
    const ground = await dev();
    const exits: number[] = [];
    const lines = [
        ...(on === 'job' ? [['machines', ...made(on)]] : []),
        ...(ready.length === 0 ? [] : [ready]),
        ...(stopped === true && on !== 'job' ? [['machines', 'stop', on, '--yes']] : []),
    ];
    for (const line of lines) {
        const [exit] = await ground.on.run(...line);
        exits.push(exit);
    }
    return { ...ground, exits };
}

// value: the word a person types at the question that carried that mark, or their yes where it asks for no word.
export function typed(seen: string, word: string): Context {
    const shown = shownAs(context, seen);
    return given(word === '' ? shown : named(shown, word));
}

// value: one asking call that names a machine, as a person asks it at a terminal: its input, the word it waits for, none
// for a yes, the machine it is on where it is not `dev`, whether that machine is stopped, and what is run beforehand on
// each machine of that name, the one asked about and the one made again.
export type Asking = {
    readonly input: Readonly<Record<string, string>>;
    readonly machine?: string;
    readonly ready?: readonly string[];
    readonly stopped?: true;
    readonly word?: string;
};

const machine = 'dev';
const tool = { input: { machine, plugin: 'tool' }, word: 'tool' };
const installed = ['plugins', 'install', 'tool', '--on', machine, '--confirm', 'tool'];
const kept = { input: { machine, plugin: 'npm' }, word: 'npm' };

// value: every call of the program that asks a person and names a machine, which the rule below holds to be them all.
export const asking: Readonly<Record<string, Asking>> = {
    'accounts.sign-out': { input: { machine, service: 'gh' } },
    'automations.remove': { input: { label: job, machine: 'mac' }, machine: 'mac', word: job },
    'machinefile.apply': { input: { machine, machinefile: 'kit', seen: '7d46a12686376777' } },
    'machinefile.unfollow': { input: { machine } },
    'machinefile.update': { input: { machine, machinefile: 'kit', seen: '667be4e5fdce25b4' } },
    'machines.cleanup': { input: { machine: 'job' }, machine: 'job', stopped: true },
    'machines.delete': { input: { name: machine }, stopped: true, word: machine },
    'machines.restart': { input: { machine } },
    'machines.stop': { input: { machine } },
    'plugins.install': tool,
    'plugins.remove': { ...tool, ready: installed },
    'plugins.update': { ...tool, ready: installed },
    'ports.share': { input: { machine, port: '3000', to: 'public' }, word: 'public' },
    'rules.choose': { input: { choice: 'inherit', machine, rule: 'difference' } },
    'servers.disable': { input: { machine } },
    'servers.enable': { input: { machine }, word: machine },
    'settings.unset': { input: { machine, name: 'welcome' } },
    'storage.erase': kept,
    'storage.free': { input: { machine } },
    'storage.move': kept,
};

// value: the commands that change a guest, share a port of it, sign it out or stop a job of it.
const acts = /^(?:clone|create|delete|rename|run|set|stop) |\b(?:bootout|funnel|logout|serve)\b/u;

export const acting = (asked: readonly (readonly string[])[]): readonly string[] =>
    asked.map((one) => one.join(' ')).filter((line) => acts.test(line));
