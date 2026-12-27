import { held } from './modes.ts';
import type { Move, Row } from './record.ts';

// invariant: a rekey is planned before any row is written: every row of every store named is offered to its move once,
// and a move that fails refuses the whole step. A row moved off its key leaves it, and a row that lands on a key a row
// left in place keeps, or that another moved row lands on too, refuses the whole step, `held`. A store is named once,
// as the one its rows are in or as the one they go into. The plan answers the rows to delete, then the rows to write,
// which an adapter applies in one step.
export function planned(
    moves: readonly Move[],
    list: (store: string) => readonly Row[],
): readonly [gone: Row[], written: Row[]] {
    const stores = new Set<string>();
    const gone: Row[] = [];
    const written: Row[] = [];
    for (const move of moves) {
        const to = move.into ?? move.store;
        const twice = [...new Set([move.store, to])].find((store) => stores.has(store));
        if (twice !== undefined) {
            throw new Error(`a rekey names the store ${twice} twice`);
        }
        stores.add(move.store).add(to);
        const away = to !== move.store;
        const left = new Set(away ? list(to).map((row) => row.key) : []);
        const landing = new Set<string>();
        const into: Row[] = [];
        for (const row of list(move.store)) {
            const [key, next, moved] = move.row(row.key, row.document.slice());
            if (!moved) {
                if (!away) {
                    left.add(row.key);
                }
                continue;
            }
            if (landing.has(key)) {
                throw held.of(`${to}/${key}`);
            }
            landing.add(key);
            if (away || key !== row.key) {
                gone.push({ document: new Uint8Array(), key: row.key, store: move.store });
            }
            into.push({ document: next, key, store: to });
        }
        const stays = into.find((row) => left.has(row.key));
        if (stays !== undefined) {
            throw held.of(`${to}/${stays.key}`);
        }
        written.push(...into);
    }
    return [gone, written];
}
