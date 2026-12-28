import { another } from '../../../__tests__/machine/owned.ts';
import { rebuilding } from '../../../__tests__/machine/rebuilding.ts';

describe('keep', () => {
    test('only the mark goes, twice, and cleanup can no longer delete the machine', async () => {
        // Given - a stopped throwaway with a pin
        const { ask, host, context, technology } = rebuilding(false, another);
        const [before] = await host.book.get(context, 'dev');
        const first = await ask('keep', 'Workshop');
        const again = await ask('keep', 'dev');
        const [after] = await host.book.get(context, 'dev');
        const clean = await ask('cleanup', '--yes');
        const only = await ask('cleanup', 'dev', '--yes');
        const missing = await ask('keep', 'gone');
        // Then - the record keeps every other field and neither cleanup deletes it
        const expected: typeof first = [
            0,
            '{"id":"dev","name":"Workshop","state":"stopped","disk":40,"system":"linux"}\n',
            '',
        ];
        expect([first, again]).toStrictEqual([expected, expected]);
        expect({ ...before }).toStrictEqual({ ...after, ephemeral: true });
        expect([after?.ephemeral, clean[1], only[2], missing[2], technology.asked()]).toStrictEqual(
            [
                undefined,
                '{"deleted":[],"running":[]}\n',
                'machine.kept: Workshop',
                'machine.no-machine: gone',
                [],
            ],
        );
    });
});
