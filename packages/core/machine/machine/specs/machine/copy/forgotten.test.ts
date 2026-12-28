import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { FailureError } from '../../../../../kernel/failure/failure.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { cleaned, copying, names } from '../../../__tests__/machine/copying.ts';
import type { Copying } from '../../../__tests__/machine/copying.ts';
import { sh } from '../../../__tests__/machine/shell.adapter.ts';
import { sweeper } from '../../../internal/domain/leftovers.ts';
import { writer } from '../../../internal/domain/scripts.ts';

const context = background();

const ids = ['a', 'b', 'c', 'd'].map((letter) => letter.repeat(24));

// value: machines one of which stops as a copy writes in it, `left` of it on its disk, and is back once `now` says so.
async function stopping(now: { back: boolean }, left: (home: string, id: string) => void) {
    return await copying((home) => {
        const shell = sh(home, home);
        return {
            ...shell,
            run: async (asked, words, input) => {
                if (now.back) {
                    return await shell.run(asked, words, input);
                }
                if (words[2] === writer) {
                    left(home, words[10] ?? '');
                }
                if (words[2] === writer || words[2] === sweeper) {
                    throw new Error('the connection closed before the command said it ended');
                }
                return await shell.run(asked, words, input);
            },
        };
    });
}

async function copied(c: Copying, destination: string): Promise<FailureError | undefined> {
    try {
        const source = `${c.mac}/Documents/report.pdf`;
        await c.copier.copy(context, { destination, overwrite: 'true', source });
    } catch (error) {
        return from(error);
    }
    return undefined;
}

async function kept(c: Copying): Promise<readonly string[]> {
    const { here } = await c.copies.of(context, 'build');
    return here;
}

function lay(at: string): void {
    mkdirSync(at, { recursive: true });
    writeFileSync(join(at, 'came'), 'part');
}

afterAll(cleaned);

// invariant: what the engine wrote down of a copy goes once its machine says that nothing of it is left there, and never
// before.
describe('forgotten', () => {
    test('a copy cut by the stop of its machine says why first, and is forgotten by the next copy there when it left nothing', async () => {
        // Given - a machine that stops as a copy writes in it, with nothing of it on its disk
        const now = { back: false };
        const c = await stopping(now, () => undefined);

        // When - it is copied to, then again to another place once it is back
        const cut = await copied(c, 'build:report.pdf');
        const during = await kept(c);
        now.back = true;
        const next = await copied(c, 'build:other.pdf');

        // Then - the reason is the first thing said, and nothing stays written down
        expect(cut?.message).toStartWith(
            'machine.unreached: build: the connection closed before the command said it ended; ',
        );
        expect(cut?.mode.when).toBe('the machine was lost during the copy');
        expect([during.length, next, await kept(c)]).toStrictEqual([1, undefined, []]);
    });

    test('a copy that left something stays written down until the next copy to that place removes it', async () => {
        // Given - a machine that stops as a copy writes in a folder of it, half of it there
        const now = { back: false };
        const c = await stopping(now, (home, id) => {
            lay(join(home, 'inbox', `.spwn-copy.${id}`));
        });
        const home = c.homes.get('build') ?? '';
        mkdirSync(join(home, 'inbox'));
        await copied(c, 'build:inbox/report.pdf');
        now.back = true;

        // When - a file goes elsewhere, then to that place
        await copied(c, 'build:other.pdf');
        const still = await kept(c);
        const elsewhere = [still.length, names(join(home, 'inbox')).length];
        await copied(c, 'build:inbox/report.pdf');

        // Then - it is forgotten once it is gone, and never before
        expect(elsewhere).toStrictEqual([1, 1]);
        expect([await kept(c), names(join(home, 'inbox'))]).toStrictEqual([[], ['report.pdf']]);
    });

    test('copies an older engine wrote down with no place are looked for, and the ones that left nothing are forgotten', async () => {
        // Given - four of them: two that left nothing, one with a folder deep in the home, one with an archive
        const c = await copying('real');
        const home = c.homes.get('build') ?? '';
        const [none = '', deep = '', archive = '', gone = ''] = ids;
        for (const id of ids) {
            await c.copies.add(context, 'build', id);
        }
        lay(join(home, 'one', 'two', `.spwn-copy.${deep}`));
        lay(join(home, '..', '..', 'guest-scratch', `spwn-copy.${archive}`));

        // When - a file is copied to the home
        await copied(c, 'build:report.pdf');
        const stay = await kept(c);

        // Then - the two that left something stay
        expect([stay.includes(none), stay.includes(gone), stay]).toStrictEqual([
            false,
            false,
            [deep, archive],
        ]);
    });
});
