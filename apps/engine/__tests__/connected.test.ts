import { realKernel } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import { mark } from '@spwn/core/extension/display';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { heldFolder } from '@spwn/test/run';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { connected } from '../connected.ts';
import { anew, composing } from '../shipped.ts';
import { endedWithin, entry, startedIn, stateOf } from './support/entry.ts';

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// invariant: a home of the proof's own under the short folder of the run, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = heldFolder('c');
    homes.push(home);
    return home;
}

async function answering(path: string) {
    for (let tries = 0; tries < 100 && !existsSync(path); tries += 1) {
        await Bun.sleep(50);
    }
    return existsSync(path);
}
async function* bytes(line: string) {
    yield await Promise.resolve(new TextEncoder().encode(line));
}

async function compatibleAnswer(): Promise<void> {
    // Given - a peer that returns an incompatible build
    const asked: string[] = [];
    let closes = 0;
    const dial = async () =>
        await Promise.resolve({
            write: (chunk: Uint8Array) => {
                asked.push(new TextDecoder().decode(chunk));
            },
            close: () => {
                closes += 1;
            },
            read: async () =>
                await Promise.resolve(
                    new TextEncoder().encode('{"answer":{"compatible":false}}\n'),
                ),
        });

    // When - send three malformed requests and one complete build question
    const wrong = await connected(bytes('other\n'), dial);
    const short = await connected(bytes('build'), dial);
    const extra = await connected(bytes('build\n{}'), dial);
    const mismatch = await connected(bytes('build\n'), dial);

    // Then - only the complete question reaches the peer and no incompatible answer escapes
    expect([short, extra, wrong, mismatch, closes]).toStrictEqual(['', '', '', '', 1]);
    expect(asked).toStrictEqual([`${JSON.stringify({ call: 'engine.judge', input: { mark } })}\n`]);
}

async function twoEngines(): Promise<void> {
    // Given - two engines in independent homes and a recorder in place of SSH
    const home = homed();
    const away = homed();
    const remote = startedIn(away, away);
    const shipping = { cwd: home, home, executable: entry, kernel, mac: false };
    const made = anew(shipping);
    const commands: string[][] = [];
    const programs: Runner = {
        run: async (_context, command) => {
            commands.push([command.program, ...(command.args ?? [])]);
            const child = Bun.spawnSync([process.execPath, entry, 'connect'], {
                cwd: away,
                env: { HOME: away },
                stdin: command.input?.reveal() ?? new Uint8Array(),
                timeout: 5000,
            });
            return await Promise.resolve({
                output: child.stdout.toString(),
                errors: '',
                exit: child.exitCode ?? -1,
            });
        },
    };
    try {
        const ready = await answering(join(stateOf(away), 'engine.sock'));
        const core = await composing(
            shipping,
            made,
            { ...made.world, programs },
            Promise.resolve([]),
        );
        if (core instanceof FailureError) {
            throw core;
        }
        const opened = await made.system.opened(stateOf(home), home);
        if ('refused' in opened) {
            throw new Error(opened.refused);
        }
        const folder = await opened.local.held(stateOf(home));
        if (typeof folder === 'string') {
            throw new TypeError(folder);
        }
        const close = await core.remember(folder, opened.local.uid);
        try {
            const program = new Program({ calls: core.calls, name: 'spwn' });
            const run = async (verb: string, ...word: readonly string[]) =>
                await program.told(background(), ['devices', verb, 'mini', ...word]);

            // When - try the closed link, configure it and ask the remote engine to identify its build
            const closed = await run('link');
            const config = join(home, '.config', 'spwn-next');
            mkdirSync(config, { recursive: true });
            writeFileSync(join(config, 'preferences.yaml'), 'device-target: mini.local\n');
            const linked = await run('link', '--yes');
            const [exit, answer] = await run('reach');

            // Then - only the configured link and reach use SSH and the reply carries the build mark
            expect([ready, linked[0], linked[2], exit]).toStrictEqual([true, 0, '', 0]);
            expect(closed[2]).toContain('device.door-closed');
            expect(answer).toContain(mark);
            const expected = [
                '/usr/bin/ssh',
                '-T',
                '-a',
                '-oBatchMode=yes',
                '-oStrictHostKeyChecking=yes',
                '-oUpdateHostKeys=no',
                '-oClearAllForwardings=yes',
                '-oControlPath=none',
                '-oConnectTimeout=5',
                '--',
                'mini.local',
                'if test -x "$HOME/Applications/Spwn Next.app/Contents/Resources/bin/spwn-engine"; then exec "$HOME/Applications/Spwn Next.app/Contents/Resources/bin/spwn-engine" connect; else exec "/Applications/Spwn Next.app/Contents/Resources/bin/spwn-engine" connect; fi',
            ];
            expect(commands).toStrictEqual([expected, expected]);
        } finally {
            await close();
            await folder.close();
        }
    } finally {
        await remote.stdin.end();
        await endedWithin(remote);
    }
}

describe('connected', () => {
    test(
        'the helper accepts only the build question and a compatible engine answer',
        compatibleAnswer,
    );

    test('two engines exchange the build mark over a fake SSH process', twoEngines, 20_000);
});
