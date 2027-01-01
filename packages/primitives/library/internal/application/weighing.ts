import type { Context } from '@spwn/core/kernel/confirmation/context';

import { faultFirst, rightsMoved, rightsUnknown, valueRefused } from '../../contract/changing.ts';
import { invalid } from '../../contract/modes.ts';
import { documentOf, judged } from '../domain/layout.ts';
import type { Name } from '../domain/name.ts';
import type { Sources, Verdict } from './gateway/gateways.ts';
import { partings } from './parting.ts';
import { found, proposing } from './reading.ts';
import type { Found } from './reading.ts';
import type { Touched } from './touching.ts';

export async function verdictOf(
    sources: Sources,
    context: Context,
    name: string,
): Promise<Verdict> {
    if (sources.judge === undefined) {
        throw valueRefused.of(`${name}: nothing here can read it as a plan does`);
    }
    return await sources.judge(context, name);
}

// value: a change as it is weighed: the file as it was read, the text it takes, the Machinefiles it touches, whether it
// changes the parent, and the names it drops when it does nothing else.
type Change = Pick<Touched, 'files'> & {
    readonly data: Uint8Array;
    readonly dropped: readonly Name[];
    readonly extending: boolean;
    readonly file: Found;
};

type Weighed = { readonly after: Verdict; readonly before: Verdict };

// value: the keys a change of parent never moves in silence: what the machine may ask of Spwn, and its protection.
const rights = ['spwn', 'protected'];

function parentIn(raw: Uint8Array): string {
    const parents = [documentOf(raw).get('extends') ?? 'the file alone'].flat();
    return parents.filter((one) => typeof one === 'string').join(', ');
}

// invariant: a change of parent leaves what each touched machine may ask of Spwn, and its protection, as they were. What
// they were under a parent nobody can read is said to be unknown, with what they become, for the person to decide.
function keepsRights(
    name: string,
    { after, before }: Weighed,
    { data, file }: Pick<Change, 'data' | 'file'>,
): readonly string[] {
    if (before.unread !== undefined) {
        const now = rights.map((key) => {
            const is = after.given?.get(key);
            return `\`${key}\` ${is === undefined ? 'is not set' : `is ${is.document}, from ${is.file}`}`;
        });
        return [`${name}: ${before.unread}. From now on ${now.join(', and ')}`];
    }
    for (const key of rights) {
        const [was, is] = [before.given?.get(key), after.given?.get(key)];
        if (was?.document !== is?.document) {
            throw rightsMoved.of(
                `${name}: \`${key}\` would no longer be what ${was?.file ?? parentIn(file.raw)} gives, but what ${is?.file ?? parentIn(data)} gives`,
            );
        }
    }
    return [];
}

// invariant: a fault the file holds already may hide the one the change brings, so the file is changed only when it
// holds none once changed.
function sound({ data, file }: Pick<Change, 'data' | 'file'>): void {
    const { kind } = file.entry;
    const had = judged(kind, file.raw).faults;
    const { faults } = judged(kind, data);
    const wrong = faults.find((says) => !had.includes(says));
    if (wrong !== undefined) {
        throw invalid.of(`${file.name.toString()}: ${wrong}`);
    }
    const [kept] = faults;
    if (kept !== undefined) {
        throw faultFirst.of(`${file.name.toString()}: ${kept}`);
    }
}

export function wordsOf(refusal: string): ReadonlySet<string> {
    return new Set(refusal.split(/[^\w@/.-]+/u).map((one) => one.replace(/\.+$/u, '')));
}

