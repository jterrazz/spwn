import { marshal } from '../../../../../kernel/call/json.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import { over } from '../../../composition.ts';
import type { Reach } from '../../../composition.ts';
import { opened } from '../__setup__/opened.ts';

const started = { pid: 0, since: '', socket: '' };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the creation of the first dev, which its delete forgets.
const firstDev = 'dev@20261130T000000Z';

// value: a keychain held in memory that keeps every item it is handed and opens it again.
function keychain(): {
    readonly add: (context: Context, item: string, value: Value) => Promise<'kept'>;
    readonly drop: (context: Context, item: string) => Promise<void>;
    readonly forget: (context: Context) => Promise<number>;
    readonly keep: (context: Context, item: string, value: Value) => Promise<void>;
    readonly open: (context: Context, item: string) => Promise<Value>;
} {
    const items = new Map<string, Uint8Array>();
    return {
        drop: async (_context, item) => {
            items.delete(item);
            await Promise.resolve();
        },
        forget: async () => await Promise.resolve(items.size),
        add: async (_context, item, value) => {
            items.set(item, value.reveal() ?? new Uint8Array());
            return await Promise.resolve('kept');
        },
        keep: async (_context, item, value) => {
            items.set(item, value.reveal() ?? new Uint8Array());
            await Promise.resolve();
        },
        open: async (_context, item) => await Promise.resolve(hold(item, encoder.encode('s3cr3t'))),
    };
}

// value: the engine over a space whose machines are the names a proof moves, refusing the next read of them once a
// proof asks it; its memory open, a secret `token` in its book, and a clear of a need this Mac read on dev.
async function engine(): Promise<{
    readonly grant: (to: string) => Promise<void>;
    readonly machines: string[];
    readonly made: Map<string, string>;
    readonly reach: Reach;
    readonly refuseNext: () => void;
}> {
    const machines = ['dev', 'lab'];
    const made = new Map<string, string>();
    const refusing = { next: false };
    const holder: { reach?: Reach } = {};
    const core = over(
        {
            keychain: keychain(),
            presence: { ask: async () => await Promise.resolve('accepted') },
            started,
        },
        {
            fleet: (handed) => {
                holder.reach = handed;
                return {
                    creation: async (_context, machine) =>
                        await Promise.resolve(
                            `${machine}@${made.get(machine) ?? '20261130T000000Z'}`,
                        ),
                    names: async () => {
                        if (refusing.next) {
                            refusing.next = false;
                            throw new Error('the machines could not be listed');
                        }
                        return await Promise.resolve([...machines]);
                    },
                };
            },
        },
    );
    const { calls } = await opened(core);
    const { reach } = holder;
    if (reach === undefined) {
        throw new TypeError('the space was handed no reach');
    }
    const context = background();
    for (const [store, key, document] of [
        [
            'vault.book',
            'book',
            '{"kind":"vault-book","secrets":[{"name":"token","kind":"token","added":"2026-11-30T00:00:00Z","granted":[]}]}',
        ],
        [
            'findings.cleared',
            'ddfd25f3',
            '{"kind":"clearance","says":"it is down","from":"This Mac","machine":"dev","check":"example.check"}',
        ],
    ] as const) {
        await reach.shelf.put(context, store, key, encoder.encode(document));
    }
    const granting = calls.find((one) => one.meta().name === 'vault.grant');
    return {
        grant: async (to) => {
            await granting?.invoke(given(context), marshal({ secret: 'token', to }));
        },
        machines,
        made,
        reach,
        refuseNext: () => {
            refusing.next = true;
        },
    };
}

// value: the words a delivery was refused in, or what it delivered.
async function delivered(reach: Reach, machine: string): Promise<string> {
    try {
        const value = await reach.deliver(background(), machine, 'token');
        return decoder.decode(value.reveal());
    } catch (error) {
        return (error instanceof Error ? error.message : String(error)).split(':')[0] ?? '';
    }
}

// value: the rows of the stores that name machines, each `<store>: <document>`.
async function named(reach: Reach): Promise<readonly string[]> {
    const rows = await reach.shelf.all(background());
    return rows
        .filter((row) => row.store === 'vault.book' || row.store === 'findings.cleared')
        .map((row) => `${row.store}: ${decoder.decode(row.document)}`);
}

// invariant: a machine deleted is forgotten by the engine as a delete asks it, and a machine made again under its id is
// delivered no secret of the first: the vault refuses it, as it refuses any machine it never granted (FORGET-NAMED-DOCS).
describe('forgotten', () => {
    test('a machine made again under the id of one deleted is refused the delivery of a secret the first was granted; lab is delivered it', async () => {
        // Given - the engine, token granted to dev and lab at this Mac, both delivered it
        const { grant, machines, reach } = await engine();
        await grant('dev');
        await grant('lab');
        const before = [await delivered(reach, 'dev'), await delivered(reach, 'lab')];

        // When - dev is deleted and forgotten, then a dev is made again under its id
        machines.splice(machines.indexOf('dev'), 1);
        const count = await reach.forget(background(), firstDev);
        machines.push('dev');
        const after = [await delivered(reach, 'dev'), await delivered(reach, 'lab')];

        // Then - the grant and the clear went; the new dev is refused, lab still delivered
        expect([before, count, after]).toStrictEqual([
            ['s3cr3t', 's3cr3t'],
            2,
            ['vault.not-granted', 's3cr3t'],
        ]);
    });

    test('a store that cannot be forgotten leaves every other forgotten: the vault first, then the needs, each tried whatever the other did', async () => {
        // Given - the engine, token granted to dev and lab, the first read of the machines under the forget refused
        const { grant, machines, reach, refuseNext } = await engine();
        await grant('dev');
        await grant('lab');

        // When - dev is deleted and forgotten
        machines.splice(machines.indexOf('dev'), 1);
        refuseNext();
        const thrown = await reach.forget(background(), firstDev).then(
            () => '',
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );

        // Then - the vault, tried first, was refused and named; the needs still lost dev's clear
        expect([thrown, await named(reach)]).toStrictEqual([
            'the machines could not be listed',
            [
                'vault.book: {"kind":"vault-book","secrets":[{"name":"token","kind":"token","added":"2026-11-30T00:00:00Z","granted":["dev@20261130T000000Z","lab@20261130T000000Z"]}]}',
            ],
        ]);
    });

    test('a machine made again under the id of one whose cleanup failed is refused through the engine, and lab is delivered', async () => {
        // Given - the engine, token granted to dev and lab, dev made again with nothing forgotten of the first
        const { grant, made, reach } = await engine();
        await grant('dev');
        await grant('lab');
        made.set('dev', '20261201T000000Z');

        // When - both are delivered
        const after = [await delivered(reach, 'dev'), await delivered(reach, 'lab')];

        // Then - the grant left in the book reaches the first dev alone
        expect(after).toStrictEqual(['vault.not-granted', 's3cr3t']);
    });
});
