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
});
