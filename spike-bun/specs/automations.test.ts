import { expect, test } from 'bun:test';
import { expect, test } from 'vitest';

import { calls } from '../core/engine/host/host.js';
import { given, named, plain } from '../core/kernel/confirmation.js';
import { Failure } from '../core/kernel/failure.js';
import { automations } from '../extensions/automations/extension.js';
import { machine } from './world.js';
import type { Fake } from './world.js';

const listed = [
    'PID\tStatus\tLabel',
    '-\t78\tcom.example.broken',
    '412\t0\tcom.docker.helper',
    '-\t0\tcom.example.sync',
    '-\t0\tcom.example.orphan',
    '77\t0\tsh.spwn.engine',
    '-\t1\tcom.jterrazz.spwn.helper',
    '',
].join('\n');

function hosted(on: Fake): {
    list: (raw: string) => Promise<unknown>;
    remove: (raw: string, typed?: string) => Promise<unknown>;
} {
    const [list, remove] = calls(automations, async () => await Promise.resolve(on));
    if (list === undefined || remove === undefined) {
        throw new Error('the extension lists two calls');
    }
    return {
        list: async (raw) => await list.invoke(plain, raw),
        remove: async (raw, typed) =>
            await remove.invoke(typed === undefined ? given(plain) : named(plain, typed), raw),
    };
}

async function code(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return '';
    } catch (error) {
        return error instanceof Failure ? `${error.mode.code}: ${error.subject}` : String(error);
    }
}

// invariant: every job is judged, the failing and the orphans said whole and every other group folded to its count,
// and a job of the released Spwn is Spwn's, failing or not.
test('the list says whole what needs the owner, and folds the rest', async () => {
    const dev = machine(listed, ['com.jterrazz.spwn']);
    dev.files.set(
        'com.example.orphan.plist',
        '<plist><dict><key>Program</key><string>/opt/gone/bin</string></dict></plist>',
    );
    expect(await hosted(dev).list('{"machine":"dev"}')).toEqual({
        machine: 'dev',
        automations: [
            {
                label: 'com.example.broken',
                group: 'failing',
                app: '',
                run: 'waiting',
                pid: 0,
                exit: 78,
            },
            {
                label: 'com.example.orphan',
                group: 'orphan',
                app: '',
                run: 'waiting',
                pid: 0,
                exit: 0,
            },
        ],
        folded: [
            { group: 'spwn', jobs: 2 },
            { group: 'known', jobs: 1 },
            { group: 'unknown', jobs: 1 },
        ],
    });
});

// invariant: on a machine the released Spwn holds, the removal is refused before the extension hears of it, and
// nothing is asked of the machine, whatever word is given.
test('a removal on a machine the released Spwn holds asks nothing of it', async () => {
    const dev = machine(listed, ['com.jterrazz.spwn']);
    expect(
        await code(
            hosted(dev).remove('{"machine":"dev","label":"com.example.sync"}', 'com.example.sync'),
        ),
    ).toBe('extension.released: automations.remove');
    expect(dev.ran).toEqual([]);
});

// invariant: a job is removed only with its label typed again, when the job manager lists it for the user and it is
// not Spwn's own: then it is taken out of the user's domain, and its file removed, in that order.
test('a removal asks the label typed again, then stops the job and deletes its file', async () => {
    const dev = machine(listed);
    dev.files.set('com.example.sync.plist', '<plist/>');
    const on = hosted(dev);
    expect(await code(on.remove('{"machine":"dev","label":"com.example.sync"}'))).toBe(
        'confirmation.name-needed: the job com.example.sync, which stops and no longer starts by itself',
    );
    expect(
        await code(on.remove('{"machine":"dev","label":"sh.spwn.engine"}', 'sh.spwn.engine')),
    ).toBe('automations.spwns-own: sh.spwn.engine');
    expect(
        await code(on.remove('{"machine":"dev","label":"com.apple.system"}', 'com.apple.system')),
    ).toBe('automations.not-yours: dev: com.apple.system');
    expect(dev.files.has('com.example.sync.plist')).toBe(true);
    expect(
        await on.remove('{"machine":"dev","label":"com.example.sync"}', 'com.example.sync'),
    ).toEqual({ machine: 'dev', label: 'com.example.sync' });
    expect(dev.ran.at(-1)).toEqual(['launchctl', 'bootout', 'gui/501/com.example.sync']);
    expect(dev.files.has('com.example.sync.plist')).toBe(false);
});

// invariant: the machine a call acts on is named once: a line that names it twice, in any case, is refused.
test('a machine named twice is refused', async () => {
    const dev = machine(listed);
    expect(await code(hosted(dev).list('{"machine":"dev","Machine":"lab"}'))).toBe(
        'call.bad-input: automations.list: the machine is named twice',
    );
});
