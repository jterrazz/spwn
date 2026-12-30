import type { Machine } from '../../../../extension/machine.ts';
import type { Declared, Library, Records, Root } from './gateway/gateway.ts';
import type { Waiting } from './system.ts';

// value: what the brick is handed: the Library, the records, the port of root of each machine, the guard that says
// whether a program reaches root by itself, the confinement a script that is no admin step runs under on a Mac, the
// kernel's wait a probe of a machine's system is timed by, and what the file a machine follows declares under a key.
export type Handed = {
    readonly library: Library;
    readonly records: Records;
    readonly root: Root | undefined;
    readonly escalates: ((program: string) => boolean) | undefined;
    readonly confine: ((argv: readonly string[]) => readonly string[]) | undefined;
    readonly wait: Waiting;
    readonly declared?: Declared | undefined;
};

// invariant: plans read the inventory. Only execution may change it or ask the plugin root provider for approval.
export type PlanSources = Pick<Handed, 'declared' | 'library' | 'wait'> & {
    readonly records: Pick<Records, 'of'>;
};

export type At<Ports> = { readonly handed: Ports; readonly machine: Machine };

export type Planning = At<PlanSources>;
export type Inventory = At<Pick<PlanSources, 'records'>>;
export type Recording = At<Pick<Handed, 'records'>>;
export type Guards = Pick<Handed, 'confine' | 'escalates' | 'wait'>;
