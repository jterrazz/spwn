import { conformances, newMachine } from '@spwn/core/extensiontest';

import { ports } from '../../extension.ts';

describe('conforms', () => {
    test.each(conformances(ports()))(
        'testTheExtensionConformsToTheAPI: %s',
        async (_concept, refusals) => {
            // Given - the extension, as the program lists it

            // Then - the concept holds it, with nothing to refuse
            expect(await refusals()).toStrictEqual([]);
        },
    );

    test('no call of the ports declares ports.released, a refusal of the old program', async () => {
        // Given - the extension, and a machine of the harness to bind its calls to
        const e = ports();
        const machine = newMachine('box', e);

        // When - every failure each call declares, and each command refuses, is read
        const declared = (e.calls ?? []).flatMap((call) => [
            ...call(machine)
                .meta()
                .errors.map((mode) => mode.code),
            ...(call.command?.refuses ?? []),
        ]);

        // Then - none is the released Spwn's, which the program no longer knows
        expect(declared.length).toBeGreaterThan(0);
        expect(declared.filter((code) => code.endsWith('.released'))).toStrictEqual([]);
        await Promise.resolve();
    });
});
