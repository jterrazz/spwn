import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { stepFailed, stillRequired, widens } from '../../contract/modes.ts';
import { needing, simulation, users, widened } from '../domain/simulation.ts';

async function asked(
    context: Context,
    machine: Machine,
    record: Install,
    words: readonly string[],
): Promise<string> {
    const ran = await machine.run(context, ...words).catch(() => undefined);
    if (ran?.exit !== 0) {
        throw stepFailed.of(
            `${record.plugin}: ${words.join(' ')} (exit ${String(ran?.exit ?? 0)})`,
        );
    }
    return ran.output;
}

// invariant: a removal never widens: what the manager's simulation would take besides the names refuses it first. A
// formula's removal asks Homebrew which formulae and casks the machine holds need it, and one that another needs is
// refused by their names before any step, its record kept: Homebrew would refuse the uninstall itself.
export async function simulated(
    context: Context,
    machine: Machine,
    record: Install,
    taken: readonly string[],
): Promise<void> {
    const simulating = simulation(record.way, taken);
    if (simulating.length > 0) {
        const wider = widened(await asked(context, machine, record, simulating), taken);
        if (wider.length > 0) {
            throw widens.of(`${record.plugin}: ${wider.join(', ')}`);
        }
    }
    const asking = users(record.way, taken);
    if (asking.length > 0) {
        const needed = needing(await asked(context, machine, record, asking));
        if (needed.length > 0) {
            throw stillRequired.of(
                `${record.plugin}: ${taken.join(', ')} is required by ${needed.join(', ')}, which the machine holds`,
            );
        }
    }
}
