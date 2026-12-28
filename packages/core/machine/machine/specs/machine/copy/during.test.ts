import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { cleaned, copying, names, text } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { sh } from '../../../__tests__/machine/shell.adapter.ts';
import type { Shell } from '../../../internal/application/gateway/guest.ts';
import { prover, reader } from '../../../internal/domain/scripts.ts';

type Run = Shell['run'];

// value: machines answered by the system's own `sh`, a proof in between what they are asked and what they run.
async function machines(change: (run: Run, ...asked: Parameters<Run>) => ReturnType<Run>) {
    return await copying((home) => {
        const shell = sh(home, home);
        return { ...shell, run: async (...asked) => await change(shell.run, ...asked) };
    });
}

// value: machines whose scripts run with these words put before another, as if a program of theirs was another one.
async function standing(before: string, words: string): Promise<Copying> {
    return await machines(async (run, context, asked, input) => {
        const changed = asked.map((word) => word.replace(before, () => `${words}${before}`));
        return await run(context, changed, input);
    });
}

async function copied(c: Copying, context: Context, source: string, destination: string) {
    try {
        const done = await c.copier.copy(context, { destination, overwrite: 'true', source });
        return done.note ?? 'copied';
    } catch (error) {
        return error instanceof Error ? error.message : '';
    }
}

function build(c: Copying): string {
    return c.homes.get('build') ?? '';
}

afterAll(cleaned);

// invariant: the sum of a copy is made while its bytes go, so the first one waits for none, and it ends with the copy.
describe('during', () => {
    test('a file of a machine comes while its machine still sums it, and is held to that sum', async () => {
        // Given - a machine whose sum is answered only once the last part was read
        const last = Promise.withResolvers<true>();
        const c = await machines(async (run, context, asked, input) => {
            if (asked[2] === prover && asked.at(-1) === 'sum') {
                await last.promise;
            }
            const said = await run(context, asked, input);
            if (asked[2] === reader && asked.at(-1) === '1') {
                last.resolve(true);
            }
            return said;
        });
        writeFileSync(join(build(c), 'film'), new Uint8Array(600_000));

        // When - it is copied here
        const said = await copied(c, background(), 'build:film', `${c.mac}/Downloads`);

        // Then - it landed
        expect([said, text(join(c.mac, 'Downloads/film')).length]).toStrictEqual([
            'copied',
            600_000,
        ]);
    });

    test('a copy out of a machine that is cancelled ends the sum there, and leaves nothing here', async () => {
        // Given - a machine whose sum goes on until its command is cut, and a person who cancels at the first part
        const [context, cancel] = withCancel(background());
        const cut = Promise.withResolvers<true>();
        const c = await machines(async (run, own, asked, input) => {
            if (asked[2] === prover) {
                own.signal.addEventListener('abort', () => {
                    cut.resolve(true);
                });
                await cut.promise;
                throw new Error('the command was cut');
            }
            const said = await run(own, asked, input);
            if (asked[2] === reader) {
                cancel();
            }
            return said;
        });
        writeFileSync(join(build(c), 'film'), new Uint8Array(600_000));

        // When - it is copied here
        const said = await copied(c, context, 'build:film', `${c.mac}/Downloads`);

        // Then - it is told as cancelled, the sum was cut, and nothing landed
        expect(said).toStartWith('machine.copy-cancelled: ');
        expect([await cut.promise, names(join(c.mac, 'Downloads'))]).toStrictEqual([true, []]);
    });

    test('a file of a machine whose sum is not the one of what was read is told as one that changed', async () => {
        // Given - a machine whose sum of a file is another one than what was read
        const c = await machines(async (run, context, asked, input) => {
            const said = await run(context, asked, input);
            const other = asked[2] === prover && asked.at(-1) === 'sum';
            return other ? { ...said, output: new TextEncoder().encode('0'.repeat(64)) } : said;
        });
        writeFileSync(join(build(c), 'film'), 'film');

        // When - it is copied here
        const said = await copied(c, background(), 'build:film', `${c.mac}/Downloads`);

        // Then - it is told as a file that changed, and nothing landed
        expect(said).toStartWith('machine.source-changed: build:film');
        expect(names(join(c.mac, 'Downloads'))).toStrictEqual([]);
    });

    test('a copy into a machine cancelled while it sums what came ends that sum, and leaves nothing', async () => {
        // Given - a machine that takes far longer than a proof may to sum what came, and says that it began
        const slow = 'sha256sum() { : >"$HOME/now"; exec sleep 60; }\n';
        const c = await standing('id=$7;', slow);
        const [context, cancel] = withCancel(background());
        const copy = copied(c, context, `${c.mac}/Documents/report.pdf`, 'build:.');
        while (!names(build(c)).includes('now')) {
            await Bun.sleep(5);
        }

        // When - the person cancels
        cancel();
        const said = await copy;

        // Then - it answers at once, and nothing of it is there nor remembered
        const { here } = await c.copies.of(background(), 'build');
        expect(said).toStartWith('machine.copy-cancelled: build:');
        expect([names(build(c)), here]).toStrictEqual([['now'], []]);
    });

    test('a leftover something else took away as the copy ended is not said, nor remembered', async () => {
        // Given - a machine where the folder of a copy goes as the copy removes it, so its own removal fails
        const raced = 'removed() { rm -rf -- "$1"; return 1; }\n';
        const c = await standing("trap '' PIPE; trap 'exit 1' HUP TERM INT\nf=", raced);

        // When - a file is copied there
        const said = await copied(
            c,
            background(),
            `${c.mac}/Documents/report.pdf`,
            'build:report.pdf',
        );

        // Then - nothing is said to remain, and no copy is remembered there
        const { here } = await c.copies.of(background(), 'build');
        expect([said, names(build(c)), here]).toStrictEqual(['copied', ['report.pdf'], []]);
    });
});
