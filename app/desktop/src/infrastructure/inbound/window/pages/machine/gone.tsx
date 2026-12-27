import { program } from '@spwn/core/extension/display';
import type { ReactElement } from 'react';

import type { JournalEntry, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { Cut } from '../../parts/dated.tsx';
import { EmptyState } from '../../parts/empty.tsx';
import { Bones } from '../../parts/wait.tsx';
import { spoken } from '../../parts/worded.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { valueOf } from './acting.ts';

const CREATE = 'machines.create';
const DELETE = 'machines.delete';

// value: how a creation that made nothing ended, by the state of its operation.
const ENDED: Readonly<Record<string, string>> = {
    cancelled: 'Its creation was cancelled.',
    failed: 'Its creation failed.',
    interrupted: 'Its creation was interrupted and never finished.',
};

// value: the last line of the journal that made this machine, failed to, or deleted it.
function lastOf(journal: readonly JournalEntry[], machine: string): JournalEntry | undefined {
    return journal
        .filter(
            ({ result, where, who }) =>
                where === machine && (who === CREATE || (who === DELETE && result === 'done')),
        )
        .toSorted((a, b) => b.at - a.at)[0];
}

const joined = (...said: readonly (string | undefined)[]): string => said.filter(Boolean).join(' ');

// value: how the last creation the engine keeps ended, unless a later line says the machine was made or deleted since.
function endedOf(
    operations: readonly Operation[],
    line: JournalEntry | undefined,
    machine: string,
): string | undefined {
    const [last] = operations
        .filter((one) => one.spawn && one.target === machine)
        .toSorted((a, b) => b.started - a.started);
    if (last?.ended === undefined || (line?.result === 'done' && line.at > last.started)) {
        return undefined;
    }
    const how = ENDED[last.state ?? ''];
    return how === undefined ? undefined : joined(how, spoken(last.said ?? ''));
}

// invariant: a machine is said deleted only when its last creation is not known to have failed, by its operation for as
// invariant: long as the engine keeps it, then by its line in the journal.
function unmadeOf(
    operations: readonly Operation[],
    line: JournalEntry | undefined,
    machine: string,
): string | undefined {
    const isUnfinished = line?.who === CREATE && line.result !== 'done';
    return (
        endedOf(operations, line, machine) ??
        (isUnfinished
            ? joined('Its creation did not finish.', spoken(line.sentence ?? ''))
            : undefined)
    );
}

function Again({ name }: { readonly name: string }): ReactElement {
    const overlays = useOverlays();
    return (
        <button
            className="btn sm"
            onClick={(event) => {
                overlays.spawn({ name }, event.currentTarget);
            }}
            type="button"
        >
            Try again
        </button>
    );
}

/** The page of a machine that is not there: deleted, or never made, with why and the way to ask for it again. */
export function Gone({ machine }: { readonly machine: string }): ReactElement {
    const { announce, fleet, open } = usePage();
    const [operations, journal] = [useRead(fleet.operations), useRead(fleet.journal)];
    if (operations.kind === 'waiting' || journal.kind === 'waiting') {
        return <Bones />;
    }
    const line = lastOf(servedOf(valueOf(journal) ?? []) ?? [], machine);
    const unmade = unmadeOf(valueOf(operations) ?? [], line, machine);
    return (
        <>
            <header className="ph">
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h1>
                        {unmade === undefined ? 'This machine is gone' : `${machine} was not made`}
                    </h1>
                    <p>
                        <Cut />
                    </p>
                </div>
            </header>
            <EmptyState
                command={`${program} journal`}
                docs={() => {
                    announce('The docs open in your browser');
                }}
                sentence={
                    unmade === undefined
                        ? 'It was deleted. Its journal lines stay.'
                        : joined(unmade, line && 'Its journal lines stay.')
                }
                verb={
                    <>
                        {unmade !== undefined && <Again name={machine} />}
                        <button
                            className="btn sm"
                            onClick={() => {
                                open({ page: 'machines', query: {} });
                            }}
                            type="button"
                        >
                            All machines
                        </button>
                    </>
                }
            />
        </>
    );
}
