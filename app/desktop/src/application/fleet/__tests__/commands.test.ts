import { describe, expect, test } from 'vitest';

import { commandOf, ENGINE_ACTS, verbOf } from '../commands.ts';
import type { Call } from '../model.ts';

const every = (): boolean => true;
const engine = (name: string): boolean => ENGINE_ACTS.has(name);

function call(name: string, inputs: Call['inputs']): Call {
    return { inputs, name };
}

describe('commands', () => {
    test.each([
        [call('machines.start', { name: 'dev' }), 'spwn start dev'],
        [call('machines.stop', { names: ['dev', 'web'] }), 'spwn stop dev web'],
        [call('machines.restart', { name: 'dev' }), 'spwn restart dev'],
        [call('machines.rebuild', { name: 'dev' }), 'spwn rebuild dev'],
        [call('machines.delete', { name: 'dev' }), 'spwn delete dev'],
        [call('machines.backup', { name: 'dev' }), 'spwn backup dev'],
        [call('machines.keep', { name: 'tmp-bench4' }), 'spwn keep tmp-bench4'],
        [
            call('machines.create', { machinefile: 'webdev', name: 'dev-2', on: 'mac-mini' }),
            'spwn spawn webdev --name dev-2 --on mac-mini',
        ],
        [call('machinefile.apply', { machines: ['dev'] }), 'spwn apply dev'],
        [
            call('machinefile.apply', { machines: ['dev'], only: ['node', 'xcodes'] }),
            'spwn apply dev --only node,xcodes',
        ],
        [
            call('machinefile.apply', { keep: 'ripgrep', machines: ['dev'] }),
            'spwn apply dev --keep ripgrep',
        ],
        [
            call('machinefile.apply', { machines: ['dev'], remove: 'ripgrep' }),
            'spwn apply dev --remove ripgrep',
        ],
        [
            call('machinefile.apply', { machinefile: 'bench.yaml' }),
            'spwn apply --machinefile bench.yaml',
        ],
        [
            call('machinefile.follow', { machine: 'dev', machinefile: 'webdev' }),
            'spwn machinefile set dev webdev',
        ],
        [call('checks.run', { machine: 'dev' }), 'spwn check dev'],
        [
            call('checks.run', { machine: 'dev', only: 'firewall' }),
            'spwn check dev --only firewall',
        ],
        [
            call('accounts.sign-in', { account: 'github', on: 'dev' }),
            'spwn accounts sign-in github --on dev',
        ],
        [
            call('storage.free', {
                device: 'mac-mini',
                image: 'macos-sequoia-base',
                leftovers: 'yes',
            }),
            'spwn storage free mac-mini --image macos-sequoia-base --leftovers',
        ],
        [
            call('images.update', { image: 'macos-tahoe-base' }),
            'spwn images update macos-tahoe-base',
        ],
        [
            call('settings.set', { for: 'all', name: 'network', value: 'Tailnet only' }),
            'spwn set network "Tailnet only" --for all',
        ],
        [
            call('settings.set', {
                for: 'mac-mini',
                name: 'network',
                value: 'x',
                with: 'machines',
            }),
            'spwn set network "x" --for mac-mini --with-machines',
        ],
        [
            call('settings.set', { for: 'mac-mini', name: 'awake', value: 'off' }),
            'spwn set awake "off" --for mac-mini',
        ],
        [
            call('settings.set', { bare: 'yes', for: 'mac-mini', name: 'awake', value: 'off' }),
            'spwn set awake off --for mac-mini',
        ],
        [
            call('machines.create', {
                count: '3',
                machinefile: 'webdev',
                name: 'dev-1',
                on: 'mac-mini',
            }),
            'spwn spawn webdev --name dev-1 --on mac-mini --count 3',
        ],
        [
            call('machines.create', { count: '1', machinefile: 'webdev', on: 'mac-mini' }),
            'spwn spawn webdev --on mac-mini',
        ],
        [call('settings.unset', { for: 'web', name: 'network' }), 'spwn unset network --for web'],
        [call('rules.enable', { rule: '6' }), 'spwn rules enable 6'],
        [call('rules.disable', { rule: '1' }), 'spwn rules disable 1'],
        [call('upkeep.set', { at: '03:00' }), 'spwn upkeep --at 03:00'],
        [call('devices.link', { code: 'K7P2QX' }), 'spwn devices link K7P2QX'],
        [call('devices.reach', { device: 'old' }), 'spwn devices reach old'],
        [call('devices.forget', { device: 'old' }), 'spwn devices unlink old'],
    ] as const)('%o prints the line its confirmation ends with', (asked, line) => {
        // Given - the call of this row
        // Then - the exact line, on a source that carries every call
        expect(commandOf(asked, every)).toStrictEqual({ line });
    });

    test('a call no engine has is drawn closed on the engine, never with a line', () => {
        // Given - the calls this proof names
        // Then - rebuild, rules and check wait; stop has its line
        expect(commandOf(call('machines.rebuild', { name: 'dev' }), engine)).toStrictEqual({
            waits: 'not built yet',
        });
        expect(commandOf(call('rules.enable', { rule: '1' }), engine)).toStrictEqual({
            waits: 'not built yet',
        });
        expect(commandOf(call('checks.run', { machine: 'dev' }), engine)).toStrictEqual({
            waits: 'not built yet',
        });
        expect(commandOf(call('machines.stop', { names: ['dev'] }), engine)).toStrictEqual({
            line: 'spwn stop dev',
        });
    });

    test('a call the engine named that no table knows is printed noun, verb, then its inputs by name', () => {
        // Given - the calls this proof names
        // Then - the grammar of the command line (cli-target G2), inputs sorted
        expect(commandOf(call('ports.share', { port: '8080', on: 'web' }), every)).toStrictEqual({
            line: 'spwn ports share --on web --port 8080',
        });
    });

    test('a value with a space or a quote is quoted, so the line pastes into a shell as it is', () => {
        // Given - the calls this proof names
        // Then - the value quoted, its quote escaped
        expect(
            commandOf(call('settings.set', { for: 'all', name: 'n', value: 'say "hi"' }), every),
        ).toStrictEqual({
            line: String.raw`spwn set n "say \"hi\"" --for all`,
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
            line: String.raw`spwn set n "\$(x) \`y\` a\\b" --for all`,
        });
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
                call('machines.keep', { name: 'x' }),
                call('ports.share', {}),
            ].map((one) => verbOf(one)),
        ).toStrictEqual(['Restart…', 'Sign in…', 'Free space…', 'Update…', 'Keep it…', undefined]);
    });
});
