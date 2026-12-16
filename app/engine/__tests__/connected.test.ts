import { realKernel } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import { mark } from '@spwn/core/extension/display';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { connected } from '../connected.ts';
import { anew, composing } from '../shipped.ts';
import { endedWithin, entry, startedIn, stateOf } from './__setup__/entry.ts';

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// invariant: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/c'));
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
describe('connected', () => {
    test('the helper accepts only the build question and a compatible engine answer', async () => {
        // Given - a socket that refuses compatibility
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
        // When - a partial question, a second request and the exact question arrive
        const wrong = await connected(bytes('other\n'), dial);
        const short = await connected(bytes('build'), dial);
        const extra = await connected(bytes('build\n{}'), dial);
        const mismatch = await connected(bytes('build\n'), dial);
        // Then - one fixed call reached the socket, which closed without sharing the reply
        expect([short, extra, wrong, mismatch, closes]).toStrictEqual(['', '', '', '', 1]);
        expect(asked).toStrictEqual([
            `${JSON.stringify({ call: 'engine.judge', input: { mark } })}\n`,
        ]);
    });

    test('two engines exchange the build mark over a fake SSH process', async () => {
        // Given - an engine in each private home and a runner that starts only the peer helper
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
                    exit: child.exitCode,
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
                const run = async (verb: string) =>
                    await program.told(background(), ['devices', verb, 'mini']);
                // When - the owner supplies the preference, links and asks Try now
                const closed = await run('link');
                const config = join(home, '.config', 'spwn-next');
                mkdirSync(config, { recursive: true });
                writeFileSync(join(config, 'preferences.yaml'), 'device-target: mini.local\n');
                const linked = await run('link');
                const [exit, answer] = await run('reach');
                // Then - both requests use SSH and the running engine verifies the helper mark
                expect([ready, linked[0], linked[2], exit]).toStrictEqual([true, 0, '', 0]);
                expect(closed[2]).toContain('device.door-closed');
                expect(answer).toContain(mark);
                expect(commands).toHaveLength(2);
                expect(commands[0]?.slice(0, -1)).toStrictEqual([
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
                ]);
            } finally {
                await close();
                await folder.close();
            }
        } finally {
            await remote.stdin.end();
            await endedWithin(remote);
        }
    }, 20_000);
});
