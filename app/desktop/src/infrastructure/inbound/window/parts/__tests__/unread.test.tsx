import { button, component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { clock, FLEET, holding, line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { module as journal } from '../../pages/journal/page.tsx';
import { Composed } from '../../shell/composed.tsx';

// value: what every other read of the window is answered, so the Journal alone is silent.
const ANSWERS: Readonly<Record<string, unknown>> = {
    'devices.list': { devices: [] },
    'extensions.list': { extensions: [] },
    'machines.show': { cpus: 4, memory: 8192 },
    'needs.list': { needs: [] },
    'operations.list': { operations: [] },
};

const main = () => document.querySelector('main')?.textContent ?? '';

describe('unread', () => {
    test('a part that says its own failure holds the one button that reads it again', async () => {
        // Given - the Journal, whose one read never answers, while an act lasts
        globalThis.history.replaceState(null, '', '#/journal');
        const timer = clock();
        const engine = holding();
        const fleet = engineFleet({ acts: actsOf(), timer, transport: engine.transport });
        const drawn: string[] = [];
        await component.render(
            <Composed
                clock={() => 7}
                find={() => undefined}
                fleet={fleet}
                pages={[journal]}
                tabs={[]}
            />,
            async (visitor) => {
                engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
                for (const one of engine.asked) {
                    if (
                        !['journal.show', 'machines.watch', 'operations.watch'].includes(one.call)
                    ) {
                        one.tell(line({ answer: ANSWERS[one.call] ?? {} }));
                    }
                }
                void fleet.run({ inputs: { at: '03:00' }, name: 'upkeep.set' }, { kind: 'yes' });
                timer.pass(32_000);
                await visitor.see(content('No response.'));
                await visitor.see(button('Read again'));
                await visitor.gone(button('1 more'));
                drawn.push(main());
                await visitor.click(button('Read again'));
                await visitor.gone(content('No response.'));
            },
        );

        // Then - the news is said once, beside the act alone, and one press asked once
        expect(drawn[0]).toContain('Still waiting.');
        expect(drawn[0]).not.toContain('The engine did not answer');
        expect(drawn[0]?.match(/Read again/gu)).toHaveLength(1);
        expect(engine.of('journal.show')).toHaveLength(2);
    });
});
