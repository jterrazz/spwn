import { bind } from '../../call/call.ts';
import type { Handler } from '../../call/call.ts';
import { background } from '../../confirmation/context.ts';
import { wire } from '../../schema/schema.ts';
import { heardOf, operating, toldLine } from '../wire.ts';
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
        // When - the call is served on a connection of its own
        const written = await served([fetch], '{"call":"specimen.fetch","input":{}}');

        // Then - the two operation lines precede the answer
        expect(written.split('\n')).toStrictEqual([
            '{"operation":{"id":"a","state":"queued"}}',
            '{"operation":{"id":"a","state":"done"}}',
            '{"answer":{"fetched":true}}',
            '',
        ]);
    });

    test('a reader that wants no operation line passes over each and reads the answer', async () => {
        // When - the call is asked across a connection, as a client that knows no operation
        const [asked] = across([fetch]);
        const answer = await asked?.invoke(background(), '{}');

        // Then - the answer is read whole
        expect(answer).toStrictEqual({ fetched: true });
    });

    test('a line of a kind no reader knows is passed over', () => {
        // Then - an unknown kind is none
        expect(heardOf('{"progress":{"done":1}}')).toStrictEqual({ kind: 'none' });
    });

    test('a call that is not declared to last tells no operation line', () => {
        // Then - the context of a call carries no teller unless the wire put one there
        expect(operating(background())).toBeUndefined();
    });
});
