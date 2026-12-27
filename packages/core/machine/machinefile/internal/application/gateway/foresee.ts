import type { Machine, Traits } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Mark } from '../../../../../kernel/secret/mark.ts';
import type { Unknown } from '../../../contract/preview.ts';

// value: what a preview is read with beside the files and the keys: a guest that does not exist yet, of the traits
// given, and the reads of it only the guest could answer; the version its managers answer, which the words of a step
// hold until the real one is known; the system of an image this Mac knows by its name, empty for one it does not; the creation of a machine, which tells it from any other of its name; what a machine says it
// is, asked of it when it was not read since it started; the mark of an input; and the hour.
export type Foresee = {
    readonly blank: (facts: Traits) => {
        readonly machine: Machine;
        readonly unanswered: () => readonly Pick<Unknown, 'kind' | 'says'>[];
    };
    readonly known: (context: Context, image: string) => Promise<string>;
    readonly creation: (context: Context, machine: string) => Promise<string>;
    readonly now: () => Date;
    readonly mark: Mark;
    readonly told: (context: Context, machine: string) => Promise<Traits>;
    readonly unchosen: string;
};
