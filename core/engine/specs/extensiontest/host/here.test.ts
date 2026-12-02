import { bind } from '../../../../extension/bind.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { calls } from '../../../host/host.ts';
import { example } from '../__fixtures__/example.ts';

const fetched = {
    answers: wire.document('', {}),
    errors: [],
    example: 'example fetch notes.txt --on dev',
    far: true,
    here: (input: { readonly from: string }) => input.from.startsWith('mac:'),
    inputs: {
        from: {
            help: 'a file of the machine, or of the Mac that answers when it starts with mac:',
            how: 'argument',
            path: true,
        },
    },
    mark: 'reads',
    name: 'example.fetch',
    summary: 'Fetch a file.',
} as const;

describe('here', () => {
    test('testAnExtensionSaysWhichOfItsInputsIsAPathOfTheMacThatAnswers: the machine the host adds is taken out first, so a far call is refused for the path it names and never for the machine it acts on', () => {
        // Given - the example with a far call whose input may name a path of the Mac that answers
        const e = example();
        const fetching = {
            ...e,
            calls: [...(e.calls ?? []), bind(fetched, async () => await Promise.resolve({}))],
        };
        const meta = calls(fetching, undefined, undefined)
            .map((handler) => handler.meta())
            .find((one) => one.name === 'example.fetch');

        // When - each input is judged by the call as the host declares it
        const judged = [
            '{"machine":"dev","from":"notes.txt"}',
            '{"from":"notes.txt"}',
            '{"machine":"dev","from":"mac:/proof/x/a"}',
            '{"machine":"dev","from":1}',
        ].map((raw) => meta?.here?.(raw));

        // Then - only the path of the Mac, and what is no document of the call, name one
        expect(judged).toStrictEqual([false, false, true, true]);
    });
});
