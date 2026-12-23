import { button } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { app, installs, SETTING } from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import { opened, RAN } from '../../../tabs/machinefile/__tests__/opened.tsx';

const WHOLE = [RAN, RAN, RAN];
const ONE = WHOLE.map((one) => ({ ...one, part: '@spwn/jq', took: 20_000 }));
const DRIFT = { rows: [app('jq', 'absent')], steps: [installs('jq'), SETTING] };

// value: an apply under way as the engine tells it, with how much of the Machinefile it does.
const applying = (part?: string) => ({
    call: 'machinefile.apply',
    cancellable: true,
    id: 'one',
    label: 'Applying',
    ...(part === undefined ? {} : { part }),
    started: Date.parse('2026-12-13T09:59:50Z'),
    state: 'running',
    steps: [],
    target: { kind: 'machine', name: 'm1' },
});

const during = async (part?: string, lines: readonly object[] = WHOLE): Promise<string> => {
    const { text } = await opened(
        { ...DRIFT, lines, operations: [applying(part)] },
        async (visitor) => {
            await visitor.see(button('Cancel…'));
        },
    );
    return text;
};

describe('card', () => {
    test('an apply under way is timed by its like, and one that does not say its part by nothing', async () => {
        // Given - three past runs of the whole, and an apply of the whole, of one app, and of nobody knows what

        // Then - only the whole has the time of the whole, and the one app its own once it has three
        await expect(during('whole')).resolves.toMatch(/Usually takes about 2\s?min/u);
        await expect(during('@spwn/jq')).resolves.not.toContain('Usually takes');
        await expect(during()).resolves.not.toContain('Usually takes');
        await expect(during('@spwn/jq', ONE)).resolves.toMatch(/Usually takes about 20\s?s/u);
    });
});
