import { keychain } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { declare, kept as keeps, refillable } from '../../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../../kernel/record/record.ts';
import { Document, label, object, required, string } from '../../../../../kernel/schema/schema.ts';
import {
    emptiedBy,
    halfFresh,
    keychainKept,
    noRecord,
    readable,
    twoResets,
    unsettled,
} from '../../../contract/memory.ts';
import { Memory } from '../../../internal/application/memory.ts';

const context = background();
const encoder = new TextEncoder();
const text = string();

const described = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', {
        says: required(text, 'what it says', label),
    }),
});

const kept = declare('probe.kept', keeps, described);
const seen = declare('probe.seen', refillable, described);

// value: the keychain as the vault forgets it: the count of the program's items it holds, which a forgetting takes
// whole, or a keychain that refuses and lets none go.
class Items {
    count: number;
    refusing = false;
    asked = 0;

    constructor(count: number) {
        this.count = count;
    }

    readonly forget = async (_context: Context): Promise<number> => {
        this.asked += 1;
        if (this.refusing) {
            throw new Error('the keychain refused');
        }
        const forgotten = this.count;
        this.count = 0;
        return await Promise.resolve(forgotten);
    };
}

// value: a memory holding a row in a store kept, a store refilled, and a store no brick declares.
function planted(): ReturnType<typeof inProcess> {
    const shelf = inProcess();
    for (const store of [kept.name, seen.name, 'probe.undeclared']) {
        shelf.plant(store, 'a', encoder.encode(store));
    }
    return shelf;
}

// value: a shelf whose emptying fails once, as a run killed between the keychain and the memory.
function cutOnce(shelf: Shelf): Shelf {
    let cut = false;
    return {
        all: async (asked) => await shelf.all(asked),
        amend: async (asked, store, key, change) => {
            await shelf.amend(asked, store, key, change);
        },
        delete: async (asked, store, key) => {
            await shelf.delete(asked, store, key);
        },
        get: async (asked, store, key) => await shelf.get(asked, store, key),
        list: async (asked, store) => await shelf.list(asked, store),
        put: async (asked, store, key, document) => {
            await shelf.put(asked, store, key, document);
        },
        rekey: async (asked, moves) => {
            await shelf.rekey(asked, moves);
        },
        empty: async (asked, ...stores) => {
            if (!cut) {
                cut = true;
                throw new Error('killed');
            }
            await shelf.empty(asked, ...stores);
        },
    };
}

async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

