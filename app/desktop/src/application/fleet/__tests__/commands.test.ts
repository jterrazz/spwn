import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { commandOf, ENGINE_ACTS, readOf, verbOf } from '../commands.ts';
import type { Call } from '../model.ts';

const every = (): boolean => true;
const engine = (name: string): boolean => ENGINE_ACTS.has(name);
const oneMachine = (name: string, asked: Call): boolean =>
    ENGINE_ACTS.has(name) && asked.inputs.for !== 'all';

// value: the acts the window draws that no contract of the engine carries in any form the window gives them:
// value: each is drawn closed on the engine.
const CLOSED: readonly string[] = [];

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');

// value: the acts the process of the desktop lets through, as next.rs lists them; a generated act leaves only where
// value: `WINDOW_ACTS` names it.
function letThrough(): string[] {
    const native = read('../../../../native/src/next.rs');
    return Array.from(
        native.matchAll(
            /pub const (?:LIFE|OWN|OPERATIONS|FLEET_ACTS|WINDOW_ACTS)[^=]*=\s*\[(?<names>[^\]]*)\]/gu,
        ),
        (found) =>
            Array.from(
                (found.groups?.names ?? '').matchAll(/"(?<name>[^"]+)"/gu),
                (name) => name.groups?.name ?? '',
            ),
    ).flat();
}

// value: every file of code under a folder, tests left out.
function sources(folder: URL): URL[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        if (entry.isDirectory()) {
            return entry.name === '__tests__' ? [] : sources(new URL(`${entry.name}/`, folder));
        }
        return /\.tsx?$/u.test(entry.name) ? [new URL(entry.name, folder)] : [];
    });
}

// value: every act a page, a tab or an overlay of the window forms, by the name its call is written with.
function formed(): string[] {
    const tree = new URL('../../../infrastructure/inbound/window/', import.meta.url);
    const names = sources(tree).flatMap((file) =>
        Array.from(
            readFileSync(file, 'utf8').matchAll(/name: '(?<name>[a-z]+\.[a-z-]+)'/gu),
            (found) => found.groups?.name ?? '',
        ),
    );
    return [...new Set(names)].toSorted();
}

function call(name: string, inputs: Call['inputs']): Call {
    return { inputs, name };
}

