import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';

// value: a part of the proofs that writes its name in the book once it lets go, after it threw when it is `failing`.
function ending(name: string, book: string[], failing = false): Extension {
    return {
        ends: async () => {
            book.push(name);
            if (failing) {
                await Promise.reject(new Error(`${name} could not let go`));
            }
        },
        name,
        space: machineSpace,
        summary: 'A part of the proofs that lets go as the engine ends.',
    };
}

describe('ends', () => {
    test('testEveryPartLetsGoAsTheEngineEndsInTheOrderItIsHeldWhateverOneFailsWith', async () => {
        // Given - an engine holding three parts that let go, the first of which fails as it does
        const book: string[] = [];
        const core = over(
            { started: { pid: 0, since: '', socket: '' } },
            {},
            ending('first', book, true),
            ending('second', book),
            ending('third', book),
        );

        // When - the engine ends
        await core.end(background());

        // Then - each let go once, in the order the engine holds them, the failure of the first stopping none
        expect(book).toStrictEqual(['first', 'second', 'third']);
    });
});
