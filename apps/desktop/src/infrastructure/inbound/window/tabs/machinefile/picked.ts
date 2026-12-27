import type {
    Call,
    MachineChecks,
    MachineMachinefile,
} from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { Served } from '../../../../../application/fleet/read.ts';

/** What the owner chose for one machine's programs that differ: `false` keeps one; any other is applied. */
export type Chosen = Readonly<Record<string, boolean>>;

/** The programs among `names` that are applied: every one the owner did not keep. */
export function appliedOf(names: readonly string[], chosen: Chosen): readonly string[] {
    return names.filter((name) => chosen[name] !== false);
}

// value: the programs that differ on a place, and those of them the Machinefile tab's picks apply.
export type Differ = { readonly applied: readonly string[]; readonly count: number };

// value: the programs that differ on a place, as its checks say: each failing program is one change, applied unless
// value: the owner kept it on the Machinefile tab.
export function differOf(
    health: Served<readonly MachineChecks[]> | undefined,
    id: string,
    chosen: Chosen,
): Differ {
    if (health === undefined || isUnserved(health)) {
        return { applied: [], count: 0 };
    }
    const names = (health.find((one) => one.machine === id)?.checks ?? [])
        .filter((one) => one.area === 'Programs' && one.state === 'fail')
        .map((one) => one.name);
    return { applied: appliedOf(names, chosen), count: names.length };
}

// value: what an engine's own plan changes on a place: one change a step, none while no plan stands.
export function plannedOf(file: MachineMachinefile | undefined): Differ {
    const steps = file?.plan?.steps ?? [];
    return { applied: steps, count: steps.length };
}

/** The apply of a place's Machinefile, naming the programs it applies when the owner kept some (`--only`). */
export function applyCallOf(machine: string, differ: Differ): Call {
    const { applied, count } = differ;
    const only = applied.length > 0 && applied.length < count;
    return {
        inputs: {
            machines: [machine],
            ...(only ? { only: applied.map((one) => one.toLowerCase()) } : {}),
        },
        name: 'machinefile.apply',
    };
}
