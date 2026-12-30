import { over } from '@spwn/core/engine/engine';
import type { Machinery } from '@spwn/core/engine/engine';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import { thisMac } from '@spwn/core/extension';
import type { Extension } from '@spwn/core/extension';
import { brick } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { describe as shapeOf } from '@spwn/core/kernel/schema/described';
import { awake } from '@spwn/extensions/awake';
import { example } from '@spwn/extensions/example';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { declared, refused } from '../declared.ts';
import { extensions, releasing } from '../extensions.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: what the core puts on the wire with a given list of extensions: the declaration of every call that is not
// an extension's, and the documents each reads and answers as a host reads them.
function wire(given: readonly Extension[]): { readonly declared: string; readonly types: string } {
    const names = new Set(given.map((one) => one.name));
    const core = declared(kernel, refused, given)
        .map((handler) => handler.meta())
        .filter((meta) => !names.has(brick(meta)));
    return {
        declared: JSON.stringify(core),
        types: JSON.stringify(core.map((meta) => [shapeOf(meta.reads), shapeOf(meta.answers)])),
    };
}

// value: This Mac as the proof moves it: the charge of its battery, whether it draws from it, the switch its file
// gives Keep Awake, and how many keep-awakes hold it.
type Mac = { file: string; holding: number; percent: number; unplugged: boolean };

const start = Date.parse('2026-12-07T09:00:00Z');

// value: what that Mac answers each command Keep Awake and the engine ask; none for any other.
function answered(mac: Mac, command: string): string | undefined {
    const source = mac.unplugged ? 'Battery Power' : 'AC Power';
    const answers: Readonly<Record<string, string>> = {
        'date -u +%Y-%m-%dT%H:%M:%SZ': '2026-12-07T09:00:00Z\n',
        'pmset -g batt': `Now drawing from '${source}'\n -InternalBattery-0 (id=4653155)\t${String(mac.percent)}%; discharging; (no estimate) present: true\n`,
        'sw_vers -productVersion': '27.0\n',
        'uname -m': 'arm64\n',
        'uname -s': 'Darwin\n',
    };
    return answers[command];
}

function machineryOf(mac: Mac): Machinery {
    return {
        declared: () => async (_context, _machine, key) =>
            await Promise.resolve(
                mac.file === '' || key !== 'extensions'
                    ? (['', '', false] as const)
                    : (['Machinefile', mac.file, true] as const),
            ),
        fleet: () => ({
            locate: async (_context, name) => await Promise.resolve(name),
            names: async () => await Promise.resolve([thisMac]),
            run: async (context, _machine, command) => {
                if (command[0] === 'caffeinate') {
                    mac.holding += 1;
                    await new Promise<void>((resolve) => {
                        context.signal.addEventListener('abort', () => {
                            resolve();
                        });
                    });
                    mac.holding -= 1;
                    return { exit: 0, output: '' };
                }
                const output = answered(mac, command.join(' '));
                return await Promise.resolve(
                    output === undefined ? { exit: 127, output: '' } : { exit: 0, output },
                );
            },
        }),
    };
}

const made: string[] = [];
const closing: (() => Promise<void>)[] = [];

afterEach(async () => {
    for (const close of closing.splice(0)) {
        await close();
    }
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: the engine over Keep Awake alone, This Mac kept for four hours even on battery, with the jobs the program
// lists as releasing or with none.
async function keeping(mac: Mac, granted: readonly string[]) {
    const core = over(
        {
            clock: { now: () => new Date(start) },
            releasing: granted,
            started: { pid: 0, since: '', socket: '' },
        },
        machineryOf(mac),
        awake(),
    );
    const temporary = realpathSync(tmpdir());
    const scratch = mkdtempSync(join(temporary, 'releasing-'));
    made.push(scratch);
    const state = join(scratch, 'state');
    const told = await createSystem(kernel).opened(state, scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const folder = await told.local.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    closing.push(await core.remember(folder, told.local.uid));
    closing.unshift(async () => {
        await core.end(background());
    });
    const program = new Program({ calls: core.calls, name: 'spwn' });
    const [exit, , said] = await program.told(background(), ['awake', 'keep', '4h', '--battery']);
    if (exit !== 0) {
        throw new Error(`awake keep: ${said}`);
    }
    return core.beats;
}

describe('extensions', () => {
    // invariant: the wire of the core is the same bytes with no extension and with every extension the program lists:
    // an extension adds calls of its own, and changes no document of the core.
    test('testTheWireOfTheCoreIsTheSameWithAndWithoutExtensions', () => {
        // Given - the program composed with no extension
        const bare = wire([]);

        // When - the core's part of the wire is read with every extension the program lists
        const full = wire(extensions);

        // Then - the same declarations and documents, and the core declares something
        expect(full).toStrictEqual(bare);
        expect(bare.declared.length).toBeGreaterThan(100);
    });

    // invariant: the proof above bites: a call added to the program is seen on the wire.
    test('testTheWireProofSeesACallAddedToTheCore', () => {
        // Given - the core's wire with no extension
        const bare = wire([]).declared;

        // When - the program is composed with one more extension, every call of it read
        const all = JSON.stringify(
            declared(kernel, refused, [example()]).map((handler) => handler.meta()),
        );

        // Then - the wire is not the same
        expect(all).not.toBe(bare);
    });

    test.each([
        ['off', '{"awake":"off"}'],
        ['unread', '{"awake":"maybe"}'],
    ])(
        'a Mac kept awake ends its hold on a low battery while the switch is %s, by the list of the program alone',
        async (_said, file) => {
            // Given - This Mac kept on battery, with the program's list and with none, its file then changed
            const macs = [releasing, []].map((granted) => ({
                granted,
                mac: { file: '', holding: 0, percent: 80, unplugged: true },
            }));
            const held: number[][] = [];

            // When - each beats on a good charge, then on a low one
            for (const { granted, mac } of macs) {
                const beats = await keeping(mac, granted);
                Object.assign(mac, { file });
                await beats.tick(background(), start);
                const good = mac.holding;
                Object.assign(mac, { percent: 10 });
                await beats.tick(background(), start + 60_000);
                held.push([good, mac.holding]);
            }

            // Then - the hold stands on a good charge, and only the list the program keeps ends it on a low one
            expect(held).toStrictEqual([
                [1, 0],
                [1, 1],
            ]);
        },
    );
});
