import { deepStrictEqual, equal, match, ok, rejects, throws } from 'node:assert/strict';

import type { Ground, Machine } from './machine.ts';
import { pkg, placed, server } from './machine.ts';

const refresh = ['apt-get', 'update', '-qq'];
const inC = ['/usr/bin/env', 'LC_ALL=C'];
const messages = ['/usr/bin/env', 'LANGUAGE=C'];
const apt = [...messages, 'apt-get', 'install', '-y', '-qq', '--no-remove', 'clock=1.0'];
const quiet = ['/usr/bin/env', 'HOMEBREW_NO_AUTO_UPDATE=1', 'HOMEBREW_NO_AUTOREMOVE=1'];
const brew = [...messages, ...quiet, 'brew', 'install'];
const sh = ['/bin/sh', '-c', 'install-clock'];
const address = 'https://example.org/clock.sh';
const secured = ['--proto', '=https', '--proto-redir', '=https'];
const bounded = ['--connect-timeout', '20', '--max-time', '60', '--max-filesize', '131072'];
const fetch = ['/usr/bin/curl', '-fsSL', '--globoff', ...secured, ...bounded];
const bash = ['/bin/bash', '-c', `echo the installer served at ${address}\n`];
const command = ['/bin/sh', '-c', 'command -v "$1"', 'sh', 'clock'];
const path = ['/bin/sh', '-c', 'test -e "$HOME/$1"', 'sh', '.clock'];

type Action = readonly string[];

export type Input = { readonly machine: Machine; readonly text: string };
async function installed(
    { machine, text }: Input,
    ground: Ground & { readonly root?: boolean },
    steps: readonly Action[],
    state: readonly string[],
): Promise<void> {
    const { dev, install } = machine(text, ground);
    const before = new Set(dev.held);
    const result = await install();
    deepStrictEqual(result.steps, steps);
    deepStrictEqual(result.admin, ground.root === true ? steps : []);
    deepStrictEqual(
        [...dev.held].filter((item) => !before.has(item)),
        state,
    );
    const carried = result.ran.filter((argv) => steps.some((step) => Bun.deepEquals(argv, step)));
    deepStrictEqual(carried, steps);
}

async function probe(input: Input, sign: Action, steps: readonly Action[]): Promise<void> {
    await checkedProbe(input, sign, steps, false);
    await checkedProbe(input, sign, steps, true);
}
const signs = new Map<Action, string>([
    [command, 'command:clock'],
    [path, 'path:~/.clock'],
]);
async function checkedProbe(
    { machine, text }: Input,
    sign: Action,
    steps: readonly Action[],
    present: boolean,
): Promise<void> {
    const key = signs.get(sign);
    ok(key !== undefined);
    const { asked, install, origin } = machine(text, { held: present ? [key] : [] });
    const { admin, ran, record, steps: planned } = await install();
    ok(
        asked.some((argv) => Bun.deepEquals(argv, sign)),
        `missing probe ${sign.join(' ')}`,
    );
    deepStrictEqual(planned, present ? [] : steps);
    deepStrictEqual(admin, present || steps.includes(bash) ? [] : steps);
    if (present) {
        deepStrictEqual(ran, []);
        equal(record, undefined);
        deepStrictEqual(
            asked.filter(([program]) => program === '/usr/bin/curl'),
            [],
        );
    } else if (steps.includes(bash)) {
        deepStrictEqual(
            asked.filter(([program]) => program === '/usr/bin/curl'),
            [[...fetch, '-K', '-', '<', `url = "${address}"`]],
        );
        ok(ran.some((argv) => Bun.deepEquals(argv, bash)));
        deepStrictEqual(record?.names, [address]);
        equal(record?.source, origin(text));
    } else if (steps.includes(sh)) {
        deepStrictEqual(record?.names, ['install-clock']);
        equal(record?.source, origin(text));
    }
}

async function refused({ machine, text }: Input): Promise<void> {
    const { refuse, asked } = machine(text);
    const told = await refuse();
    deepStrictEqual(told, [
        2,
        '',
        'plugins.unfit: @case/clock: its app is seen by a `script`, which nothing reads for an app yet: an app is seen by one `command` on the PATH or one `path` on the machine',
    ]);

    deepStrictEqual(
        asked.filter(([program]) => program !== 'uname'),
        [],
    );
}

async function packaged({ machine, text }: Input): Promise<void> {
    const { dev, install } = machine(text, { system: 'bare macos' });
    const { admin, steps } = await install();
    equal(steps.length, 1);
    deepStrictEqual(admin, steps);
    deepStrictEqual(admin[0]?.slice(3), ['sh', pkg, 'admin', '<', `url = "${pkg}"`]);
    match(admin[0]?.[2] ?? '', /HOMEBREW_PKG_USER -string "\$2"/u);
    deepStrictEqual([...dev.held], [`pkg:${pkg}`, 'brew']);
}

