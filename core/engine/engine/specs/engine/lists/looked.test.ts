import { bind, bindWatch } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import { background, value, withValue } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { looked } from '../../../internal/application/looked.ts';

const look = Symbol('the look of the proof');
const looking = (context: Context, shared = true): Context => withValue(context, look, shared);

const said = {
    answers: wire.document('', {}),
    errors: [],
    inputs: {},
    summary: 'Look at the machines.',
} as const;

describe('looked', () => {
    test('a read shares one look, and an act or a watch asked from inside it looks each time', async () => {
        // Given - a read that asks an act and a watch with the context it was given
        const shared: unknown[] = [];
        const seen = (context: Context): void => {
            shared.push(value(context, look));
        };
        const act: Handler = bind(
            { ...said, example: 'tally clear', mark: 'acts', name: 'tally.clear' },
            async (context) => {
                seen(context);
                return await Promise.resolve({});
            },
        );
        const watch: Handler = bindWatch(
            { ...said, example: 'tally watch', mark: 'reads', name: 'tally.watch' },
            async (context) => {
                seen(context);
                await Promise.resolve();
            },
        );
        const read: Handler = bind(
            { ...said, example: 'tally read', mark: 'reads', name: 'tally.read' },
            async (context) => {
                seen(context);
                await looked(act, looking).invoke(context, '{}', () => undefined);
                await looked(watch, looking).invoke(context, '{}', () => undefined);
                return {};
            },
        );

        // When - the read is asked
        await looked(read, looking).invoke(background(), '{}', () => undefined);

        // Then - the read shares its look, and neither the act nor the watch does
        expect(shared).toStrictEqual([true, false, false]);
    });
});
