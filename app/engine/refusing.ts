import type { Refused } from '@spwn/core/engine/engine/contract/status';
import type { System } from '@spwn/core/engine/system/contract';
import { lock as lockName } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';

// value: the most bytes the mark of the lock is read at, as the app reads it.
const most = 65_536;

// value: a text of an object read from a file, empty when it is none.
function textOf(held: unknown, key: string): string {
    const found: unknown =
        typeof held === 'object' && held !== null ? Reflect.get(held, key) : undefined;
    return typeof found === 'string' ? found : '';
}

// value: the refusal a mark of the lock tells, on its first line: what happened with its subject, and its repair; none
// for a pid, a blank mark, or words that are not one whole refusal.
export function refusalOf(mark: string): Refused | undefined {
    const [first = ''] = mark.split('\n');
    let read: unknown;
    try {
        read = JSON.parse(first);
    } catch {
        return undefined;
    }
    const told: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'refused') : undefined;
    const [when, subject, repair] = ['when', 'subject', 'repair'].map((key) => textOf(told, key));
    return when === undefined || when === '' || repair === undefined || repair === ''
        ? undefined
        : { repair, says: [when, subject].filter((one) => one !== '').join(': ') };
}

// invariant: the refusal of the last start is read from the mark its engine left in the lock (`refusedIn`), in the
// folder of the program's own state alone, from a plain file there and through no link, and nothing is made or locked
// to read it: a start that comes meanwhile is never refused for it. The next engine that takes the lock blanks the
// mark, so what is read is always the last start's. What cannot be read tells no refusal.
export async function refusedLast(
    context: Context,
    at: {
        readonly home: string;
        readonly state: string;
        readonly system: Pick<System, 'standing'>;
    },
): Promise<Refused | undefined> {
    if (at.state === '') {
        return undefined;
    }
    const standing = await at.system.standing(at.state, at.home);
    if (standing === undefined || 'refused' in standing) {
        return undefined;
    }
    try {
        const files = await standing.local.files(at.state);
        const { bytes } = await files.read(context, lockName, most);
        return refusalOf(new TextDecoder().decode(bytes));
    } catch {
        return undefined;
    }
}
