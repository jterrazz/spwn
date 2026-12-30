import { background } from '../../confirmation/context.ts';
import { held } from '../../failure/failure.ts';
import {
    Document,
    fallback,
    label,
    nonEmpty,
    object,
    required,
    string,
} from '../../schema/schema.ts';
import type { Bound } from '../../schema/typed.ts';
import { inProcess } from '../process.ts';
import type { Process } from '../process.ts';
import { damaged, declare, keyed, open, refillable, unfit } from '../record.ts';
import type { Book } from '../record.ts';

const says = required(string(nonEmpty()), 'what it says', label);

const described = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says }),
});

type Probe = { readonly says: string };

const store = declare('probe.says', refillable, described);

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytes(written: string): Uint8Array {
    return encoder.encode(written);
}

function book(): readonly [Book<Probe>, Process] {
    const shelf = inProcess();
    return [open(store, described, shelf), shelf];
}

// value: the code of the failure an act threw, empty when it threw none.
async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

function thrown(act: () => unknown): boolean {
    try {
        act();
    } catch {
        return true;
    }
    return false;
}

const mute: Bound<string, typeof fallback> = {
    of: string(),
    presence: fallback,
    role: label,
    says: 'The word.',
};

const lamp = new Document({ kind: 'lamp', root: object('a lamp', 'A lamp.', { says: mute }) });

// value: a book of lamps, whose key falls back to nothing, bound by hand with no default, and its shelf.
type Lamp = NonNullable<ReturnType<typeof lamp.parse>[0]>;

function lit(): readonly [Book<Lamp>, Process] {
    const shelf = inProcess();
    return [open(declare('probe.lamps', refillable, lamp), lamp, shelf), shelf];
}

async function kept(shelf: Process, key: string): Promise<string> {
    const [written] = await shelf.get(background(), store.name, key);
    return decoder.decode(written);
}

async function inserted(): Promise<void> {
    // Given - a book with a damaged row and a free key
    const context = background();
    const [b, shelf] = book();
    const first = 'kind: probe\nsays: first\n';
    const next = bytes('kind: probe\nsays: next\n');
    shelf.plant(store.name, 'b', bytes('damaged'));

    // When - write twice, then try the damaged key and invalid input
    const added = await b.insert(context, 'a', bytes(first));
    const occupied = await b.insert(context, 'a', next);
    const broken = await code(async () => await b.insert(context, 'b', next));
    const invalid = await code(async () => await b.insert(context, 'c', bytes('kind: probe\n')));
    const malformed = await code(async () => await b.insert(context, 'a\uD800', next));
    const keys = await b.keys(context);
    const original = await kept(shelf, 'a');
    const unreadable = await kept(shelf, 'b');

    // Then - only the first valid insert succeeds and both existing values keep their original bytes
    expect([added, occupied]).toStrictEqual([true, false]);
    expect([broken, invalid, malformed]).toStrictEqual([damaged.code, unfit.code, unfit.code]);
    expect(keys).toStrictEqual(['a', 'b']);
    expect(original).toBe(first);
    expect(unreadable).toBe('damaged');
}

