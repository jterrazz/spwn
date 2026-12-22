import { background } from '../../../../../kernel/confirmation/context.ts';
import { doctor } from '../../../internal/application/doctor.ts';
import type { Broken } from '../../../internal/application/doctor.ts';

const context = background();
const refused = new Error('the list was refused');

const missing: Broken = async (_context, why) =>
    await Promise.resolve({
        repair: 'install Spwn again',
        says: 'tart is missing',
        why: why ?? new Error('nothing is at its place'),
    });

async function asked(names: () => Promise<readonly string[]>, broken?: Broken) {
    const given = { broken, names, process: { answers: () => true, held: () => true } };
    const { findings } = await doctor(context, { path: '' }, given);
    return findings;
}

describe('broken', () => {
    test('a program that runs the machines and is missing is named with its repair, whether the list answers none or is refused', async () => {
        // Given - a space that says its tart is missing
        const empty = await asked(async () => await Promise.resolve([]), missing);
        const thrown = await asked(async () => await Promise.reject(refused), missing);

        // Then - each says tart, its state, why, and its own repair, once
        const finding = { check: 'hypervisor', repair: 'install Spwn again' };
        expect([empty, thrown]).toStrictEqual([
            [{ ...finding, says: 'tart is missing: nothing is at its place' }],
            [{ ...finding, says: 'tart is missing: the list was refused' }],
        ]);
    });

    test('one that is missing is said once, and what an update left is not asked of it', async () => {
        // Given - a missing tart under a list that answers none, and images that cannot be read without it
        const left = async () => await Promise.reject(refused);
        const running = { answers: () => true, held: () => true };
        const names = async () => await Promise.resolve([]);

        // When - the doctor is asked, then asked again with a tart that stands
        const gone = await doctor(context, { path: '' }, { broken: missing, left, names, process: running });
        const there = await doctor(context, { path: '' }, { left, names, process: running });

        // Then - only the second speaks of the images
        expect(gone.findings.map((one) => one.check)).toStrictEqual(['hypervisor']);
        expect(there.findings.map((one) => one.check)).toStrictEqual(['images']);
    });

    test('a list refused for another reason keeps the words of the refusal', async () => {
        // Given - a space that knows nothing of the refusal
        const said = await asked(
            async () => await Promise.reject(refused),
            async (): Promise<undefined> => {
                await Promise.resolve();
            },
        );

        // Then - one finding says the program does not answer, and why
        expect(said.map((one) => one.says)).toStrictEqual([
            'the program that runs the machines does not answer: the list was refused',
        ]);
    });

    test.each([
        ['when it is asked', ['wait']],
        ['once the list is refused', [undefined, 'wait']],
    ] as const)(
        'what is still being put in place %s is a note that asks to wait, and no finding',
        async (_said, notes) => {
            // Given - a space that says its tart is missing, and that it is being put in place
            const told: (string | undefined)[] = [...notes];
            const asks: string[] = [];
            const names = async (): Promise<readonly string[]> => {
                asks.push('names');
                return await Promise.reject(refused);
            };

            // When - the doctor is asked
            const answer = await doctor(
                context,
                { path: '' },
                {
                    broken: missing,
                    names,
                    preparing: async () => await Promise.resolve(told.shift()),
                    process: { answers: () => true, held: () => true },
                },
            );

            // Then - the note is all it says, and a placing known at once is not waited for
            expect(answer).toStrictEqual({ findings: [], note: 'wait' });
            expect(asks).toHaveLength(notes.length - 1);
        },
    );
});
