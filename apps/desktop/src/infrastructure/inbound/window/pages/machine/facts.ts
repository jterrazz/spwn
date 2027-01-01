import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { StateWord as Word } from '../../../../../application/fleet/rules.ts';
import { day, hm } from '../../../../../application/fleet/said.ts';
import { usePage, useRead } from '../../shell/context.tsx';
import { madeAt } from '../../tabs/overview/did.ts';
import { valueOf } from './acting.ts';
import { factsOf, makerFact } from './machine.ts';
import type { Fact, Seat } from './machine.ts';

// value: the facts under the name, one each, and who made it with when, while the Journal keeps it.
export function useFacts(
    seat: Seat,
    state: Word,
    library: readonly LibraryEntry[],
): readonly Fact[] {
    const { fleet } = usePage();
    const kept = valueOf(useRead(fleet.journal));
    const at =
        seat.kind === 'machine' && kept !== undefined
            ? madeAt(servedOf(kept) ?? [], seat.machine)
            : undefined;
    return [
        ...factsOf(seat, state, library).flatMap<Fact>((fact) =>
            fact.kind === 'text'
                ? fact.text.split(' · ').map((text) => ({ ...fact, text }))
                : [fact],
        ),
        ...makerFact(seat, at === undefined ? undefined : `${day(at)}, ${hm(at)}`),
    ];
}
