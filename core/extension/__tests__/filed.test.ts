import { background } from '../../kernel/confirmation/context.ts';
import { wire } from '../../kernel/schema/schema.ts';
import {
    documentsOf,
    keeps,
    keptOf,
    recordedOf,
    recording,
    recordOf,
    withDocuments,
} from '../filed.ts';
import { defineKey } from '../key.ts';
import { machineOf } from './__setup__/machine.ts';

const wanted = wire.document('', { packages: wire.list(wire.text()) });

describe('filed', () => {
    test('a prepared key reads every document of the file and its record in its context, and answers what its record keeps', async () => {
        // Given - a key that answers a record of more than its document lists, and reads it back by what it keeps
        const handed: unknown[] = [];
        const key = keeps(
            defineKey({
                name: 'packages',
                wanted,
                prepare: async (context, _machine, document, gone) => {
                    handed.push([
                        document?.packages,
                        gone,
                        [...documentsOf(context)],
                        [...recordOf(context)],
                    ]);
                    return await Promise.resolve(
                        recording({ removes: [], steps: [] }, '{"packages":["git","jq"]}'),
                    );
                },
                items: (document) => document.packages,
            }),
            (raw) => (raw === 'null' ? [] : [`kept ${raw}`]),
        );

        // When - it is prepared with another key's document and a record beside it, then alone
        const beside = withDocuments(
            background(),
            new Map([['other', '["a"]']]),
            new Map([['packages', '{"packages":["git"]}']]),
        );
        const prepared = await key.prepare?.(beside, machineOf(), '{"packages":["git"]}', []);
        const alone = await key.prepare?.(background(), machineOf(), '{"packages":["jq"]}', []);

        // Then - the documents and the record handed as given, none as none, its record answered, read by what it keeps
        expect(handed).toStrictEqual([
            [['git'], [], [['other', '["a"]']], [['packages', '{"packages":["git"]}']]],
            [['jq'], [], [], []],
        ]);
        expect([
            prepared === undefined ? undefined : recordedOf(prepared),
            alone === undefined ? undefined : recordedOf(alone),
            keptOf(key)?.('x'),
            keptOf(key)?.('null'),
        ]).toStrictEqual([
            '{"packages":["git","jq"]}',
            '{"packages":["git","jq"]}',
            ['kept x'],
            [],
        ]);
    });

    test('a key that does not prepare its own plan keeps no record of its own', () => {
        // Given - a key whose steps the core runs one by one
        const key = defineKey({
            name: 'packages',
            wanted,
            plan: async () => await Promise.resolve([]),
        });

        // When - it is told to keep its own record
        const told = (): unknown => keeps(key, () => []);

        // Then - refused by its name, and it keeps none
        expect(told).toThrow('keeps: the key packages does not prepare its own plan');
        expect(keptOf(key)).toBeUndefined();
    });

    test('a plan that answers no record keeps the wanted document', () => {
        // Given - a plan answered with no record
        const plan = { removes: [], steps: [] };

        // When - what its record keeps is asked
        const kept = recordedOf(plan);

        // Then - none
        expect(kept).toBeUndefined();
    });
});
