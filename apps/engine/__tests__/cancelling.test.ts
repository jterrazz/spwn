import { given } from '@spwn/core/kernel/confirmation/confirmation';
import {
    background,
    recordedOutput,
    recordedTarget,
    recording,
} from '@spwn/core/kernel/confirmation/context';

import { operationsCalls } from '../asked.ts';
import { nounOf } from '../cancelling.ts';
import { Operations } from '../operations.ts';
import { found } from './support/lasting.ts';
import { settled } from './support/specimens.ts';

const cancel = 'operations.cancel';

describe('cancelling', () => {
    test.each([
        ['accounts.sign-in', 'machine', 'cancel of the sign-in on dev', 'dev'],
        ['machines.create', 'machine', 'cancel of the creation of dev', 'dev'],
        ['images.update', 'image', 'cancel of the update of dev', undefined],
    ] as const)(
        'the line of a cancel of %s says what it cancelled',
        async (call, kind, says, target) => {
            // Given - an operation that runs
            const registry = new Operations({ now: () => 1 });
            const { id } = registry.begun({
                call,
                cancel: () => undefined,
                target: { kind, name: 'dev' },
            });

            // When - it is cancelled, then once more after its end
            const asked = found(operationsCalls(registry), cancel);
            const line = recording(given(background()), cancel);
            await asked.invoke(line, JSON.stringify({ id }));
            registry.ended(id, {
                by: 'work',
                error: new Error('cut'),
                halts: false,
                kind: 'threw',
            });
            const late = recording(given(background()), cancel);
            const refused = await settled(asked.invoke(late, JSON.stringify({ id })));

            // Then - both lines name it, the refused one too
            expect(
                [line, late].map((one) => [recordedOutput(one), recordedTarget(one)]),
            ).toStrictEqual([
                [says, target],
                [says, target],
            ]);
            expect(String(refused)).toContain('engine.uncancellable');
        },
    );

    test('an operation with no name yet is said by its kind', () => {
        // Given - a make its claim has not named, a build of every image, and a call no noun is kept for
        const unnamed = [
            nounOf('machines.create', { kind: 'machine', name: '' }),
            nounOf('images.build', { kind: 'image', name: '' }),
            nounOf('plugins.update', { kind: 'machine', name: 'dev' }),
        ];

        // Then - each reads as words
        expect(unnamed).toStrictEqual([
            'the creation of a machine',
            'the build of the system images',
            'the act Updating plugins on dev',
        ]);
    });
});
