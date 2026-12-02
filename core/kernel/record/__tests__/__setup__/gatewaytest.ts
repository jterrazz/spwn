import { background } from '../../../confirmation/context.ts';
import { held as declared } from '../../../failure/failure.ts';
import { held, keyed } from '../../record.ts';
import type { Move, Shelf } from '../../record.ts';

// value: what a case saw of a shelf, and what the contract wants it to see.
export type Seen = { readonly got: unknown; readonly want: unknown };

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytes(written: string): Uint8Array {
    return encoder.encode(written);
}

function said(read: Uint8Array): string {
    return decoder.decode(read);
}

async function put(shelf: Shelf, store: string, key: string, document: string): Promise<void> {
    await shelf.put(context, store, key, bytes(document));
}

// value: the rows a store lists, each `key=document`, a row of another store marked with its store.
async function listed(shelf: Shelf, store: string): Promise<string[]> {
    const rows = await shelf.list(context, store);
    return rows.map(
        (row) => `${row.store === store ? '' : `${row.store}!`}${row.key}=${said(row.document)}`,
    );
}

async function every(shelf: Shelf, stores: readonly string[]): Promise<string[][]> {
    return await Promise.all(stores.map(async (store) => await listed(shelf, store)));
}

// value: what an act threw, or nothing.
async function thrown(act: () => Promise<unknown>): Promise<unknown> {
    try {
        await act();
    } catch (error) {
        return error;
    }
    return undefined;
}

function code(error: unknown): string {
    return declared(error)?.mode.code ?? '';
}

async function readBack(shelf: Shelf): Promise<Seen> {
    const written = bytes('kind: probe\nsays: "two\\nlines"\n\u0000tail');
    await shelf.put(context, 'probe.one', 'a', written);
    const answers = [
        await shelf.get(context, 'probe.one', 'a'),
        await shelf.get(context, 'probe.one', 'b'),
        await shelf.get(context, 'probe.two', 'a'),
    ];
    return {
        got: answers.map(([document, found]) => [[...document], found]),
        want: [
            [[...written], true],
            [[], false],
            [[], false],
        ],
    };
}

async function sorted(shelf: Shelf): Promise<Seen> {
    for (const key of ['m', 'b', 'z', 'a']) {
        await put(shelf, 'probe.one', key, key);
    }
    await put(shelf, 'probe.two', 'c', 'other');
    await put(shelf, 'probe.a', 'Z', 'upper');
    const stores = await every(shelf, ['probe.one', 'probe.two', 'probe.none']);
    const rows = await shelf.all(context);
    return {
        got: [stores, rows.map((row) => `${row.store}/${row.key}`)],
        want: [
            [['a=a', 'b=b', 'm=m', 'z=z'], ['c=other'], []],
            [
                'probe.a/Z',
                'probe.one/a',
                'probe.one/b',
                'probe.one/m',
                'probe.one/z',
                'probe.two/c',
            ],
        ],
    };
}

async function replaced(shelf: Shelf): Promise<Seen> {
    await put(shelf, 'probe.one', 'a', 'first');
    await put(shelf, 'probe.one', 'a', 'second');
    return { got: await listed(shelf, 'probe.one'), want: ['a=second'] };
}

const forty = Array.from({ length: 40 }, (_, i) => i);

function padded(i: number): string {
    return `k${String(i).padStart(2, '0')}`;
}

const keys = forty.map((i) => padded(i));

async function noLoss(shelf: Shelf): Promise<Seen> {
    await Promise.all(
        keys.map(async (key) => {
            await put(shelf, 'probe.one', key, key);
        }),
    );
    const kept = await listed(shelf, 'probe.one');
    return { got: kept.length, want: forty.length };
}

function counted(current: Uint8Array, found: boolean): Uint8Array {
    const before = found ? Number.parseInt(said(current), 10) : 0;
    return bytes(String(before + 1));
}