describe('record', () => {
    test('ordinary keys still use the shelf listing when a projection is available', async () => {
        // Given - a shelf that refuses a separate key projection
        const shelf = Object.assign(inProcess(), {
            keys: async () => await Promise.reject(new Error('unexpected projection')),
        });
        shelf.plant(store.name, 'a', bytes('damaged'));

        // Then - the ordinary listing still includes the damaged row
        const stored = open(store, described, shelf);
        await expect(stored.keys(background())).resolves.toStrictEqual(['a']);
    });

    test('an insert judges a new row and leaves occupied and damaged keys intact', inserted);

    test('testADocumentThatDoesNotFitItsDescriptionIsRefusedAndNothingIsWritten', async () => {
        // Given - documents that do not fit the description of their store, put one after another
        const context = background();
        const [b, shelf] = book();
        const unfits = [
            'kind: probe\n',
            'kind: probe\nsays: hi\nsecret: x\n',
            'kind: other\nsays: hi\n',
            '{',
        ];
        const codes: string[] = [];
        for (const one of unfits) {
            codes.push(
                await code(async () => {
                    await b.put(context, 'a', bytes(one));
                }),
            );
        }

        const left = await shelf.list(context, store.name);
        await b.put(context, 'a', bytes('kind: probe\nsays: hi\n'));
        const read = await b.get(context, 'a');

        // Then - each is refused as unfit, nothing is written, and a document that fits is read back
        expect(codes).toStrictEqual(unfits.map(() => unfit.code));
        expect(left).toStrictEqual([]);
        expect(read).toStrictEqual([{ says: 'hi' }, true]);
    });

    test('testADamagedDocumentIsSkippedByAListingAndNamed', async () => {
        // Given - three documents planted, the second written by a newer build
        const context = background();
        const [b, shelf] = book();
        shelf.plant(store.name, 'a', bytes('kind: probe\nsays: one\n'));
        shelf.plant(store.name, 'b', bytes('kind: probe\nsays: two\nwritten-by: a newer build\n'));
        shelf.plant(store.name, 'c', bytes('kind: probe\nsays: three\n'));
        const listed = await b.list(context);
        const answered = await code(async () => await b.get(context, 'b'));

        // Then - a listing reads the two others and names the damaged one, which a get refuses as damaged
        expect(listed).toStrictEqual([
            [
                { document: { says: 'one' }, key: 'a' },
                { document: { says: 'three' }, key: 'c' },
            ],
            ['b'],
        ]);
        expect(answered).toBe(damaged.code);
    });

    test('testADamagedDocumentIsNeverWrittenOver', async () => {
        // Given - a damaged document, and an amend over it
        const context = background();
        const [b, shelf] = book();
        const newer = 'kind: probe\nsays: two\nwritten-by: a newer build\n';
        shelf.plant(store.name, 'b', bytes(newer));
        const answered = await code(async () => {
            await b.amend(context, 'b', () => bytes('kind: probe\nsays: over\n'));
        });
        const after = await kept(shelf, 'b');

        // Then - the amend is refused as damaged, and the document is kept as it was
        expect(answered).toBe(damaged.code);
        expect(after).toBe(newer);
    });

    test('testAnAmendThatAnswersAnUnfitDocumentWritesNothing', async () => {
        // Given - a document, and an amend that answers one that does not fit
        const context = background();
        const [b, shelf] = book();
        await b.put(context, 'a', bytes('kind: probe\nsays: before\n'));
        const handed: unknown[] = [];
        const answered = await code(async () => {
            await b.amend(context, 'a', (current, found) => {
                handed.push(current, found);
                return bytes("kind: probe\nsays: ''\n");
            });
        });
        const after = await kept(shelf, 'a');

        // Then - the amend was handed the document as read, is refused as unfit, and nothing is written
        expect(handed).toStrictEqual([{ says: 'before' }, true]);
        expect(answered).toBe(unfit.code);
        expect(after).toBe('kind: probe\nsays: before\n');
    });

    test('aDocumentReadToNoValueIsDamagedAndNeverHandedAsRead', async () => {
        // Given - a lamp kept that leaves out the key that falls back to nothing, and an amend over it
        const context = background();
        const [lamps, shelf] = lit();
        shelf.plant('probe.lamps', 'a', bytes('kind: lamp\n'));
        const answered = await code(async () => await lamps.get(context, 'a'));
        const listed = await lamps.list(context);
        const amended = await code(async () => {
            await lamps.amend(context, 'a', () => bytes('kind: lamp\nsays: on\n'));
        });
        const [after] = await shelf.get(context, 'probe.lamps', 'a');

        // Then - the reading refuses nothing, and still the book hands no lamp, and never writes over it
        expect([answered, listed, amended]).toStrictEqual([
            damaged.code,
            [[], ['a']],
            damaged.code,
        ]);
        expect(decoder.decode(after)).toBe('kind: lamp\n');
    });

    test('aDocumentReadToNoValueIsNeverWritten', async () => {
        // Given - a lamp put that leaves out the key that falls back to nothing, and an amend that answers one
        const context = background();
        const [lamps, shelf] = lit();
        const put = await code(async () => {
            await lamps.put(context, 'a', bytes('kind: lamp\n'));
        });
        const amended = await code(async () => {
            await lamps.amend(context, 'b', () => bytes('kind: lamp\n'));
        });
        const left = await shelf.list(context, 'probe.lamps');

        // Then - each is refused as unfit, and the store holds nothing
        expect([put, amended, left]).toStrictEqual([unfit.code, unfit.code, []]);
    });

    test('aKeyThatIsNotWellFormedTextIsRefused', async () => {
        // Given - a key that holds a lone surrogate, put, read, amended and deleted through a book
        const context = background();
        const [b, shelf] = book();
        const lone = 'a\uD800';
        const answers = [
            await code(async () => {
                await b.put(context, lone, bytes('kind: probe\nsays: hi\n'));
            }),
            await code(async () => await b.get(context, lone)),
            await code(async () => {
                await b.amend(context, lone, () => bytes('kind: probe\nsays: hi\n'));
            }),
            await code(async () => {
                await b.delete(context, lone);
            }),
        ];
        const left = await shelf.list(context, store.name);

        // Then - each is refused as unfit, and nothing is written
        expect([answers, left]).toStrictEqual([
            [unfit.code, unfit.code, unfit.code, unfit.code],
            [],
        ]);
    });

    test('aRekeyThatNamesAStoreTwiceIsRefusedWhole', async () => {
        // Given - a store with a row, and a rekey that names it twice
        const context = background();
        const shelf = inProcess();
        shelf.plant('probe.one', 'a', bytes('a'));
        const answered = await code(async () => {
            await shelf.rekey(context, [
                keyed('probe.one')('a', 'b'),
                keyed('probe.one')('b', 'c'),
            ]);
        });
        const left = await shelf.list(context, 'probe.one');

        // Then - the rekey is refused in a sentence that names the store, and no row moved
        expect(answered).toBe('not a failure: Error: a rekey names the store probe.one twice');
        expect(left.map((row) => row.key)).toStrictEqual(['a']);
    });

    test('testAStoreThatCannotBeJudgedIsRefusedWhenItIsDeclared', () => {
        // Given - a name of no noun, a keeping of no kind, and a book opened with another description
        const declarations: readonly (readonly [string, () => unknown])[] = [
            ['a name of no noun', () => declare('says', 'kept', described)],
            [
                'a keeping of no kind',
                () => {
                    Reflect.apply(declare, undefined, ['probe.says', 'forever', described]);
                },
            ],
            [
                'a book of another',
                () =>
                    open(store, new Document({ kind: 'other', root: described.root }), inProcess()),
            ],
        ];

        // Then - each is refused when it is declared
        expect(
            declarations.filter(([, declaring]) => !thrown(declaring)).map(([name]) => name),
        ).toStrictEqual([]);
    });
});
