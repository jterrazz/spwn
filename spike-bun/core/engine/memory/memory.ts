import { Database } from 'bun:sqlite';

import { bind, text } from '../../kernel/call.js';
import type { Declaration, Handler } from '../../kernel/call.js';
import { of } from '../../kernel/failure.js';
import type { Mode } from '../../kernel/failure.js';

export type Row = { store: string; key: string; document: string };

export type Dump = { rows: Row[] };

export type Reset = { emptied: string[] };

export const NoStore: Mode = {
    code: 'memory.no-store',
    repair: 'print the whole memory to read the name of each store',
    type: 'not-found',
    when: 'the memory keeps no store of that name',
};

export const Closed: Mode = {
    code: 'memory.closed',
    repair: 'open Spwn, then ask again',
    type: 'failed',
    when: 'the memory is not open: only the engine opens it, once it holds its folder',
};

export const Print: Declaration<Dump> = {
    errors: [NoStore, Closed],
    example: 'memory dump --store machine.machines',
    inputs: [{ help: 'the one store to print', name: 'store' }],
    name: 'memory.dump',
    summary: 'Print what the program remembers, as sorted text: every document of every store.',
};

export const Empty: Declaration<Reset> = {
    confirm: () => 'what the program remembers and fills again by itself',
    errors: [Closed],
    example: 'reset --confirm reset',
    inputs: [],
    name: 'memory.reset',
    summary:
        'Empty what the program can fill again by itself, and nothing only the owner can redo.',
    word: 'reset',
};

// value: a store the memory keeps, and whether the program fills it again by itself, so a reset may empty it.
export type Store = { readonly name: string; readonly refilled: boolean };

export type Shelf = {
    close: () => void;
    dump: (store: string) => Row[];
    empty: (stores: readonly string[]) => void;
    put: (store: string, key: string, document: string) => void;
};

// invariant: the memory is one database file, one table of rows, in the folder the engine holds.
export function open(file: string): Shelf {
    const db = new Database(file, { create: true, strict: true });
    db.run('PRAGMA journal_mode = WAL');
    db.run(
        'CREATE TABLE IF NOT EXISTS rows (store TEXT NOT NULL, key TEXT NOT NULL, document TEXT NOT NULL, PRIMARY KEY (store, key))',
    );
    const listed = db.query<Row, [string, string]>(
        "SELECT store, key, document FROM rows WHERE ?1 = '' OR store = ?2 ORDER BY store, key",
    );
    const kept = db.query<never, [string, string, string]>(
        'INSERT OR REPLACE INTO rows (store, key, document) VALUES (?1, ?2, ?3)',
    );
    const emptied = db.query<never, [string]>('DELETE FROM rows WHERE store = ?1');
    return {
        close: (): void => {
            db.close();
        },
        dump: (store: string): Row[] => listed.all(store, store),
        empty: db.transaction((stores: readonly string[]): void => {
            for (const name of stores) {
                emptied.run(name);
            }
        }),
        put: (store: string, key: string, document: string): void => {
            kept.run(store, key, document);
        },
    };
}

// invariant: a store no brick declared is refused, and a reset empties every store the program fills again by
// itself, and no other. A program that holds no open memory, the command line among them, answers `Closed`.
export function calls(shelf: Shelf | undefined, stores: readonly Store[]): Handler[] {
    const held = (): Shelf => {
        if (shelf === undefined) {
            throw of(Closed, '');
        }
        return shelf;
    };
    return [
        bind(Print, (_asked, input): Dump => {
            const store = text(input, 'store');
            if (store !== '' && !stores.some((one) => one.name === store)) {
                throw of(NoStore, store);
            }
            return { rows: held().dump(store) };
        }),
        bind(Empty, (): Reset => {
            const refilled = stores.filter((store) => store.refilled).map((store) => store.name);
            held().empty(refilled);
            return { emptied: refilled };
        }),
    ];
}
