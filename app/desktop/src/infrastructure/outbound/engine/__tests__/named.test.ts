import { describe, expect, test } from 'vitest';

import { nextEngine } from '../engine.ts';
import type { Heard, Transport } from '../watched.ts';

// value: an engine whose every call is held until a proof tells it what to say, on a clock that never turns.
function holding(): { readonly told: ((heard: Heard) => void)[]; readonly transport: Transport } {
    const told: ((heard: Heard) => void)[] = [];
    return {
        told,
        transport: (_call, _input, tell) => {
            told.push(tell);
            return () => undefined;
        },
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

// invariant: the Guide's Save the name says the name the engine kept, never "Done" for nothing: an answer that holds no
// name the engine kept is said not saved (QA-FINAL's R9).
describe('named', () => {
    test('saving the name says the name the engine kept, and an answer that holds none says it was not saved', async () => {
        // Given - the Guide's name saved twice, the engine answering once with the name it kept, once with none
        const on = holding();
        const engine = nextEngine(on.transport, { after: () => () => undefined });
        const naming = {
            arguments: { name: 'qaf-mini' },
            call: 'setup.init',
            confirmed: { kind: 'none' },
        } as const;
        const saved = engine.act(naming);
        const empty = engine.act(naming);

        // When - the engine answers each
        on.told[0]?.(
            line({ answer: { folders: ['/h/.local/share/spwn-next'], name: 'qaf-mini' } }),
        );
        on.told[1]?.(line({ answer: {} }));

        // Then - the first names this Mac, the second says the name was not saved
        await expect(saved).resolves.toStrictEqual({
            says: 'This Mac is named qaf-mini in Spwn.',
            state: 'done',
        });
        await expect(empty).resolves.toStrictEqual({
            state: 'refused',
            why: 'The name was not saved: the engine answered without the name it keeps.',
        });
    });
});
