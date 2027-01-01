import type { Runner } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { list } from '../../../contract/machines.ts';
import type { Doors } from '../../application/doors.ts';
import { Upholding } from '../../application/upholding.ts';
import type { Asked, Upholds } from '../../application/upholds.ts';
import type { Word } from '../../domain/upheld.ts';
import { groundOf } from './ground.ts';
import type { Host } from './host.ts';
import { looking } from './lookup.ts';
import { building, creationIn, unread, written } from './record.ts';
import type { Record } from './record.ts';
import { trustedOn } from './trusted.ts';

// value: what keeps the journal's lines, and the programs that say this Mac's power and memory, for the machines kept
// running; with no programs none can be read, and none is started.
export type Reads = {
    readonly journal?: undefined | { readonly keep: NonNullable<Upholds['journal']> };
    readonly mac?: Runner | undefined;
};

// value: the machines made whole and what their owner last asked of each; a build guest is nobody's to ask.
async function askedIn(context: Context, book: Book<Record>): Promise<readonly Asked[]> {
    const [rows] = await book.list(context);
    return rows
        .map((row) => row.document)
        .filter((one) => !building(one) && one.system !== unread && (one.operation ?? '') === '')
        .map((one) => ({ creation: creationIn(one), id: one.id, name: one.name, word: one.word }));
}

// invariant: the word changes that field of the record alone, a word already kept writes nothing, and a machine with
// no record keeps none.
async function say(context: Context, book: Book<Record>, id: string, word: Word): Promise<void> {
    const [before, found] = await book.get(context, id);
    if (!found || before?.word === word) {
        return;
    }
    await book.amend(context, id, (kept) => {
        if (kept === undefined) {
            throw new Error(`${id} is gone`);
        }
        return written({ ...kept, word });
    });
}

// value: what keeps the machines of this host running: their records, what runs them read anew each time, and what this
// Mac says of itself; with no programs nothing of it is read, so nothing is started.
export function upholdingOn(host: Host, given: Pick<Upholds, 'start' | 'warn'> & Reads): Upholding {
    const { journal, mac, start, warn } = given;
    return new Upholding({
        asked: async (context) => await askedIn(context, host.book),
        clock: host.clock,
        ground: mac === undefined ? async () => await Promise.resolve({}) : groundOf(mac),
        journal:
            journal &&
            (async (...line) => {
                await journal.keep(...line);
            }),
        machines: async (context) => await host.machines(looking(context, false)),
        say: async (context, id, word) => {
            await say(context, host.book, id, word);
        },
        sized: async (context, id) => {
            const size = await host.sized(context, id);
            return size.memory;
        },
        start,
        warn,
    });
}

// value: what the engine asks of the machines as a whole: one look at them shared by a reading, what a call finds its machine
// in, the owner's ssh files written again or taken back, the host keys pinned, the machines kept running, every watch of
// them woken, whether Spwn starts or stops one now, what tells the list of them that a guest changed outside Spwn, and what
// begins to answer at the door of each.
export function enginesOf(host: Host, upholding: Upholding, doors: Doors) {
    return {
        doors: doors.begin,
        folders: new Map([[list.name, host.changes.outside]]),
        looking,
        moving: (machine: string) => host.moves.has(machine),
        naming: host.changes.looks.naming,
        pinned: host.pinnedKey.bind(host),
        proved: trustedOn(host).proved,
        spell: host.spell.bind(host),
        unled: host.unled.bind(host),
        upholding,
        wake: host.changes.wake,
    };
}
