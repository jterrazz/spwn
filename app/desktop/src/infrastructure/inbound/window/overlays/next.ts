import type {
    Call,
    LibraryEntry,
    Machine,
    MachineMachinefile,
} from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { checkNamed } from '../../../../application/fleet/said.ts';
import { awaiting } from '../../../../application/fleet/stage.ts';
import type { Setup } from '../../../../application/fleet/stage.ts';

export const matching = (file: MachineMachinefile | undefined): boolean =>
    file !== undefined && servedOf(file.matches) === true;

export const installed = 'Installed · Checks remain';

export const applying = (id: string): Call => ({
    name: 'machinefile.apply',
    inputs: { machines: [id] },
});
export const checking = (id: string): Call => ({ name: 'checks.run', inputs: { machine: id } });

export function nextStep(
    machine: Machine,
    file: MachineMachinefile | undefined,
    setup?: Setup,
): { readonly label: string; readonly call?: Call } {
    const { id, power } = machine;
    if (power === 'stopped') {
        return {
            label: 'Stopped · Start to continue setup',
            call: { name: 'machines.start', inputs: { name: id } },
        };
    }
    if (file?.follows === false) {
        return { label: 'Choose a Machinefile' };
    }
    if (setup?.check === true || file?.plan?.steps.length === 0 || matching(file)) {
        return {
            label: installed,
            call: checking(id),
        };
    }
    return {
        label: awaiting,
        call: applying(id),
    };
}

// value: what else needs its owner: one check by the name the page of checks gives it, several by their count. A look
// value: that names none is said without a name.
export function needing(names: readonly string[], library: readonly LibraryEntry[]): string {
    const [name = 'Another check'] = names;
    if (names.length > 1) {
        return `${String(names.length)} checks need a look.`;
    }
    return `${checkNamed(name, library)} needs a look.`;
}