describe('commands', () => {
    test.each([
        [call('devices.link', { name: 'mini' }), 'spwn-next devices link mini'],
        [call('checks.run', { machine: 'dev' }), 'spwn-next checks run --on dev'],
        [
            call('settings.refresh', { machine: 'dev', name: 'timezone' }),
            'spwn-next settings refresh timezone --on dev',
        ],
        [
            call('settings.unset', { for: 'all', name: 'timezone', seen: 'abcd' }),
            'spwn-next settings unset timezone --all --seen abcd --yes',
        ],
        [
            call('awake.keep', { device: 'This Mac', for: '4h' }),
            'spwn-next awake keep 4h --on "This Mac"',
        ],
        [
            call('awake.keep', { device: 'mini', for: 'until 0:00' }),
            'spwn-next awake keep until 0:00 --on mini',
        ],
        [call('awake.off', { device: 'mini' }), 'spwn-next awake off --on mini'],
        [
            call('servers.enable', { machine: 'This Mac' }),
            'spwn-next servers enable --on "This Mac" --confirm "This Mac"',
        ],
        [call('upkeep.set', { at: '03:00' }), 'spwn-next upkeep set --at 03:00'],
        [call('rules.disable', { rule: 'disk' }), 'spwn-next rules disable disk --yes'],
        [
            call('machinefile.apply', { machines: ['dev'], only: ['a', 'b'], seen: ['x'] }),
            'spwn-next machinefile apply --on dev --only a,b --seen x --yes',
        ],
        [call('machines.start', { name: 'dev' }), 'spwn-next machines start dev'],
        [
            call('machines.stop', { names: ['dev', 'web'] }),
            'spwn-next machines stop dev && spwn-next machines stop web',
        ],
        [call('machines.restart', { name: 'dev' }), 'spwn-next machines restart dev'],
        [call('machines.delete', { name: 'dev' }), 'spwn-next machines delete dev'],
        [call('machines.edit', { machine: 'a', name: 'B' }), 'spwn-next machines edit a --name B'],
        [call('machines.keep', { machine: 'tmp-bench9' }), 'spwn-next machines keep tmp-bench9'],
        [
            call('machines.create', { machinefile: 'webdev', name: 'dev-2', on: 'mac-mini' }),
            'spwn-next machines create dev-2 --from webdev --on mac-mini',
        ],
        [call('machinefile.apply', { machines: ['dev'] }), 'spwn-next machinefile apply --on dev'],
        [
            call('machinefile.apply', { machines: ['dev', 'web'] }),
            'spwn-next machinefile apply --on dev && spwn-next machinefile apply --on web',
        ],
        [
            call('machinefile.apply', { machines: ['dev'], only: ['node', 'xcodes'] }),
            'spwn-next machinefile apply --on dev --only node,xcodes',
        ],
        [
            call('machinefile.apply', { keep: 'ripgrep', machines: ['dev'] }),
            'spwn-next machinefile apply --on dev --keep ripgrep',
        ],
        [
            call('machinefile.apply', { machines: ['dev'], remove: 'ripgrep' }),
            'spwn-next machinefile apply --on dev --remove ripgrep',
        ],
        [
            call('machinefile.apply', { machinefile: 'bench.yaml', machines: ['b1', 'b2'] }),
            'spwn-next machinefile apply bench.yaml --on b1 && spwn-next machinefile apply bench.yaml --on b2',
        ],
        [
            call('machinefile.follow', { machine: 'dev', machinefile: 'webdev' }),
            'spwn-next machinefile follow webdev --on dev',
        ],
        [call('checks.run', { machine: 'dev' }), 'spwn-next checks run --on dev'],
        [
            call('checks.run', { machine: 'dev', only: 'firewall' }),
            'spwn-next checks run --on dev --only firewall',
        ],
        [
            call('accounts.sign-in', { account: 'gh', on: 'This Mac' }),
            'spwn-next accounts sign-in gh --on "This Mac"',
        ],
        [
            call('storage.free', {
                device: 'mac-mini',
                image: 'macos-sequoia-base',
                leftovers: 'yes',
            }),
            'spwn-next storage free --on mac-mini',
        ],
        [
            call('images.update', { image: 'macos-tahoe-base' }),
            'spwn-next images update macos-tahoe-base',
        ],
        [
            call('settings.set', { for: 'all', name: 'network', value: 'Tailnet only' }),
            'spwn-next settings set network "Tailnet only" --all',
        ],
        [
            call('settings.set', {
                for: 'mac-mini',
                name: 'network',
                value: 'x',
                with: 'machines',
            }),
            'spwn-next settings set network "x" --on mac-mini --with-machines',
        ],
        [
            call('settings.set', { for: 'mac-mini', name: 'awake', value: 'off' }),
            'spwn-next settings set awake "off" --on mac-mini',
        ],
        [
            call('settings.set', { bare: 'yes', for: 'mac-mini', name: 'awake', value: 'off' }),
            'spwn-next settings set awake off --on mac-mini',
        ],
        [
            call('machines.create', {
                count: '2',
                machinefile: 'webdev',
                name: 'dev-1',
                names: ['dev-1', 'dev-2'],
                on: 'mac-mini',
            }),
            'spwn-next machines create dev-1 --from webdev --on mac-mini && spwn-next machines create dev-2 --from webdev --on mac-mini',
        ],
        [
            call('machines.create', { count: '1', machinefile: 'webdev', on: 'mac-mini' }),
            'spwn-next machines create --from webdev --on mac-mini',
        ],
        [
            call('settings.unset', { for: 'web', name: 'network' }),
            'spwn-next settings unset network --on web --yes',
        ],
        [
            call('settings.unset', { for: 'all', name: 'network' }),
            'spwn-next settings unset network --all --yes',
        ],
        [call('operations.cancel', { id: '0f3a' }), 'spwn-next operations cancel 0f3a'],
        [
            call('machinefile.apply', { machines: ['dev'], need: '3f2a9c1e' }),
            'spwn-next needs fix 3f2a9c1e',
        ],
        [call('rules.enable', { rule: '6' }), 'spwn-next rules enable 6'],
        [call('rules.disable', { rule: '1' }), 'spwn-next rules disable 1 --yes'],
        [call('upkeep.set', { at: '03:00' }), 'spwn-next upkeep set --at 03:00'],
        [call('images.delete', { image: 'macos' }), 'spwn-next images delete macos'],
        [call('devices.reach', { device: 'old' }), 'spwn-next devices reach old'],
        [call('devices.forget', { device: 'old' }), 'spwn-next devices forget old --confirm old'],
    ] as const)('%o prints the line its confirmation ends with', (asked, line) => {
        // Given - the call of this row
        // Then - the exact line, on a source that carries every call
        expect(commandOf(asked, every)).toStrictEqual({ line });
    });

    test('a call no engine has is drawn closed on the engine, never with a line', () => {
        // Given - the calls this proof names
        // Then - rebuild, rules and check wait; stop has its line
        expect(commandOf(call('machines.rebuild', { machine: 'dev' }), engine)).toStrictEqual({
            waits: 'Not available yet.',
        });
        expect(commandOf(call('storage.free', { device: 'dev' }), engine)).toStrictEqual({
            line: 'spwn-next storage free --on dev --yes',
        });
        expect(commandOf(call('rules.enable', { rule: '1' }), engine)).toStrictEqual({
            line: 'spwn-next rules enable 1',
        });
        expect(commandOf(call('checks.run', { machine: 'dev' }), engine)).toStrictEqual({
            line: 'spwn-next checks run --on dev',
        });
        expect(commandOf(call('machines.stop', { names: ['dev'] }), engine)).toStrictEqual({
            line: 'spwn-next machines stop dev',
        });
    });

    test('a call the engine named that no table knows is printed noun, verb, then its inputs by name', () => {
        // Given - the calls this proof names
        // Then - the grammar of the command line, inputs sorted
        expect(commandOf(call('ports.share', { port: '8080', on: 'web' }), every)).toStrictEqual({
            line: 'spwn-next ports share --on web --port 8080',
        });
    });

    test('only program positions change channel, even in a line with shell syntax as data', () => {
        // Given - the value of a setting contains command text
        const asked = call('settings.set', {
            for: 'all',
            name: 'n',
            value: 'spwn one && spwn two',
        });

        // When - the window forms the line
        const printed = commandOf(asked, every);

        // Then - it leaves the value intact
        expect(printed).toStrictEqual({
            line: 'spwn-next settings set n "spwn one && spwn two" --all',
        });
    });

    test('a value that looks like a secret keeps its exact line, and a veiled one to draw', () => {
        // Given - a set of a token
        const asked = call('settings.set', {
            for: 'all',
            name: 'n',
            value: `ghp_${'a1b2'.repeat(9)}`,
        });

        // When - the window forms the line
        const printed = commandOf(asked, every);

        // Then - the line to copy is exact, the one to draw says no part of the value
        expect(printed).toStrictEqual({
            line: `spwn-next settings set n "ghp_${'a1b2'.repeat(9)}" --all`,
            veiled: 'spwn-next settings set n "••••••" --all',
        });
    });

    test('a value with a space or a quote is quoted, so the line pastes into a shell as it is', () => {
        // Given - the calls this proof names
        // Then - the value quoted, its quote escaped
        expect(
            commandOf(call('settings.set', { for: 'all', name: 'n', value: 'say "hi"' }), every),
        ).toStrictEqual({
            line: String.raw`spwn-next settings set n "say \"hi\"" --all`,
        });
    });

    test('inside double quotes a dollar, a backtick and a backslash are escaped too', () => {
        // Given - a value the shell would expand
        // Then - none of it reaches the shell unescaped
        expect(
            commandOf(
                call('settings.set', { for: 'all', name: 'n', value: '$(x) `y` a\\b' }),
                every,
            ),
        ).toStrictEqual({
            line: String.raw`spwn-next settings set n "\$(x) \`y\` a\\b" --all`,
        });
    });

    test.each([
        ['storage', 'spwn-next storage show --on domekitchen-linux'],
        ['network', 'spwn-next ports list --on domekitchen-linux'],
        ['accounts', 'spwn-next accounts list --on domekitchen-linux'],
        ['servers', 'spwn-next servers list --on domekitchen-linux'],
        ['awake', 'spwn-next awake show'],
        ['passwords', 'spwn-next vault list'],
        ['timezone', 'spwn-next settings show timezone --on domekitchen-linux'],
        ['usage', undefined],
        ['virtualization', undefined],
    ] as const)(
        'the read line of %s on a place is the one the command line names, or none',
        (extension, printed) => {
            // Given - an extension and a place
            // When - its read line is formed
            const got = readOf(extension, 'domekitchen-linux');

            // Then - the line of the command, and none for an extension it gives no noun
            expect(got).toBe(printed);
        },
    );

    test('a read line quotes a place the shell would split', () => {
        // Given - a place whose name holds a space
        // When - the read line of its storage is formed
        const got = readOf('storage', 'my machine');

        // Then - the place is quoted
        expect(got).toBe('spwn-next storage show --on "my machine"');
    });

    test("a need's verb is named from its call, and a call no table names has none", () => {
        // Given - the calls this proof names
        // Then - the verbs of the demo's needs
        expect(
            [
                call('machines.restart', { name: 'x' }),
                call('accounts.sign-in', { account: 'github', on: 'x' }),
                call('storage.free', { device: 'x' }),
                call('images.update', { image: 'x' }),
                call('machines.keep', { machine: 'x' }),
                call('ports.share', {}),
            ].map((one) => verbOf(one)),
        ).toStrictEqual(['Restart…', 'Sign in…', 'Free space…', 'Update…', 'Keep it…', undefined]);
    });

    test('every act the engine source carries is one the process of the desktop lets through, and no other', () => {
        // Given - the lists of next.rs
        const through = letThrough();
        expect(
            [
                'machines.keep',
                'checks.run',
                'devices.link',
                'devices.reach',
                'rules.enable',
                'rules.disable',
                'settings.refresh',
                'upkeep.set',
            ].filter((name) => !ENGINE_ACTS.has(name)),
        ).toStrictEqual([]);
        expect(
            read('../../../../native/src/next.rs')
                .split('pub const LIFE')[0]
                ?.match(/"(?:checks.run|devices.reach)"/gu),
        ).toStrictEqual(['"checks.run"', '"devices.reach"']);

        // Then - the process refuses no act of ENGINE_ACTS, and lets through beside them the Guide's and the operations'
        expect(
            [...ENGINE_ACTS].filter(
                (name) =>
                    !through.includes(name) && !['devices.reach', 'checks.run'].includes(name),
            ),
        ).toStrictEqual([]);
        expect(through.filter((name) => !ENGINE_ACTS.has(name)).toSorted()).toStrictEqual([
            'operations.list',
            'operations.watch',
            'setup.init',
        ]);
    });

    test('every act the window forms is carried by the engine or named as drawn closed', () => {
        // Given - every call name written under the window tree
        const names = formed();

        // Then - each is in ENGINE_ACTS or in the closed list, none in both, and the list is not empty
        expect(
            names.filter((name) => !ENGINE_ACTS.has(name) && !CLOSED.includes(name)),
        ).toStrictEqual([]);
        expect(CLOSED.filter((name) => ENGINE_ACTS.has(name))).toStrictEqual([]);
        expect(names).toContain('machines.restart');
        expect(names).not.toContain('devices.pair');
    });

    test('a form the source does not carry is drawn closed, though its name is carried', () => {
        // Given - a source that carries a setting on one machine only
        // Then - the level above waits, the machine has its line
        expect(
            commandOf(call('settings.set', { for: 'all', name: 'n', value: 'v' }), oneMachine),
        ).toStrictEqual({ waits: 'Not available yet.' });
        expect(
            commandOf(call('settings.set', { for: 'dev', name: 'n', value: 'v' }), oneMachine),
        ).toStrictEqual({ line: 'spwn-next settings set n "v" --on dev' });
    });
});
