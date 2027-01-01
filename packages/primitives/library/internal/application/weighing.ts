import type { Context } from '@spwn/core/kernel/confirmation/context';

import { faultFirst, rightsMoved, valueRefused } from '../../contract/changing.ts';
import { invalid } from '../../contract/modes.ts';
import { documentOf, judged } from '../domain/layout.ts';
import type { Sources, Verdict } from './gateway/gateways.ts';
import { proposing } from './reading.ts';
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

// value: a change as it is weighed: the file as it was read, the text it takes, the Machinefiles it touches, and
// whether it changes the parent.
type Change = Pick<Touched, 'files'> & {
    readonly data: Uint8Array;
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
// cannot be read before is not known to be the same after.
function keepsRights(
    name: string,
    { after, before }: Weighed,
    { data, file }: Pick<Change, 'data' | 'file'>,
): void {
    if (before.unread !== undefined) {
        throw rightsMoved.of(
            `${name}: what ${parentIn(file.raw)} gives cannot be read, to hold it against ${parentIn(data)}: ${before.unread}`,
        );
    }
    for (const key of rights) {
        const [was, is] = [before.given?.get(key), after.given?.get(key)];
        if (was?.document !== is?.document) {
            throw rightsMoved.of(
                `${name}: \`${key}\` would no longer be what ${was?.file ?? parentIn(file.raw)} gives, but what ${is?.file ?? parentIn(data)} gives`,
            );
        }
    }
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

// value: the file that gives the key a refusal is about, a parent as often as the file itself.
function holderOf({ given }: Verdict, refusal: string): string | undefined {
    return given?.get(refusal.split(':', 1)[0] ?? '')?.file;
}

// invariant: a change that gives the file, or a Machinefile that reaches it, a fault it did not have is refused before
// anything is written, in the words of whoever refuses it. What comes back is the other Machinefiles that held a fault
// already, of which nobody can say whether the change suits them.
export async function weighed(
    sources: Sources,
    context: Context,
    change: Change,
): Promise<readonly string[]> {
    const { data, extending, file, files } = change;
    sound(change);
    const proposed = proposing(context, file.name, data);
    const faulty: string[] = [];
    for (const one of files) {
        const before = await verdictOf(sources, context, one);
        const after = await verdictOf(sources, proposed, one);
        const refusal = after.refused.find((says) => !before.refused.includes(says));
        if (refusal !== undefined) {
            throw valueRefused.of(`${one}: ${refusal}`);
        }
        const [kept] = after.refused;
        if (kept !== undefined && one === file.name.toString()) {
            throw faultFirst.of(`${holderOf(before, kept) ?? one}: ${kept}`);
        }
        if (extending) {
            keepsRights(one, { after, before }, change);
        }
        faulty.push(...(kept === undefined ? [] : [one]));
    }
    return faulty;
}
