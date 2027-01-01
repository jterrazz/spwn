import { bind } from '../../../call/call.ts';
import type { Handler } from '../../../call/call.ts';
import { wire } from '../../../schema/schema.ts';

type Marked = { readonly marked?: (input: { readonly seen: string }) => string };

export const byMark: Marked = { marked: (input) => input.seen };

// value: a call that deletes one thing by its name typed again, and by its mark too when `more` says where it is.
export function gone(more: Marked): Handler {
    return bind(
        {
            answers: wire.text(),
            confirm: () => ({ consequence: 'it is deleted' }),
            errors: [],
            example: 'specimen delete letter',
            inputs: {
                name: { help: 'which one', how: 'argument' },
                seen: { help: 'its mark', how: 'flag' },
            },
            mark: 'confirm',
            name: 'specimen.delete',
            names: 'name',
            scope: { needs: 'machines:manage', tells: (answer: string) => answer, ...more },
            summary: 'Delete it.',
        },
        async (_context, input) => await Promise.resolve(input.name),
    );
}
