import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { from } from '@spwn/core/kernel/failure/mode';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, short } from '../../../__tests__/__setup__/ground.ts';
import { found } from '../../../__tests__/__setup__/lasting.ts';
import { shipped } from '../../../__tests__/__setup__/shipped.ts';
import { guarded, One } from '../../../guarded.ts';

afterEach(cleared);

// value: the engine's own `tart` at its place, held to its sum: the first bytes of a program of this system, which the
// runner of the proof answers for. Without it a Mac places its own as the machines are listed.
function tarted(data: string): string {
    const head =
        process.platform === 'darwin' ? [0xcf, 0xfa, 0xed, 0xfe] : [0x7f, 0x45, 0x4c, 0x46];
    const at = join(data, 'tart/tart.app/Contents/MacOS/tart');
    mkdirSync(join(at, '..'), { recursive: true, mode: 0o700 });
    writeFileSync(at, Uint8Array.from(head), { mode: 0o700 });
    const sum = createHash('sha256').update(Uint8Array.from(head)).digest('hex');
    writeFileSync(join(data, 'tart/tart.sum'), sum, { mode: 0o600 });
    return at;
}

async function mac(diagnostic = '') {
    const home = short();
    const data = join(home, '.local/share/spwn-next');
    mkdirSync(join(data, 'vms'), { recursive: true, mode: 0o700 });
    const tart = tarted(data);
    return await shipped(home, {
        run: async (_context, command) => {
            if (command.program === 'npm' && command.args?.[0] === 'whoami') {
                return { exit: 1, output: '', errors: diagnostic };
            }
            if (command.program === 'gh' && command.args?.[0] === 'api') {
                return { exit: 1, output: '', errors: 'HTTP 401: private diagnostic' };
            }
            if (command.program === tart && command.args?.[0] === 'list') {
                return { exit: 0, output: '[]', errors: '' };
            }
            return { exit: 127, output: '', errors: '' };
        },
    });
}

describe('reads', () => {
    test('a Mac with no guests answers a named setting queued behind all levels', async () => {
        // Given - one engine and its embedded store
        const { core, forget } = await mac();
        try {
            const levels = found(core.calls, 'settings.levels');
            const full = levels.invoke(background(), '{}');
            const timezone = levels.invoke(background(), '{"name":"timezone"}');
            const [all, named] = await Promise.all([full, timezone]);

            // Then - only the second answer is restricted to timezone
            const row = { name: 'timezone', machines: [{ machine: 'This Mac' }] };
            expect(named).toMatchObject({ settings: [row] });
            expect(JSON.stringify(named)).not.toContain('"name":"hostname"');
            expect(JSON.stringify(all)).toContain('"name":"timezone"');
            expect(JSON.stringify(all)).toContain('"machine":"This Mac"');
            expect(JSON.stringify(all)).toContain('"name":"hostname"');
        } finally {
            await forget();
        }
    });

    test('an implicit host and a setting shared with its guests have no journal target', async () => {
        // Given - the same shipped host handles both calls and stores their refusals
        const { core, forget, keep } = await mac();
        try {
            const context = given(background());
            const calls = guarded(new One(), context, {
                calls: core.calls,
                keep,
                log: { write: () => undefined },
                now: () => 0,
            });
            const unset = found(calls, 'settings.unset');
            const refusals = [];
            for (const input of [
                { name: 'absent' },
                { name: 'absent', machine: 'This Mac', 'with-machines': 'true' },
            ]) {
                const refusal = await unset
                    .invoke(context, JSON.stringify(input))
                    .catch((error: unknown) => from(error).mode.code);
                refusals.push(refusal);
            }

            // Then - neither resolved host is the single machine named for the act
            expect(refusals).toStrictEqual([
                'settings.unknown-setting',
                'settings.unknown-setting',
            ]);
            const answer = await found(calls, 'journal.show').invoke(context, '{}');
            expect(answer).toMatchObject({
                lines: [{ call: 'settings.unset' }, { call: 'settings.unset' }],
            });
            expect(JSON.stringify(answer)).not.toContain('"target"');
        } finally {
            await forget();
        }
    });

    test('the shipped engine names what it carries, says how a job starts and dates its readings', async () => {
        // Given - the engine as it ships, on This Mac
        const { core, forget } = await mac();
        const ask = async (name: string, input = '{}'): Promise<string> =>
            JSON.stringify(await found(core.calls, name).invoke(background(), input));
        try {
            const library = await ask('library.list', '{"source":"spwn"}');
            const job = await ask('library.show', '{"name":"@spwn/data-analyst"}');
            const dated = [await ask('needs.list'), await ask('accounts.list')];

            // Then - a plugin, a pack and a job each have their human name, and the job says what it waits for
            const unnamed = ['GitHub CLI', 'Job basics', 'Data analyst'].filter(
                (title) => !library.includes(`"title":"${title}"`),
            );
            expect(unnamed).toStrictEqual([]);
            expect(job).toContain(
                '"start":{"waits":["claude"],"sample":"Turns a small sales file into a table and a chart."}',
            );
            // value: a moment of the real clock, never the epoch a clock left out would say.
            const moment = /"at":"20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z"\}$/u;
            expect(dated.filter((answer) => !moment.test(answer))).toStrictEqual([]);
        } finally {
            await forget();
        }
    });

    test.each([
        ['ENEEDAUTH', 'signed-out'],
        ['E401', 'expired'],
        ['ECONNREFUSED', 'unread'],
    ])('accounts.list reads npm %s from the program runner', async (code, state) => {
        // Given - npm wrote only to stderr on This Mac
        const { core, forget } = await mac(`npm error code ${code}\nprivate diagnostic`);
        try {
            const read = await found(core.calls, 'accounts.list').invoke(background(), '{}');

            // Then - the provider state crosses the fleet boundary without its diagnostic
            expect(read).toMatchObject({
                machine: 'This Mac',
                signins: [
                    { provider: 'gh', state: 'expired', who: '' },
                    { provider: 'npm', state, who: '' },
                ],
            });
            expect(JSON.stringify(read)).not.toContain(code);
            expect(JSON.stringify(read)).not.toContain('HTTP 401');
            expect(JSON.stringify(read)).not.toContain('private diagnostic');
        } finally {
            await forget();
        }
    });
});
