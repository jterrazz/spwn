import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { Effect, restarts, writes } from '../../../../../plugin/plugin.ts';
import { fails } from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { over } from '../../../composition.ts';

// value: an effect whose value is a document, which lays a panel out and restarts the Dock, as the store's Dock does.
const layout = new Effect({
    name: 'layout',
    set: (value) => [writes(`lay out ${value}`, ['lay', value], '.layout'), restarts('Dock')],
    summary: 'A panel laid out.',
    undo: [writes('take the layout back', ['unlay'], '.layout'), restarts('Dock')],
});

describe('restarted', () => {
    afterEach(settled);

    // invariant: a list or a map reaches a setting given by code alone, as its JSON with sorted keys; a restart among
    // its steps is a step of the plan beside its setting, and the night, which gives no word, runs none of the plan.
    test('a document reaches an effect as sorted JSON, its restart is shown, and the night refuses the plan', async () => {
        // Given - the brick with the effect, and a setting of data alone
        const store = new Store({ name: 'timezone', values: [] });
        const part = over(store, store, undefined, [layout]);
        const dev = newMachine('dev', part);
        const [key] = part.keys ?? [];

        // When - the key is planned with a document, then carried with no word given, then planned with a list for data
        const prepared = await key?.prepare?.(
            background(),
            dev,
            '{"layout":{"b":1,"apps":["Zed",{"spacer":"full"}]}}',
            [],
        );
        const [ran, failed] = (await prepared?.carry?.(
            background(),
            async () => await Promise.reject(new Error('no root')),
        )) ?? [[], undefined];
        let refused = '';
        try {
            await key?.prepare?.(background(), dev, '{"timezone":["utc"]}', []);
        } catch (error) {
            refused = fails(error);
        }

        // Then - the value is sorted JSON, the restart its own step, nothing ran at night, and a list for data is refused
        expect((prepared?.steps ?? []).map((step) => step.does())).toStrictEqual([
            'set layout to {"apps":["Zed",{"spacer":"full"}],"b":1}',
            'restart Dock, so it reads the defaults written',
        ]);
        expect([ran, fails(failed)]).toStrictEqual([
            [],
            "settings.not-applied: restart Dock, so it reads the defaults written: a restart runs only on the word given to the day's apply of the plan that shows it, which the night never gives",
        ]);
        expect(refused).toBe(
            'settings.bad-value: timezone: it holds a list or a map, and only a setting given by code reads one; this one takes a text',
        );
    });
});
