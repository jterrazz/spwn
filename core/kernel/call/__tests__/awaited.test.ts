import { given } from '../../confirmation/confirmation.ts';
import { background } from '../../confirmation/context.ts';
import { from } from '../../failure/mode.ts';
import { wire } from '../../schema/schema.ts';
import { bind } from '../call.ts';
import type { Confirms, Handler, Seen } from '../call.ts';

type Emptied = { readonly text: string };

const empty: Confirms<Record<never, never>, Emptied> = {
    answers: wire.document('emptied', { text: wire.text() }),
    confirm: () => ({ consequence: 'the folder is emptied' }),
    errors: [],
    example: 'specimen empty --yes',
    inputs: {},
    mark: 'confirm',
    name: 'specimen.empty',
    summary: 'Empty a folder.',
};

// value: the call with what it sees, and the acts it did, in their order.
function emptying(now: Seen): { readonly did: string[]; readonly handler: Handler } {
    const did: string[] = [];
    const handler = bind(
        empty,
        async () => {
            did.push('emptied');
            return await Promise.resolve({ text: 'done' });
        },
        async () => {
            did.push('looked');
            return await Promise.resolve(now);
        },
    );
    return { did, handler };
}

async function refusal(handler: Handler): Promise<string> {
    try {
        await handler.invoke(background(), '{}');
        return 'it ran';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('awaited', () => {
    test('a call that waits for its yes says what it sees after what it does, and nothing when it sees nothing', async () => {
        // Given - one call that sees a program at work, and one that sees nothing
        const [seeing, blind] = [emptying('a program is using it'), emptying('')];

        // When - each is asked with no yes
        const said = [await refusal(seeing.handler), await refusal(blind.handler)];

        // Then - the first question names it, and neither ran
        expect(said).toStrictEqual([
            'confirmation.needed: the folder is emptied; a program is using it',
            'confirmation.needed: the folder is emptied',
        ]);
        expect([seeing.did, blind.did]).toStrictEqual([['looked'], ['looked']]);
    });

    test('a question keeps a name a person gave, one written as a command included', async () => {
        // Given - a call whose question names what a person typed
        const asked = bind(
            { ...empty, confirm: () => ({ consequence: 'the machine spwn mini is emptied' }) },
            async () => await Promise.resolve({ text: 'done' }),
        );

        // When - it is asked with no yes
        const said = await refusal(asked);

        // Then - the name is the one that was typed
        expect(said).toBe('confirmation.needed: the machine spwn mini is emptied');
    });

    test('a call that sees the mark of what it is about asks with that mark, and with none when it cannot tell it', async () => {
        // Given - one call that tells what it is about, and one that cannot
        const [telling, blind] = [emptying({ seen: 'mark' }), emptying({ seen: '' })];

        // When - each is asked with no yes
        const asked = await Promise.all(
            [telling.handler, blind.handler].map(async (handler) => {
                const refused: unknown = await handler
                    .invoke(background(), '{}')
                    .catch((error: unknown) => error);
                const { message, seen } = from(refused);
                return [message, seen];
            }),
        );

        // Then - the question says what it did before, and carries the mark alone beside
        const question = 'confirmation.needed: the folder is emptied';
        expect(asked).toStrictEqual([
            [question, 'mark'],
            [question, ''],
        ]);
    });

    test('a call that is about to do other than it declares asks its yes to that alone', async () => {
        // Given - a call that sees it will leave a file
        const seeing = emptying({ consequence: 'the folder is emptied but for one file' });

        // When - it is asked with no yes
        const said = await refusal(seeing.handler);

        // Then - the question is what it will do, and it did not run
        expect(said).toBe('confirmation.needed: the folder is emptied but for one file');
        expect(seeing.did).toStrictEqual(['looked']);
    });

    test('a yes runs the call whatever it would have seen, and looks at nothing', async () => {
        // Given - a call that sees a program at work
        const { did, handler } = emptying('a program is using it');

        // When - it is asked with its yes
        await handler.invoke(given(background()), '{}');

        // Then - it ran
        expect(did).toStrictEqual(['emptied']);
    });
});
