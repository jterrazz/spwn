import { bind } from '../../call/call.ts';
import type { Handler } from '../../call/call.ts';
import { background } from '../../confirmation/context.ts';
import { wire } from '../../schema/schema.ts';
import { operating, operatingOn } from '../operation.ts';
import { heardOf, toldLine } from '../wire.ts';
import { across, served } from './__setup__/connection.ts';

// value: a call that tells two operation lines through its context before it answers.
const fetch: Handler = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen fetch',
        inputs: {},
        lasts: 'operation',
        mark: 'acts',
        name: 'specimen.fetch',
        summary: 'Fetch the specimen.',
    },
    async (context) => {
        const tell = operating(context);
        tell?.({ id: 'a', state: 'queued' });
        tell?.({ id: 'a', state: 'done' });
        return await Promise.resolve({ fetched: true });
    },
);

describe('operation', () => {
    test('an operation line is written as its one field, and read back as it was written', () => {
        // Given - an operation line
        const line = toldLine({ kind: 'operation', operation: { id: 'a', state: 'running' } });

        // Then - it is the field `operation` alone, and reads back as an operation
        expect([line, heardOf(line)]).toStrictEqual([
            '{"operation":{"id":"a","state":"running"}}',
            { kind: 'operation', operation: { id: 'a', state: 'running' } },
        ]);
    });

    test('a call declared to last tells its operation lines first, then its answer', async () => {
        // Given - the line that asks the call
        const line = '{"call":"specimen.fetch","input":{}}';

        // When - the call is served on a connection of its own
        const written = await served([fetch], line);

        // Then - the two operation lines precede the answer
        expect(written.split('\n')).toStrictEqual([
            '{"operation":{"id":"a","state":"queued"}}',
            '{"operation":{"id":"a","state":"done"}}',
            '{"answer":{"fetched":true}}',
            '',
        ]);
    });

    test('a reader that wants no operation line passes over each and reads the answer', async () => {
        // Given - the call, as a client that knows no operation reaches it across a connection
        const [asked] = across([fetch]);

        // When - it is asked
        const answer = await asked?.invoke(background(), '{}');

        // Then - the answer is read whole
        expect(answer).toStrictEqual({ fetched: true });
    });

    test('a reader that wants the operation lines is told each, as the call says it', async () => {
        // Given - the call reached across a connection, by a client that hears its operation
        const [asked] = across([fetch]);
        const heard: unknown[] = [];
        const context = operatingOn(background(), (operation) => {
            heard.push(operation);
        });

        // When - it is asked
        const answer = await asked?.invoke(context, '{}');

        // Then - each line is told in its order, and the answer stays whole
        expect([heard, answer]).toStrictEqual([
            [
                { id: 'a', state: 'queued' },
                { id: 'a', state: 'done' },
            ],
            { fetched: true },
        ]);
    });

    test('a line of a kind no reader knows is passed over', () => {
        // Given - a line of a kind the wire does not name
        const line = '{"progress":{"done":1}}';

        // Then - it is none
        expect(heardOf(line)).toStrictEqual({ kind: 'none' });
    });

    test('a call that is not declared to last tells no operation line', () => {
        // Given - the context of a call the wire put no teller in
        const context = background();

        // Then - it carries none
        expect(operating(context)).toBeUndefined();
    });
});
