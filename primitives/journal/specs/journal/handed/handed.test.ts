import { store } from '../../../composition.ts';
import { brokeAct, clocked, context, refusedAct } from '../__setup__/acts.ts';

describe('handed', () => {
    test('testALineHoldsNothingTheCallWasHanded', async () => {
        // Given - four acts, each handed something that must never be kept: a token, a password, a key, a path
        const { journal, shelf } = clocked();
        const handed = [
            'a-token-it-was-handed',
            '--password=handed',
            'a-key-it-was-handed',
            'a/path/it/was/handed',
        ];

        // When - each ends done, refused with a sentence that quotes it, or failed with a cause that is it
        for (const [at, secret] of handed.entries()) {
            const ended = [
                undefined,
                refusedAct.because(secret, new Error(`refused ${secret}`)),
                brokeAct.because(`dev ${secret}`, new Error(secret)),
            ][at % 3];
            await journal.keep(context, 'machine.start', ended);
        }
        const rows = await shelf.all(context);

        // Then - an act is one row of the store, and nothing handed reaches its key or its document
        expect(rows.map((row) => row.store)).toStrictEqual(handed.map(() => store.name));
        const holding = rows.flatMap((row) =>
            handed.filter(
                (secret) =>
                    new TextDecoder().decode(row.document).includes(secret) ||
                    row.key.includes(secret),
            ),
        );
        expect(holding).toStrictEqual([]);
    });
});