async function noInterleave(shelf: Shelf): Promise<Seen> {
    const amend = async (): Promise<void> => {
        await shelf.amend(context, 'probe.one', 'count', counted);
    };
    await Promise.all(forty.map(amend));
    return { got: await listed(shelf, 'probe.one'), want: [`count=${String(forty.length)}`] };
}

async function failedAmend(shelf: Shelf): Promise<Seen> {
    await put(shelf, 'probe.one', 'a', 'before');
    const refused = new Error('refused');
    const failing = (): Uint8Array => {
        throw refused;
    };
    const answers = [
        await thrown(async () => {
            await shelf.amend(context, 'probe.one', 'a', failing);
        }),
        await thrown(async () => {
            await shelf.amend(context, 'probe.one', 'b', failing);
        }),
    ];
    return {
        got: [answers.map((answer) => answer === refused), await listed(shelf, 'probe.one')],
        want: [[true, true], ['a=before']],
    };
}

async function deleted(shelf: Shelf): Promise<Seen> {
    await put(shelf, 'probe.one', 'a', 'a');
    await put(shelf, 'probe.one', 'b', 'b');
    await shelf.delete(context, 'probe.one', 'a');
    await shelf.delete(context, 'probe.one', 'never');
    return { got: await listed(shelf, 'probe.one'), want: ['b=b'] };
}

async function emptied(shelf: Shelf): Promise<Seen> {
    await put(shelf, 'probe.one', 'a', 'a');
    await put(shelf, 'probe.two', 'b', 'b');
    await put(shelf, 'probe.kept', 'c', 'c');
    await shelf.empty(context, 'probe.one', 'probe.two');
    return {
        got: await every(shelf, ['probe.one', 'probe.two', 'probe.kept']),
        want: [[], [], ['c=c']],
    };
}

// value: a move of the probes: each row whose key ends in the name from takes the name to in its key, and its document
// says it moved; any other row is left.
function suffixed(store: string, from: string, to: string): Move {
    return {
        row: (key, document) => {
            const found = key.endsWith(from);
            const stem = found ? key.slice(0, key.length - from.length) : key;
            return [stem + to, bytes(`${said(document)}@${to}`), found];
        },
        store,
    };
}

const granted: Move = {
    row: (key, document) => {
        const next = said(document).replaceAll('old', 'new');
        return [key, bytes(next), next !== said(document)];
    },
    store: 'probe.book',
};

const planted = [
    ['probe.one', 'old', 'one'],
    ['probe.one', 'other', 'other'],
    ['probe.two', 'a on old', 'a'],
    ['probe.two', 'b on old', 'b'],
    ['probe.two', 'a on other', 'kept'],
    ['probe.book', 'book', 'granted old'],
    ['probe.kept', 'old', 'kept'],
] as const;

async function rekeyed(shelf: Shelf): Promise<Seen> {
    for (const [store, key, document] of planted) {
        await put(shelf, store, key, document);
    }
    await shelf.rekey(context, [
        keyed('probe.one')('old', 'new'),
        suffixed('probe.two', ' on old', ' on new'),
        granted,
        keyed('probe.none')('old', 'new'),
    ]);
    const moved = await every(shelf, [
        'probe.one',
        'probe.two',
        'probe.book',
        'probe.kept',
        'probe.none',
    ]);
    await put(shelf, 'probe.chain', 'x', 'x');
    await put(shelf, 'probe.chain', 'xx', 'xx');
    await shelf.rekey(context, [suffixed('probe.chain', 'x', 'xx')]);
    return {
        got: [moved, await listed(shelf, 'probe.chain')],
        want: [
            [
                ['new=one', 'other=other'],
                ['a on new=a@ on new', 'a on other=kept', 'b on new=b@ on new'],
                ['book=granted new'],
                ['old=kept'],
                [],
            ],
            ['xx=x@xx', 'xxx=xx@xx'],
        ],
    };
}

