import { background } from '../../confirmation/context.ts';
import { from } from '../../failure/mode.ts';
import { describe as described, wire, wireShape } from '../../schema/schema.ts';
import { bind } from '../call.ts';
import type { Inputs } from '../call.ts';

const greeting = wire.document('greeting', { text: wire.text() });

const nothing = async (): Promise<{ readonly text: string }> => ({ text: '' });

const base = {
    answers: greeting,
    errors: [],
    example: 'specimen read',
    name: 'specimen.read',
    summary: 'Read.',
} as const;

function written(declared: Parameters<typeof described>[0]): string {
    return JSON.stringify(wireShape(described(declared), 'null'));
}

const inputs = { name: { how: 'argument' } } as const;
const yesFor = ['red', 'amber'];
const choice = {
    ...base,
    inputs,
    mark: 'confirm',
    confirm: () => ({ consequence: 'it' }),
    yesFor,
} as const;

describe('meta', () => {
    test('a conditional yes follows the decoded argument, including a folded key', async () => {
        // Given - a local act with a single argument and two choices requiring consent
        const handler = bind(choice, nothing);

        // When - the same input is supplied with and without a case variation
        const codes = await Promise.all(
            ['{"name":"red"}', '{"NAME":"amber"}', '{"name":"green"}'].map(async (raw) => {
                try {
                    await handler.invoke(background(), raw);
                    return '';
                } catch (error) {
                    return from(error).mode.code;
                }
            }),
        );

        // Then - only the declared choices require a yes
        expect(codes).toStrictEqual(['confirmation.needed', 'confirmation.needed', '']);
        expect(handler.meta().yesFor).toStrictEqual(yesFor);
    });

    test.each([
        { ...choice, names: 'name' },
        { ...choice, word: 'erase' },
        { ...choice, when: 'name' },
        { ...choice, erases: 'all' },
        { ...choice, erases: 'all', inputs: { all: { how: 'switch' } } },
        { ...choice, inputs: { ...inputs, voice: { how: 'flag' } } },
        { ...choice, inputs: {} },
        { ...choice, inputs: { name: { how: 'flag' } } },
        { ...choice, inputs: { name: { how: 'argument-optional' } } },
        { ...choice, inputs: { name: { how: 'words' } } },
        { ...choice, yesFor: [] },
        { ...choice, yesFor: [''] },
        { ...choice, yesFor: ['red', '  '] },
        { ...base, mark: 'acts', inputs, yesFor },
    ] as const)(
        'a conditional yes requires a single argument and no other word (case %#)',
        (declaration) => {
            // Given - an invalid condition
            const invalid = declaration;

            // When - the declaration is composed
            const compose = () => bind<Inputs, { readonly text: string }>(invalid, nothing);

            // Then - it is refused before any call could run
            expect(compose).toThrow('conditional yes');
        },
    );

    test('a call carries the documents it reads and answers, as the wire carries them', () => {
        // Given - a call that reads an argument, a flag held by a pointer and a list, and answers a greeting
        const read = {
            name: { how: 'argument' },
            tags: { held: 'list', how: 'flag' },
            team: { held: 'optional', how: 'flag' },
        } as const satisfies Inputs;
        const meta = bind({ ...base, inputs: read, mark: 'reads' }, nothing).meta();
        const reads = described(meta.reads);
        const keys = reads.fields.map((one) => [
            one.key,
            one.shape.form,
            one.shape.of?.form,
            one.presence,
        ]);

        // Then - each input is a key of the document it reads, and it answers the document it declares
        expect(reads.form).toBe('object');
        expect(keys).toStrictEqual([
            ['name', 'text', undefined, 'required'],
            ['tags', 'list', 'text', 'required'],
            ['team', 'text', undefined, 'optional'],
        ]);
        expect(written(meta.answers)).toBe(written(greeting));
    });

    test('a declaration that says nothing of what it answers does not compile', () => {
        // Given - a declaration with no document answered
        const unstated = { ...base, answers: undefined, inputs: {}, mark: 'reads' } as const;

        // Then - the compiler refuses it
        // @ts-expect-error -- a call declares the document it answers
        expect(bind(unstated, nothing).meta().name).toBe('specimen.read');
    });
});