async function manager({ machine, text }: Input): Promise<void> {
    const { asked, dev, install, update } = machine(text, { manager: true, system: 'bare macos' });
    const { admin, ran, steps } = await install();
    const script = [
        '/bin/sh',
        '-c',
        'echo the installer served at https://brew.example/install.sh\n',
    ];
    const formula = [...brew, '--formula', 'clock'];
    deepStrictEqual(steps, [script, formula]);
    deepStrictEqual(admin, []);
    // invariant: the installer reads what Homebrew holds before the formula, then the receipt of the copy it installed.
    const receipt = ran.findIndex((argv) => argv[3] === '-ec');
    match(ran[receipt]?.[4] ?? '', /INSTALL_RECEIPT\.json/u);
    deepStrictEqual(ran.with(receipt, ran[receipt]?.toSpliced(4, 1) ?? []), [
        ['uname', '-s'],
        ['/usr/bin/sandbox-exec', '-p', 'profile', ...script],
        [...inC, 'brew', 'info', '--formula', '--json=v2', 'clock'],
        [...inC, 'brew', 'list', '--formula'],
        formula,
        [...inC, '/bin/sh', '-ec', 'sh', 'brew', 'clock'],
        [...inC, 'brew', 'list', '--formula'],
    ]);
    deepStrictEqual([...dev.held], ['brew', 'formula:clock']);
    // invariant: the word names the plugin's command, so only the keys the file gives it reach the formula's record.
    const start = asked.length;
    await update('--manager', 'clock');
    deepStrictEqual(
        asked
            .slice(start)
            .filter((argv) => argv.includes('upgrade') && !argv.includes('--dry-run')),
        [[...brew.slice(0, -1), 'upgrade', '--formula', 'clock']],
    );
}

async function selected({ machine, text }: Input, mac: boolean): Promise<void> {
    const accepts = machine(text, { system: mac ? 'macos' : 'linux' });
    const { admin, ran, steps } = await accepts.install();
    deepStrictEqual(steps, [sh]);
    deepStrictEqual(admin, []);
    deepStrictEqual(ran, [
        ['uname', '-s'],
        mac ? ['/usr/bin/sandbox-exec', '-p', 'profile', ...sh] : sh,
    ]);
    const other = machine(text, { system: mac ? 'linux' : 'macos' });
    await rejects(other.prepare(), /plugins.no-method/u);
    if (!mac) {
        throws(accepts.elsewhere, /plugins.no-method/u);
    }
}

async function assistant({ machine, text }: Input): Promise<void> {
    const { dev, install, origin } = machine(text, { held: ['git', 'jq'] });
    const { admin, steps } = await install();
    equal(steps.length, 2);
    deepStrictEqual(admin, []);
    const mark = dev.homeFiles.get('.claude/skills/clock/.spwn-skill');
    equal(
        mark,
        `https://github.com/team/clock.git skills/clock 0123456789abcdef0123456789abcdef01234567 @case/clock ${origin(text, server)}\n`,
    );
    deepStrictEqual(JSON.parse(dev.homeFiles.get('.claude.json') ?? '{}'), {
        mcpServers: {
            clock: { args: ['-y', 'clock-mcp@1.2.3'], command: 'npx', type: 'stdio' },
            mine: { command: 'mine' },
        },
        theme: 'dark',
    });
}

const mac = { held: ['brew'], system: 'bare macos' } as const;

export const trials = new Map<string, (input: Input) => Promise<void>>([
    [
        'Install two Debian packages in order',
        async (input) => {
            await installed(
                input,
                { root: true },
                [refresh, apt, [...apt.slice(0, -1), 'clock-data=1.0']],
                ['apt:clock', 'apt:clock-data'],
            );
        },
    ],
    [
        'Install a formula',
        async (input) => {
            await installed(input, mac, [[...brew, '--formula', 'clock']], ['formula:clock']);
        },
    ],
    [
        'Install a cask',
        async (input) => {
            await installed(input, mac, [[...brew, '--cask', 'clock']], ['cask:clock']);
        },
    ],
    [
        'Install a purchased app by ID',
        async (input) => {
            await installed(
                input,
                { root: true, held: ['mas', 'mas-account'], system: 'macos' },
                [
                    [
                        ...messages,
                        '/bin/sh',
                        '-c',
                        'exec "$0" "$@" 2>&1',
                        '/opt/homebrew/bin/mas',
                        'install',
                        '424389933',
                    ],
                ],
                ['mas-app:424389933@11.1'],
            );
        },
    ],
    [
        'Add a global Bun package',
        async (input) => {
            await installed(
                input,
                { held: ['bun'] },
                [['bun', 'add', '-g', 'clock@1.0.0']],
                ['bun:clock@1.0.0'],
            );
        },
    ],
    [
        'Install a Python tool',
        async (input) => {
            await installed(
                input,
                { held: ['uv'] },
                [['uv', 'tool', 'install', 'clock==1.0.0']],
                ['uv:clock'],
            );
        },
    ],
    ['Install Homebrew for the current account', packaged],
    ['Bootstrap the missing manager before its formula', manager],
    [
        'Skip the app when its command exists',
        async (input) => {
            await probe(input, command, [sh]);
        },
    ],
    [
        'Skip the app when its path exists',
        async (input) => {
            await probe(input, path, [refresh, apt]);
        },
    ],
    ['Reject an app script probe before it runs', refused],
    [
        'Run a written script as administrator unless its command exists',
        async (input) => {
            await probe(input, command, [sh]);
        },
    ],
    [
        'Fetch the script once and pass its bytes to Bash unless its path exists',
        async (input) => {
            await probe(input, path, [bash]);
        },
    ],
    [
        'Select the Mac script on Darwin only',
        async (input) => {
            await selected(input, true);
        },
    ],
    [
        'Select a Debian script only on Debian',
        async (input) => {
            await selected(input, false);
        },
    ],
    ['Install a skill and a pinned server for the provided assistant', assistant],
    [
        'Place and include exact files and merge with existing settings',
        async (input) => {
            await placed(input.machine, input.text);
        },
    ],
]);
