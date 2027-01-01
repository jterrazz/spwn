import type { Files } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { errMeanwhile } from '@spwn/primitives/library';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { swapped } from '../swapped.ts';
import { acting } from './support/acting.ts';
import { byRename, bytes, endedWith, failing, file, ground, stands } from './support/cut.ts';
import { cleared } from './support/ground.ts';

afterEach(cleared);

const context = background();
const shown = /the file beside it, dev\.yaml\.kept-[\da-f]{8}\.txt, /u;
const hidden = /the hidden file beside it, \.spwn-[\da-f-]+, /u;

// value: the steps at which somebody saves the file, each with its text.
const saving = (root: string, saves: Readonly<Record<number, string>>) =>
    Object.entries(saves).map(
        ([step, text]) =>
            [
                Number(step),
                () => {
                    byRename(root, text);
                },
            ] as const,
    );

// value: how a change ended on a computer where some acts are done another way.
async function endedBy(through: (root: string) => (files: Files) => Files) {
    const { root, visited } = await ground();
    const asked = visited(root, async (files) => {
        const text = { data: bytes('is\n'), name: file, was: bytes('was\n') };
        await swapped(context, through(root)(files), text);
    });
    const [ended] = await Promise.allSettled([asked]);
    const why: unknown = ended?.status === 'rejected' ? ended.reason : '';
    return { ...stands(root), root, why };
}

// value: trades that fail, each before it is done or once it is, by its number.
const trading = (fails: Readonly<Record<number, 'after' | 'before'>>, first = (): void => {}) => {
    let trade = 0;
    return acting((files) => ({
        exchange: async (...given) => {
            trade += 1;
            const when = fails[trade];
            if (trade === 1) {
                first();
            }
            if (when === 'before') {
                failing();
            }
            await files.exchange(...given);
            if (when === 'after') {
                failing();
            }
        },
    }));
};

// value: a disk that reads no hidden file from a moment on.
const blind = (isSo: () => boolean) =>
    acting((files) => ({
        read: async (given, name, most) =>
            isSo() && name.includes('.spwn-') ? failing() : await files.read(given, name, most),
    }));

