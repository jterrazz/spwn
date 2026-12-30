import type { AsRoot } from '../../../../extension/key.ts';
import type { Changed, Install } from '../../contract/documents.ts';
import type { At, Handed } from './access.ts';
import type { LeftCopy } from './plan.ts';

// invariant: a step receives the approved operation. The plugin root provider stays with the runner.
export type Execution = At<Pick<Handed, 'confine' | 'records'>> & {
    readonly mac: boolean;
    readonly root: AsRoot;
    // value: for an update alone, the copies its plan left.
    readonly update?: readonly LeftCopy[] | undefined;
};

// value: what a plan's steps did: the steps that ran, what each answered, the failure that stopped them, whether it is a
// guard of an admin step killed, after which nothing is read again, each act that ran to its end, as it ran, and the
// copies an update left, those its plan left first.
export type Carried = {
    readonly changed: Changed;
    readonly outputs: readonly string[];
    readonly failed: Error | undefined;
    readonly unsupervised: boolean;
    readonly records: readonly Install[];
    readonly left: readonly LeftCopy[];
};
