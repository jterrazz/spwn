import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Imported } from '../../contract/imported.ts';
import type { ImportInput } from '../../contract/inputs.ts';
import { dumpUnread, libraryUnread } from '../../contract/modes.ts';
import { draftOf, sorted, toSortOf } from '../domain/drafted.ts';
import type { Held } from '../domain/drafted.ts';
import type { System } from '../domain/method.ts';
import { providers } from '../domain/providers/registry.ts';
import { inC } from '../domain/spoken.ts';
import type { PlanSources } from './access.ts';
import type { Drafts } from './gateway/gateway.ts';
import { allOf } from './managed.ts';
import { systemOf } from './system.ts';

// value: the two files an import writes, by their names: the draft Machinefile, and the list to sort.
export const draftFile = 'machinefile.yaml';
export const toSortFile = 'to-sort.yaml';

// value: what the managers of a machine said: the keys of those that answered, of those it lacks, and what they hold.
type Read = {
    readonly managers: readonly string[];
    readonly absent: readonly string[];
    readonly held: readonly Held[];
};

// invariant: every manager this build compiles that says what it holds (`dump`) and runs on the machine's system is
// asked, in the registry's order, as the user and by its reading words alone: first whether the machine holds it
// (`detect`), then what it holds. One the machine lacks is set apart and asked nothing more. One it holds whose answer
// is not an exit of 0 refuses the whole import, with the words it was asked by, before anything is written: a part of
// a machine is never drafted as the whole of it.
async function dumped(context: Context, machine: Machine, system: System): Promise<Read> {
    const managers: string[] = [];
    const absent: string[] = [];
    const held: Held[] = [];
    for (const provider of providers.values()) {
        const { dump, key, runs } = provider;
        const fitting =
            runs.os.some((os) => os === system.os) &&
            (runs.family === undefined || system.families.includes(runs.family));
        if (dump === undefined || !fitting) {
            continue;
        }
        const found = await machine.run(context, ...provider.detect).catch(() => undefined);
        if (found?.exit !== 0) {
            if (system.ways.includes(key) && provider.detect[0] === 'brew') {
                throw dumpUnread.of(`${key}: ${provider.detect.join(' ')}`);
            }
            absent.push(key);
            continue;
        }
        const ran = await machine.run(context, ...inC(dump.asks)).catch((error: unknown) => {
            throw dumpUnread.because(`${key}: ${dump.asks.join(' ')}`, error);
        });
        if (ran.exit !== 0) {
            throw dumpUnread.of(`${key}: ${dump.asks.join(' ')} (exit ${String(ran.exit)})`);
        }
        managers.push(key);
        held.push(...dump.holds(ran.output).map((one) => ({ ...one, manager: key })));
    }
    return { absent, held, managers };
}

// invariant: an import judges its folder before it reads the machine, reads the machine and the Library, and writes
// last: the draft and the list to sort, in the folder named and nowhere else. It asks no root, runs no step, writes no
// record and reads no record: what Spwn installed and what the owner installed by hand are the machine as it is, alike.
// A plugin of the Library that cannot be read is not among those the machine is matched against; a Library whose
// plugins cannot be listed refuses the import before anything is written.
export async function importing(
    context: Context,
    given: { readonly handed: Pick<PlanSources, 'library' | 'wait'>; readonly drafts: Drafts },
    machine: Machine,
    input: ImportInput,
): Promise<Imported> {
    const folder = given.drafts.placed(input.folder);
    const system = await systemOf(context, machine, given.handed.wait);
    const read = await dumped(context, machine, system);
    const library = await allOf(context, given.handed.library).catch((error: unknown) => {
        throw libraryUnread.because(machine.name(), error);
    });
    const { known, unsorted } = sorted(read.held, library.read, system);
    await given.drafts.write(
        context,
        input.folder,
        new Map([
            [draftFile, draftOf(known)],
            [toSortFile, toSortOf(unsorted)],
        ]),
    );
    return {
        absent: read.absent,
        files: [`${folder}/${draftFile}`, `${folder}/${toSortFile}`],
        folder,
        machine: machine.name(),
        managers: read.managers,
        plugins: known.map((one) => ({ ...one, packages: [...one.packages] })),
        unsorted: unsorted.map((one) => ({
            manager: one.manager,
            package: one.name,
            ...(one.version === undefined ? {} : { version: one.version }),
        })),
    };
}
