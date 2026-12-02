import { background } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import { damaged, declare, open, refillable, unfit } from '../../../../kernel/record/record.ts';
import type { Book } from '../../../../kernel/record/record.ts';
import {
    Document,
    label,
    nonEmpty,
    object,
    required,
    string,
} from '../../../../kernel/schema/schema.ts';
import { held } from '../../internal/infrastructure/sqlite/__tests__/__setup__/held.ts';
import { open as opened } from '../../internal/infrastructure/sqlite/sqlite.ts';
import type { Shelf } from '../../internal/infrastructure/sqlite/sqlite.ts';

// value: the books of a brick, opened on the memory's own shelf, judge what they keep as they do on any shelf.

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const described = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', {
        says: required(string(nonEmpty()), 'what it says', label),
    }),
});

type Probe = { readonly says: string };

const store = declare('probe.says', refillable, described);

const shelves: Shelf[] = [];

afterEach(async () => {
    for (const shelf of shelves.splice(0)) {
        await shelf.close();
    }
});

async function book(): Promise<readonly [Book<Probe>, Shelf]> {
    const shelf = await opened(held().place, []);
    shelves.push(shelf);
    return [open(store, described, shelf), shelf];
}

// value: the code of the failure an act threw, empty when it threw none.
async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

async function kept(shelf: Shelf, key: string): Promise<string> {
    const [document] = await shelf.get(context, store.name, key);
    return decoder.decode(document);
}

function thrown(act: () => unknown): boolean {
    try {
        act();
    } catch {
        return true;
    }
    return false;
}

describe('memory', () => {
    test('testADocumentThatDoesNotFitItsDescriptionIsRefusedAndNothingIsWritten', async () => {
        // Given - a book on the memory, and four documents that do not fit its description
        const [probes, shelf] = await book();
        const refused: string[] = [];
        for (const written of [
            'kind: probe\n',
            'kind: probe\nsays: hi\nsecret: x\n',
            'kind: other\nsays: hi\n',
            '{',
        ]) {
            refused.push(await code(async () => await probes.put(context, 'a', encoder.encode(written))));
        }
        const rows = await shelf.list(context, store.name);

        // When - a document that fits is written
        await probes.put(context, 'a', encoder.encode('kind: probe\nsays: hi\n'));
        const [read, found] = await probes.get(context, 'a');

        // Then - each unfit one was refused and none written, and the fit one reads back
        expect(refused).toStrictEqual([unfit.code, unfit.code, unfit.code, unfit.code]);
        expect(rows).toStrictEqual([]);
        expect([read?.says, found]).toStrictEqual(['hi', true]);
    });

    test('testADamagedDocumentIsSkippedByAListingAndNamed', async () => {
        // Given - three documents kept, the second written by a newer build
        const [probes, shelf] = await book();
        await shelf.put(context, store.name, 'a', encoder.encode('kind: probe\nsays: one\n'));
        await shelf.put(
            context,
            store.name,
            'b',
            encoder.encode('kind: probe\nsays: two\nwritten-by: a newer build\n'),
        );
        await shelf.put(context, store.name, 'c', encoder.encode('kind: probe\nsays: three\n'));

        // When - the book lists them, and reads the damaged one
        const [entries, skipped] = await probes.list(context);
        const reading = await code(async () => await probes.get(context, 'b'));

        // Then - the listing holds the two that read, names the third, and a read of it is refused as damaged
        expect(entries).toStrictEqual([
            { document: { says: 'one' }, key: 'a' },
            { document: { says: 'three' }, key: 'c' },
        ]);
        expect([skipped, reading]).toStrictEqual([['b'], damaged.code]);
    });

    test('testADamagedDocumentIsNeverWrittenOver', async () => {
        // Given - a document written by a newer build
        const [probes, shelf] = await book();
        const newer = 'kind: probe\nsays: two\nwritten-by: a newer build\n';
        await shelf.put(context, store.name, 'b', encoder.encode(newer));

        // When - the book amends it
        const amended = await code(
            async () =>
                await probes.amend(context, 'b', () => encoder.encode('kind: probe\nsays: over\n')),
        );

        // Then - the amend is refused as damaged, and the document is as it was
        expect([amended, await kept(shelf, 'b')]).toStrictEqual([damaged.code, newer]);
    });

    test('testAnAmendThatAnswersAnUnfitDocumentWritesNothing', async () => {
        // Given - a document that fits
        const [probes, shelf] = await book();
        await probes.put(context, 'a', encoder.encode('kind: probe\nsays: before\n'));

        // When - an amend answers a document that does not fit
        const handed: unknown[] = [];
        const amended = await code(
            async () =>
                await probes.amend(context, 'a', (current, found) => {
                    handed.push(current?.says, found);
                    return encoder.encode("kind: probe\nsays: ''\n");
                }),
        );

        // Then - it was handed the document as it was, it is refused as unfit, and nothing is written
        expect(handed).toStrictEqual(['before', true]);
        expect([amended, await kept(shelf, 'a')]).toStrictEqual([
            unfit.code,
            'kind: probe\nsays: before\n',
        ]);
    });

    test('testAStoreThatCannotBeJudgedIsRefusedWhenItIsDeclared', async () => {
        // Given - the memory's own shelf
        const [, shelf] = await book();
        const other = new Document({ kind: 'other', root: object('a probe', 'one thing it says', {}) });

        // Then - a store of no noun, a keeping of no kind, and a book of another description are each refused
        expect([
            thrown(() => declare('says', refillable, described)),
            thrown(() => declare('probe.says', 'forever' as typeof refillable, described)),
            thrown(() => open(store, other, shelf)),
        ]).toStrictEqual([true, true, true]);
    });
});
