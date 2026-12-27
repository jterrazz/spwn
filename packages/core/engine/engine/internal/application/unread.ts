import { program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Memory } from '../../../memory/composition.ts';
import type { Finding } from '../../contract/life.ts';
import { sentence } from './sentence.ts';

// value: the records of the memory that cannot be read, each with what takes it out of the way.
export type Damaged = Memory['damaged'];

type Unread = Awaited<ReturnType<Damaged>>[number];

// value: a record as one word of a shell, whatever its key holds.
function word(record: string): string {
    return `'${record.replaceAll("'", String.raw`'\''`)}'`;
}

function repairOf({ instead, record, way }: Unread): string {
    const cut = record.indexOf('/');
    const ways: Readonly<Record<Unread['way'], string>> = {
        aside: `run \`${program} memory reset --record ${word(record)} --plan\` to read what is lost with it, then the same with \`--confirm reset\`, which sets that one aside as it is and touches no other`,
        instead: `run ${instead ?? ''}`,
        none: `report it: no command sets that one aside. \`${program} memory dump --store ${record.slice(0, cut)}\` prints it`,
        refilled: `run \`${program} memory reset --confirm reset\`: it empties what Spwn fills again by itself, that record included, and nothing else`,
    };
    return ways[way];
}

// invariant: a record that cannot be read is named and never quoted, with what still works and what to do, and is left
// as it is.
export async function unreadIn(
    context: Context,
    damaged: Damaged | undefined,
): Promise<readonly Finding[]> {
    try {
        const all = (await damaged?.(context)) ?? [];
        return all.map((one) => ({
            check: 'records',
            says: `one record of the memory cannot be read: ${one.record}. Only what needs that record is refused, and every other record is read as before`,
            repair: repairOf(one),
        }));
    } catch (error) {
        return [
            {
                check: 'records',
                says: `the records of the memory could not be read: ${sentence(error)}`,
                repair: 'run doctor again',
            },
        ];
    }
}