describe('crossed', () => {
    test('a trade that failed while the hidden file cannot be read keeps both texts, and says where', async () => {
        // Given - a disk that trades nothing the first time, and reads no hidden file from then on
        const ended = await endedBy(() => {
            let isTried = false;
            const first = (): void => {
                isTried = true;
            };
            return (files) => blind(() => isTried)(trading({ 1: 'before' }, first)(files));
        });

        // Then - the file is as it was, the change is the one text beside it, and the refusal says what each holds
        const texts = ended.kept.filter((text) => text !== '');
        expect([ended.says, ...texts]).toStrictEqual(['was\n', 'is\n']);
        expect(ended.why).toMatchObject({ what: 'crossed' });
        expect(String(ended.why)).toMatch(shown);
        expect(String(ended.why)).toMatch(
            /dev\.yaml holds the text before it, .* holds the change$/u,
        );
    });

    test('a second save while the first is put back keeps both, and the refusal says where', async () => {
        // Given - one save before the trade, and one before it is undone
        const { kept, says, why } = await endedWith(
            (root) => new Map(saving(root, { 3: 'first\n', 5: 'second\n' })),
        );

        // Then - the last is at the name, and the first beside it under a name a person sees
        expect({ kept, says }).toStrictEqual({ kept: ['first\n'], says: 'second\n' });
        expect(why).toMatchObject({ what: 'crossed' });
        expect(String(why)).toMatch(shown);
        expect(String(why)).toMatch(/holds a text saved meanwhile$/u);
    });

    test('a trade that cannot be undone says what each name holds, and no word of the system', async () => {
        // Given - a disk that cannot read the old text, nor put it back
        const { kept, root, says, why } = await endedWith(
            () =>
                new Map([
                    [4, failing],
                    [5, failing],
                ]),
        );

        // Then - both texts are there, each where the refusal says
        const name = readdirSync(join(root, 'machinefiles')).find((one) => one !== 'dev.yaml');
        expect({ kept, says }).toStrictEqual({ kept: ['was\n'], says: 'is\n' });
        expect(why).toMatchObject({
            message: `dev.yaml holds the change, and the file beside it, ${String(name)}, holds the text before it`,
            what: 'crossed',
        });
    });

    test('a last save that cannot be put at the name is kept beside', async () => {
        // Given - a save before the trade, one before it is undone, and a disk that then fails once
        const { kept, says, why } = await endedWith(
            (root) =>
                new Map([...saving(root, { 3: 'first\n', 5: 'second\n' }), [7, failing] as const]),
        );

        // Then - neither text is lost, and the refusal says where
        expect({ kept, says }).toStrictEqual({ kept: ['second\n'], says: 'first\n' });
        expect(String(why)).toMatch(shown);
    });

    test('a file deleted once the trade is done is said to be gone, and its text stays beside', async () => {
        // Given - somebody who deletes the file before the old text is put back
        const ended = await endedBy((at) => {
            let reads = 0;
            return acting((files) => ({
                read: async (...given) => {
                    reads += 1;
                    if (reads === 3) {
                        rmSync(join(at, file));
                        failing();
                    }
                    return await files.read(...given);
                },
            }));
        });

        // Then - the old text has a name a person sees, and the refusal says the other is gone
        expect(ended).toMatchObject({ kept: ['was\n'], says: 'nothing' });
        expect(String(ended.why)).toMatch(
            /dev\.yaml is no longer there, .* holds the text before it$/u,
        );
    });

    test('a save beside that nobody can read any more is named, and never a bare word of the system', async () => {
        // Given - a save just before the trade, and a disk that reads no hidden file after it
        const { kept, says, why } = await endedBy((root) => {
            let isTraded = false;
            const first = (): void => {
                byRename(root, 'theirs\n');
                isTraded = true;
            };
            return (files) => blind(() => isTraded)(trading({ 2: 'after' }, first)(files));
        });

        // Then - their text is there, and the refusal says where
        expect([says, ...kept]).toContain('theirs\n');
        expect(why).toMatchObject({ what: 'crossed' });
        expect(String(why)).not.toContain('EIO');
    });

    test('a save is not thrown away by a trade that says it failed once it was done', async () => {
        // Given - a save just before a trade that is done, then fails
        const { kept, says, why } = await endedBy((root) =>
            trading({ 1: 'after' }, () => {
                byRename(root, 'theirs\n');
            }),
        );

        // Then - their text is back at the name, and nothing stands beside
        expect({ kept, says, why }).toStrictEqual({
            kept: [],
            says: 'theirs\n',
            why: errMeanwhile,
        });
    });

    test('an undoing that says it failed once it was done leaves the file as it was', async () => {
        // Given - a save just before the trade, and an undoing that is done, then fails
        const ended = await endedBy((root) =>
            trading({ 2: 'after' }, () => {
                byRename(root, 'theirs\n');
            }),
        );

        // Then - their text is at the name, and nothing of ours is left
        expect(ended).toMatchObject({ kept: [], says: 'theirs\n', why: errMeanwhile });
    });

    test('a text no name can be given to stays hidden, is named, and the next change leaves it', async () => {
        // Given - a save before the trade, and a disk that trades nothing after it
        const { kept, root, why } = await endedBy((at) =>
            trading({ 2: 'before', 3: 'before', 4: 'before' }, () => {
                byRename(at, 'theirs\n');
            }),
        );
        const name = readdirSync(join(root, 'machinefiles')).find((one) => one !== 'dev.yaml');

        // Then - it is beside, alone, under the name the refusal says
        expect(kept).toStrictEqual(['theirs\n']);
        expect(String(why)).toMatch(hidden);
        expect(String(why)).toContain(String(name));
    });

    test('our text that cannot be removed never comes back to the name', async () => {
        // Given - a save before the trade, and a disk that removes nothing once it is undone
        const ended = await endedWith(
            (root) => new Map([...saving(root, { 3: 'theirs\n' }), [7, failing] as const]),
        );

        // Then - their text stays at the name, and ours stands beside until a later change
        expect(ended).toMatchObject({ kept: ['is\n'], says: 'theirs\n', why: errMeanwhile });
    });

    test('a text written in the hidden file just before it goes is kept', async () => {
        // Given - a save before the trade, and a program that writes in the file it had opened as ours is removed
        const ended = await endedWith(
            (root) =>
                new Map([
                    ...saving(root, { 3: 'theirs\n' }),
                    [
                        7,
                        () => {
                            const at = join(root, 'machinefiles');
                            const name = readdirSync(at).find((one) => one.startsWith('.'));
                            writeFileSync(join(at, String(name)), 'late\n');
                        },
                    ] as const,
                ]),
        );

        // Then - it takes the name, the save before it stays beside, and the refusal says so
        expect(ended).toMatchObject({ kept: ['theirs\n'], says: 'late\n' });
        expect(String(ended.why)).toMatch(shown);
        expect(readFileSync(join(ended.root, file), 'utf8')).toBe('late\n');
    });
});