// value: the file that gives the key a refusal is about, a parent as often as the file itself: the one that gave it before
// the change, since a list copied with its fault is repaired where it came from, or after it when the parent is another
// or when the change brought a fault about nothing that list held. A fault inside a pack names no pack, so one that was
// hidden in a pack of the parent is not told from one the change brought: both files are named.
function holderOf(
    { after, before }: Weighed,
    refusal: string,
    extending: boolean,
): string | undefined {
    const key = refusal.split(':', 1)[0] ?? '';
    const isListed = ({ given }: Verdict): boolean =>
        [...wordsOf(refusal)].some((one) =>
            [one, one.replace(/^@[^/]+\//u, '')].some(
                (word) => given?.get(key)?.document.includes(`"${word}"`) === true,
            ),
        );
    const isNew = extending || (!before.refused.includes(refusal) && !isListed(before));
    const verdicts = isNew ? [after, before] : [before, after];
    const holders = new Set(
        verdicts.map(({ given }) => given?.get(key)?.file).filter((one) => one !== undefined),
    );
    const isUnsure = key === 'packs' && isNew && !extending && !isListed(after);
    return isUnsure ? [...holders].join(' or ') || undefined : [...holders][0];
}

// value: whether a refusal is about one of the pieces dropped.
function isAbout(refusal: string, dropped: readonly Name[]): boolean {
    const words = wordsOf(refusal);
    return dropped.some((one) => words.has(one.toString()) || words.has(one.base));
}

// value: whether a name dropped is one the Library cannot give, a fault of every file that lists it.
async function isMissing(sources: Sources, context: Context, name: Name): Promise<boolean> {
    try {
        await found(sources, context, name.toString());
        return false;
    } catch {
        return true;
    }
}

// value: the fault a Machinefile still holds once changed, none when it holds none. A file is judged up to its first
// fault, so one that shows once another is gone was there before: a change that only drops may leave it, since that is
// how one repairs a file, unless it is about what was dropped.
function faultLeft(
    name: string,
    { after, before }: Weighed,
    change: Pick<Change, 'dropped' | 'extending' | 'file'> & { readonly mends: boolean },
): string | undefined {
    const { dropped, extending, file, mends } = change;
    const repairs = mends || before.refused.some((says) => !after.refused.includes(says));
    const brought = after.refused.find((says) => !before.refused.includes(says));
    const left = brought ?? after.refused[0];
    if (left === undefined) {
        return undefined;
    }
    const only = dropped.length > 0 && !after.refused.some((says) => isAbout(says, dropped));
    if (repairs && only) {
        return left;
    }
    if (brought !== undefined && !repairs) {
        throw valueRefused.of(`${name}: ${brought}`);
    }
    if (repairs || name === file.name.toString()) {
        throw faultFirst.of(`${holderOf({ after, before }, left, extending) ?? name}: ${left}`);
    }
    return left;
}

// value: what a change that may be written leaves to say: the Machinefiles whose fault stays, the fault the file itself
// keeps, those whose rights before it nobody can read, and what the file took from its old parent and takes no more.
export type Weight = {
    readonly faulty: readonly string[];
    readonly parted: readonly string[];
    readonly still: readonly string[];
    readonly unknown: readonly string[];
};

// invariant: a change that gives the file, or a Machinefile that reaches it, a fault it did not have is refused before
// anything is written, in the words of whoever refuses it. Of one that held a fault already nobody can say whether the
// change suits it.
export async function weighed(sources: Sources, context: Context, change: Change): Promise<Weight> {
    const { data, extending, file, files } = change;
    sound(change);
    const proposed = proposing(context, file.name, data);
    const [faulty, parted, still, unknown]: [string[], string[], string[], string[]] = [
        [],
        [],
        [],
        [],
    ];
    const gone = await Promise.all(
        change.dropped.map(async (one) => await isMissing(sources, context, one)),
    );
    const mends = gone.includes(true);
    for (const one of files) {
        const isFile = one === file.name.toString();
        const before = await verdictOf(sources, context, one);
        const after = await verdictOf(sources, proposed, one);
        if (extending && isFile && after.unread !== undefined) {
            throw rightsUnknown.of(`${one}: ${after.unread}`);
        }
        const left = faultLeft(one, { after, before }, { ...change, mends });
        if (left !== undefined) {
            (isFile ? still : faulty).push(isFile ? left : one);
        }
        if (extending && after.unread === undefined) {
            unknown.push(...keepsRights(one, { after, before }, change));
        }
        if (extending && isFile) {
            parted.push(...partings(one, { after, before }));
        }
    }
    return { faulty, parted, still, unknown };
}
