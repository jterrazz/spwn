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

describe('meta', () => {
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
