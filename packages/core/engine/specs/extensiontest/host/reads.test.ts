import { defineCall } from '../../../../extension/bind.ts';
import type { Extension } from '../../../../extension/extension.ts';
import type { Page } from '../../../../extension/page.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { table } from '../../../../kernel/page/blocks.ts';
import { document as drawing } from '../../../../kernel/page/document.ts';
import type { Document } from '../../../../kernel/page/document.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';
import { reads } from '../../../host/host.ts';
import type { Open } from '../../../host/host.ts';

const spanned = {
    answers: wire.document('', { machine: wire.text(), span: wire.text() }),
    errors: [],
    example: 'shelf read dev',
    inputs: { span: { help: 'the span to read', held: 'optional', how: 'flag' } },
    mark: 'reads',
    name: 'shelf.read',
    summary: 'Read the shelf.',
} as const;

const shelf = table({ columns: ['Shelf'], none: 'Nothing.', title: 'Shelf' });

function listing(blocks: (answer: string) => Document): Page {
    return {
        answers: spanned.name,
        blocks,
        icon: 'plug',
        id: 'shelf',
        order: 9,
        pattern: 'table',
        title: 'Shelf',
    };
}

function reading(shown: Page): Extension {
    return {
        calls: [
            defineCall({
                declaration: spanned,
                run: async (_context, machine, input) => ({
                    machine: machine.name(),
                    span: input.span ?? 'none',
                }),
                command: { on: 'machine', refuses: [] },
            }),
        ],
        name: 'shelf',
        pages: [shown],
        space: 'machine',
        summary: 'A shelf a page reads.',
    };
}

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('reads', () => {
    test('a page is read through its call, which is handed the span picked when it declares one, and its presenter is handed the bytes the wire writes', async () => {
        // Given - a page whose presenter says what its call answered
        const shown = listing((answer) => drawing({ says: answer }));
        const e = reading(shown);
        const open: Open = async () => await Promise.resolve(newMachine('dev', e));
        const read = reads(e, shown, open);

        // When - it is read with a span, and with none
        const spanning = await read?.(background(), 'dev', 'week');
        const plain = await read?.(background(), 'dev', '');

        // Then - the span reaches the call only when one is picked
        expect(spanning?.says).toBe('{"machine":"dev","span":"week"}');
        expect(plain?.says).toBe('{"machine":"dev","span":"none"}');
    });

    test('a presenter that fails, and a document that is not sound, are refused and reach no face', async () => {
        // Given - a page whose presenter throws, and one whose document says nothing
        const broken = listing(() => {
            throw new Error('boom');
        });
        const silent = listing(() => drawing({ says: '' }));
        const open: Open = async () => await Promise.resolve(newMachine('dev', reading(broken)));

        // When - each is read
        const throwing = reads(reading(broken), broken, open);
        const quiet = reads(reading(silent), silent, open);
        const thrown = await said(throwing?.(background(), 'dev', '') ?? Promise.resolve());
        const unsound = await said(quiet?.(background(), 'dev', '') ?? Promise.resolve());

        // Then - each is refused in its words
        expect(thrown).toBe('the presenter of the page shelf: boom');
        expect(unsound).toBe('the page shelf: the page does not say its sentence');
    });

    test('a document the pattern of its page does not hold is refused and reaches no face', async () => {
        // Given - a page of a gallery whose presenter draws a table, and a page of a table that draws two
        const gallery: Page = {
            ...listing(() => drawing({ blocks: [shelf], says: 'one table' })),
            pattern: 'gallery',
        };
        const twice: Page = listing(() => drawing({ blocks: [shelf, shelf], says: 'two tables' }));
        const open: Open = async () => await Promise.resolve(newMachine('dev', reading(gallery)));

        // When - each is read
        const stray = await said(
            reads(reading(gallery), gallery, open)?.(background(), 'dev', '') ?? Promise.resolve(),
        );
        const doubled = await said(
            reads(reading(twice), twice, open)?.(background(), 'dev', '') ?? Promise.resolve(),
        );

        // Then - each is refused by its pattern
        expect(stray).toContain(
            'the page shelf: block 1 is a table, which the pattern gallery does not hold',
        );
        expect(doubled).toContain('the pattern table holds one table, and the page has 2');
    });

    test('a page whose body is code has no read of blocks', () => {
        // Given - a page that names a file of `display/`, and the extension that holds it
        const coded: Page = {
            answers: spanned.name,
            code: 'shelf',
            icon: 'plug',
            id: 'shelf',
            order: 9,
            pattern: 'table',
            title: 'Shelf',
        };
        const e = reading(coded);
        const open: Open = async () => await Promise.resolve(newMachine('dev', e));

        // Then - there is no read for it
        expect(reads(e, coded, open)).toBeUndefined();
    });
});
