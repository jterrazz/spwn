import { example } from '@spwn/extensions/example';

import { defineCall } from '../../../../extension/bind.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { validate } from '../../../host/host.ts';

const aimed = {
    answers: wire.document('', {}),
    errors: [],
    example: 'example aim --on dev',
    inputs: { target: { how: 'on' } },
    mark: 'reads',
    name: 'example.aim',
    summary: 'Aim.',
} as const;

describe('on', () => {
    test('testAnExtensionDeclaresNoMachineItActsOn: the machine a call of an extension acts on is the host own to read, from `--on`, before the call runs: a call that declares one itself is refused when the program is composed', () => {
        // Given - the example with a call that declares the machine it acts on
        const e = example();
        const aiming = {
            ...e,
            calls: [
                ...(e.calls ?? []),
                defineCall({ declaration: aimed, run: async () => await Promise.resolve({}) }),
            ],
        };

        // When - it is held
        const refused = validate(aiming);

        // Then - it is refused, naming the call
        expect(refused?.message).toContain(
            'the call example.aim reads an input named machine, or the machine it acts on',
        );
    });
});