describe('fresh', () => {
    test('a fresh start takes the items of the keychain first, then empties every store the memory holds, declared or not, and says both', async () => {
        // Given - a memory with a row in a kept, a refilled and an undeclared store, and two items in the keychain
        const shelf = planted();
        const items = new Items(2);
        const memory = new Memory([kept, seen], shelf, items.forget);

        // When - it starts fresh
        const reset = await memory.reset(context, { fresh: 'true', record: '' });

        // Then - every store is emptied by name, the keychain's items are taken and said, and nothing is left
        expect(reset.emptied).toStrictEqual([
            'probe.kept',
            'probe.seen',
            'probe.undeclared',
            'keychain: sh.spwn.next',
        ]);
        expect([items.count, await shelf.all(context)]).toStrictEqual([0, []]);
    });

    test('a keychain that refuses to let the items go empties nothing, and says why', async () => {
        // Given - a memory and a keychain that refuses
        const shelf = planted();
        const items = new Items(2);
        items.refusing = true;
        const memory = new Memory([kept, seen], shelf, items.forget);

        // When - it starts fresh
        const refused = await code(
            async () => await memory.reset(context, { fresh: 'true', record: '' }),
        );

        // Then - it is refused, and every row is still there
        const rows = await shelf.all(context);
        expect([refused, rows.length]).toStrictEqual([keychainKept.code, 3]);
    });

    test("a kept keychain names the service the items are kept under, the program's own, and its words name no channel", async () => {
        // Given - a memory and a keychain that refuses
        const items = new Items(2);
        items.refusing = true;
        const memory = new Memory([kept, seen], planted(), items.forget);

        // When - it starts fresh
        const said = await memory
            .reset(context, { fresh: 'true', record: '' })
            .then(() => undefined)
            .catch((error: unknown) => failure(error));

        // Then - its subject is the program's service, and the repair sends the person to the items of that service
        expect([said?.mode.code, said?.subject]).toStrictEqual([keychainKept.code, keychain]);
        expect(keychainKept.repair).toContain(
            'the items under the service named above in Keychain Access',
        );
        expect(`${keychainKept.when} ${keychainKept.repair}`).not.toMatch(/sh\.spwn/u);
    });

    test('a computer with no keychain starts fresh with the memory alone, and says no keychain', async () => {
        // Given - a memory and no forgetting handed
        const shelf = planted();
        const memory = new Memory([kept, seen], shelf);

        // When - it starts fresh
        const reset = await memory.reset(context, { fresh: 'true', record: '' });

        // Then - every store is emptied, and no keychain is said
        const rows = await shelf.all(context);
        expect([reset.emptied, rows]).toStrictEqual([
            ['probe.kept', 'probe.seen', 'probe.undeclared'],
            [],
        ]);
    });

    test('a fresh start killed between the keychain and the memory is finished by the next run', async () => {
        // Given - a memory whose first emptying is cut, and two items in the keychain
        const shelf = planted();
        const items = new Items(2);
        const memory = new Memory([kept, seen], cutOnce(shelf), items.forget);

        // When - it starts fresh, is cut, and starts fresh again
        const first = await code(
            async () => await memory.reset(context, { fresh: 'true', record: '' }),
        );
        const between = await shelf.all(context);
        const counted = [items.count, between.length];
        const second = await memory.reset(context, { fresh: 'true', record: '' });

        // Then - the first left the items gone and the memory whole, the second emptied it and found no item left
        expect(first).toBe(halfFresh.code);
        expect(counted).toStrictEqual([0, 3]);
        expect(second.emptied).toStrictEqual(['probe.kept', 'probe.seen', 'probe.undeclared']);
        expect([items.asked, await shelf.all(context)]).toStrictEqual([2, []]);
    });

    test('a fresh start is refused, the keychain never asked, while a record says something is still to be taken back, and runs once it is', async () => {
        // Given - a memory whose store of last words owes one thing, and two items in the keychain
        const shelf = planted();
        const items = new Items(2);
        let owed: string | undefined = 'port 3000 is still shared';
        const lasting = [
            { owes: () => owed, reads: () => true, store: seen.name },
            { reads: () => true, store: kept.name },
        ];
        const memory = new Memory([kept, seen], shelf, items.forget, lasting);

        // When - it starts fresh, then again once nothing is owed
        const refused = await memory
            .reset(context, { fresh: 'true', record: '' })
            .then(() => undefined)
            .catch((error: unknown) => failure(error));
        const rows = await shelf.all(context);
        const between = [items.asked, items.count, rows.length];
        owed = undefined;
        await memory.reset(context, { fresh: 'true', record: '' });

        // Then - refused by what is owed with every row and item there, then everything is emptied
        expect([refused?.mode.code, refused?.subject]).toStrictEqual([
            unsettled.code,
            'port 3000 is still shared',
        ]);
        expect(between).toStrictEqual([0, 2, 3]);
        expect([items.count, await shelf.all(context)]).toStrictEqual([0, []]);
    });

    test('an ordinary reset leaves the last word on what stands, and says only what it emptied', async () => {
        // Given - a memory with a store of last words beside one filled again
        const shelf = planted();
        const again = declare('probe.again', refillable, described);
        shelf.plant(again.name, 'a', encoder.encode('again'));
        const memory = new Memory([kept, seen, again], shelf, undefined, [
            { reads: () => true, store: seen.name },
        ]);

        // When - it is reset
        const reset = await memory.reset(context, { fresh: '', record: '' });
        const left = await shelf.all(context);

        // Then - the last word is there, and only the other store is said and emptied
        expect(reset.emptied).toStrictEqual([again.name]);
        expect(left.map((row) => row.store)).toStrictEqual([
            kept.name,
            seen.name,
            'probe.undeclared',
        ]);
    });

    test('one record is dropped alone only when it is a last word that cannot be read, and never beside a fresh start', async () => {
        // Given - a memory with a store of last words, whose one row can be read at first
        const shelf = planted();
        let reads = true;
        const lasting = [{ reads: () => reads, store: seen.name }];
        const memory = new Memory([kept, seen], shelf, undefined, lasting);
        const dropping = async (record: string, fresh = ''): Promise<string> =>
            await code(async () => await memory.reset(context, { fresh, record }));

        // When - it is asked for while it can be read, then names no last word holds, then both, then itself
        const refused = [
            await dropping('probe.seen/a'),
            await dropping('probe.kept/a'),
            await dropping('probe.seen/b'),
            await dropping('probe.seen/a', 'true'),
        ];
        reads = false;
        const dropped = await dropping('probe.seen/a');
        const left = await shelf.all(context);

        // Then - each is refused and only the last one dropped its row
        expect(refused).toStrictEqual([
            readable.code,
            noRecord.code,
            noRecord.code,
            twoResets.code,
        ]);
        expect([dropped, left.map((row) => row.store)]).toStrictEqual([
            '',
            ['memory.aside', 'probe.kept', 'probe.undeclared'],
        ]);
        const [aside] = left;
        expect([aside?.key, Buffer.from(aside?.document ?? []).toString()]).toStrictEqual([
            'probe.seen/a',
            'probe.seen',
        ]);
    });

    test('the word of a fresh start says everything it takes, and that the disks and the preferences stay', () => {
        // Given - the two forms of a reset

        // When - each says what it takes
        const said = [
            emptiedBy({ fresh: '', record: '' }),
            emptiedBy({ fresh: 'true', record: '' }),
        ];

        // Then - the plain one takes what is filled again, the fresh one everything, the keychain's items included
        expect(said).toStrictEqual([
            'what the program remembers and fills again by itself',
            "everything Spwn remembers on this Mac, its pairings, its secrets' book and its machines' records included; the file each machine follows and what an apply brought, so no later apply takes it back; what it installed for your plugins, so it no longer removes it; the scopes and protections of your machines, which only you give again; and its items in the keychain under sh.spwn.next; the disks of your machines and your preferences stay",
        ]);
    });
});
