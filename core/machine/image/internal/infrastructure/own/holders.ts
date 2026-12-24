import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { pinned } from '../../../../hypervisor/contract/pinned.ts';
import type { Made } from '../../application/made.ts';
import { fetched } from '../../domain/image.ts';
import { folded } from './found.ts';

// value: the names of the machines that may share the disk of an image fetched: undefined when none may, and empty when
// one may and nobody can say which.
export type Holding = (source: string) => readonly string[] | undefined;

function repositoryOf(source: string): string {
    return source.split('@')[0] ?? source;
}

// invariant: a record names an image, never the copy that name held when the machine was made, so a machine may share
// every copy its image may have come from.
function mayShare(machine: Made, source: string): boolean {
    if (pinned(machine.image)) {
        return machine.image === source;
    }
    const known = fetched.find((one) => one.name === machine.image);
    if (known !== undefined) {
        return repositoryOf(known.source) === repositoryOf(source);
    }
    const from = fetched.find((one) => repositoryOf(one.source) === repositoryOf(source));
    return machine.system !== 'linux' || from === undefined || from.system === 'linux';
}

// value: who may share each image fetched, among the machines of this Spwn, and among the guests beside them, which no
// record names: another Spwn or a person made those, from an image nobody can tell.
// invariant: machines that cannot be read may each share it.
export async function holdersOf(
    context: Context,
    machines: ((context: Context) => Promise<readonly Made[]>) | undefined,
    beside: { readonly guests: readonly string[]; readonly named: readonly string[] },
): Promise<Holding> {
    const made = await machines?.(context).catch(() => undefined);
    if (made === undefined) {
        return () => [];
    }
    const named = new Set(
        [...beside.named, ...made.flatMap(({ id, name }) => [name, id ?? name])].map(folded),
    );
    const strangers = beside.guests.filter((name) => !named.has(folded(name)));
    return (source) => {
        const sharing = made.filter((one) => mayShare(one, source)).map((one) => one.name);
        const all = [...sharing, ...strangers].toSorted();
        return all.length === 0 ? undefined : all;
    };
}
