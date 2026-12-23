import { deepStrictEqual, equal, ok, rejects } from 'node:assert/strict';

import type { Input } from './install.ts';
import { installer } from './machine.ts';

// invariant: the Library reads the script beside the plugin, the step runs its bytes and the record's sum covers them.
async function shipped({ machine, text }: Input): Promise<void> {
    const { install, origin } = machine(text);
    const { admin, record, steps } = await install();
    deepStrictEqual(steps, [['/bin/sh', '-c', installer]]);
    deepStrictEqual(admin, []);
    equal(record?.source, origin(text, installer));
}

async function runtime({ machine, text }: Input): Promise<void> {
    const { dev, install } = machine(text, { held: ['mise'] });
    const { admin, steps } = await install();
    deepStrictEqual(
        steps.map((step) => step.slice(3)),
        [['sh', 'node@24.1.0']],
    );
    deepStrictEqual(admin, []);
    ok(dev.held.has('mise:node@24.1.0'));
}

async function preferences({ machine, text }: Input): Promise<void> {
    const { held, install } = machine(text, { mac: true, system: 'macos' });
    const { steps } = await install();
    equal(steps.length, 2);
    equal(held('com.apple.dock', 'autohide'), 'bool 1');
    deepStrictEqual(steps[1]?.slice(3), ['sh', 'Dock']);
}

async function judged({ machine, text }: Input): Promise<void> {
    const disk = machine(text);
    deepStrictEqual(await disk.judged(['filevault', ['fdesetup', 'status']], 'on'), [
        ['on', 'as expected'],
        ['off', 'needs a look'],
    ]);
}

const kept = (value: string): string => `{"machine":"dev","name":"zone","value":"${value}"}\n`;

// invariant: each listed value is kept and read back, by the command and by a file, and any other is refused by both
// with the last value left as it was.
async function chosen({ machine, text }: Input): Promise<void> {
    const { command, file } = await machine(text).setting();
    for (const value of ['local', 'utc']) {
        deepStrictEqual(await command('set', '--on', 'dev', 'zone', value), [
            0,
            `{"machine":"dev","name":"zone","value":"${value}","effect":"kept"}\n`,
            '',
        ]);
        deepStrictEqual(await command('show', '--on', 'dev', 'zone'), [0, kept(value), '']);
    }
    deepStrictEqual(await command('set', '--on', 'dev', 'zone', 'mars'), [
        2,
        '',
        'settings.bad-value: zone=mars',
    ]);
    deepStrictEqual(await file({ zone: 'local' }), ['set zone to local']);
    await rejects(file({ zone: 'mars' }), /settings\.bad-value: zone=mars/u);
    deepStrictEqual(await command('show', '--on', 'dev', 'zone'), [0, kept('local'), '']);
}

// invariant: the plan names the app a person turns on and what it is allowed to do, by the two fields alone.
async function allowed({ machine, text }: Input): Promise<void> {
    const plan = await machine(text, { system: 'macos' }).prepare();
    const said: unknown = typeof plan === 'object' && plan ? Reflect.get(plan, 'notices') : [];
    deepStrictEqual(said, [
        '@case/clock: it works only once you allow Clock to control the other apps. macOS lets no program do that for you: after the install, `spwn plugins allow @case/clock` opens the place in System Settings',
    ]);
}

export const bricks = new Map<string, (input: Input) => Promise<void>>([
    ['Run the script the plugin keeps beside its file', shipped],
    ['Install a runtime at the version its manager names', runtime],
    ['Write a default of the Dock and restart it', preferences],
    ['Read each state of the disk as the value whose text it prints', judged],
    ['Keep a listed value and refuse any other', chosen],
    ['Say what a person allows the app on a Mac', allowed],
]);
