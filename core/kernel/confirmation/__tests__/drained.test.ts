import { background } from '../context.ts';
import { drained, drainingOn } from '../drained.ts';

describe('drained', () => {
    test('waits for the reader its connection knows, and for nothing else', async () => {
        // Given - a call whose reader takes its bytes when the test says so
        const taken = Promise.withResolvers<true>();
        const context = drainingOn(background(), async () => {
            await taken.promise;
        });
        const heard: string[] = [];

        // When - the call waits for it, and one of this process, which has no reader, waits too
        const waiting = (async () => {
            await drained(context);
            heard.push('reader');
        })();
        await drained(background());
        heard.push('nobody');
        taken.resolve(true);
        await waiting;

        // Then - the one with no reader went on at once, the other once its bytes were taken
        expect(heard).toStrictEqual(['nobody', 'reader']);
    });

    test('changes nothing where the connection does not know its reader', () => {
        // Given - a context of a call
        const context = background();

        // Then - it is the same one
        expect(drainingOn(context, undefined)).toBe(context);
    });
});