const both: Move = { row: (_, document) => ['r', document, true], store: 'probe.three' };

async function rekeyRefused(shelf: Shelf): Promise<Seen> {
    await put(shelf, 'probe.one', 'old', 'one');
    await put(shelf, 'probe.two', 'a on old', 'two');
    await put(shelf, 'probe.two', 'a on new', 'held');
    await put(shelf, 'probe.three', 'p', 'p');
    await put(shelf, 'probe.three', 'q', 'q');
    const refused = new Error('refused');
    const failing: Move = {
        row: () => {
            throw refused;
        },
        store: 'probe.two',
    };
    const plans: readonly (readonly Move[])[] = [
        [keyed('probe.one')('old', 'new'), suffixed('probe.two', ' on old', ' on new')],
        [keyed('probe.one')('old', 'new'), both],
        [keyed('probe.one')('old', 'fresh'), failing],
    ];
    const answers: unknown[] = [];
    for (const moves of plans) {
        answers.push(
            await thrown(async () => {
                await shelf.rekey(context, moves);
            }),
        );
    }
    return {
        got: [
            answers.map((answer) => (answer === refused ? 'its own' : code(answer))),
            await every(shelf, ['probe.one', 'probe.two', 'probe.three']),
        ],
        want: [
            [held.code, held.code, 'its own'],
            [['old=one'], ['a on new=held', 'a on old=two'], ['p=p', 'q=q']],
        ],
    };
}

const unordered = ['\u{1F600}', 'Ａ', 'a'];

async function byBytes(shelf: Shelf): Promise<Seen> {
    for (const key of unordered) {
        await put(shelf, 'probe.one', key, key);
        await put(shelf, `probe.${key}`, 'k', key);
    }
    const rows = await shelf.all(context);
    return {
        got: [await listed(shelf, 'probe.one'), rows.map((row) => `${row.store}/${row.key}`)],
        want: [
            ['a=a', 'Ａ=Ａ', '\u{1F600}=\u{1F600}'],
            [
                'probe.a/k',
                'probe.one/a',
                'probe.one/Ａ',
                'probe.one/\u{1F600}',
                'probe.Ａ/k',
                'probe.\u{1F600}/k',
            ],
        ],
    };
}

async function copied(shelf: Shelf): Promise<Seen> {
    const written = bytes('one');
    const putting = shelf.put(context, 'probe.one', 'a', written);
    written.set([88]);
    await putting;
    const [read] = await shelf.get(context, 'probe.one', 'a');
    read.set([89]);
    const [again] = await shelf.get(context, 'probe.one', 'a');
    const [row] = await shelf.list(context, 'probe.one');
    row?.document.set([90]);
    return {
        got: [said(again), await listed(shelf, 'probe.one')],
        want: ['one', ['a=one']],
    };
}

// value: the cases of the contract, each by the sentence it proves.
// invariant: every shelf the program can be handed passes these cases, the in-memory one and the database alike, so
// a brick proved on one is proved on the other.
export const cases: readonly (readonly [string, (shelf: Shelf) => Promise<Seen>])[] = [
    ['a document written is read back by its key, byte for byte', readBack],
    ['a list holds its own store alone, sorted by key', sorted],
    ['keys and stores are sorted by their UTF-8 bytes, as the oracle compares them', byBytes],
    ['a document handed or answered is a copy the shelf never shares', copied],
    ['a document written again replaces the one before', replaced],
    ['two writers at once lose no record', noLoss],
    ['two amends of one record never interleave', noInterleave],
    ['an amend whose change fails writes nothing', failedAmend],
    ['a delete removes one record, and a delete of nothing is no error', deleted],
    ['emptying stores leaves every other store whole', emptied],
    ['a rekey moves every row each move moves, its key and its document, and no other', rekeyed],
    [
        'a rekey onto a key that stays, two rows onto one key, or a move that fails, moves nothing',
        rekeyRefused,
    ],
];
