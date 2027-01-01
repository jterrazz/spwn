import { bind } from '../../../call/call.ts';
import { wire } from '../../../schema/schema.ts';

// value: a call whose word is asked only when its input holds it.
export const publish = bind(
    {
        confirm: (input) => ({ consequence: `${input.name} read by everyone` }),
        answers: wire.any(),
        errors: [],
        example: 'specimen publish letter --to everyone --confirm everyone',
        inputs: {
            name: { help: 'what is published', how: 'argument' },
            to: { help: 'who reads it: friends or everyone', how: 'flag' },
        },
        mark: 'confirm',
        name: 'specimen.publish',
        summary: 'Publish something to friends, or to everyone once everyone is typed again.',
        when: 'to',
        word: 'everyone',
    },
    async (_context, input) => await Promise.resolve(input),
);
