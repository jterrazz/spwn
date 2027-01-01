import { program } from '@spwn/core/extension/display';
import type { ReactElement } from 'react';

import type { JournalEntry, Operation } from '../../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { Cut } from '../../parts/dated.tsx';
import { EmptyState } from '../../parts/empty.tsx';
import { Again } from '../../parts/unread.tsx';
import { Bones } from '../../parts/wait.tsx';
import { sentenced, spoken } from '../../parts/worded.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { valueOf } from './acting.ts';

const CREATE = 'machines.create';
const DELETE = 'machines.delete';
const FORGET = 'devices.forget';

// value: the acts after which another Mac is known here, or is no more.
const KNOWN = new Set(['devices.link', 'devices.pair', FORGET]);

// value: how a creation that made nothing ended, by the state of its operation.
const ENDED: Readonly<Record<string, string>> = {
    cancelled: 'Its creation was cancelled.',
    failed: 'Its creation failed.',
    interrupted: 'Its creation was interrupted and never finished.',
};

// value: whether another machine asked for this one and made nothing.
const triedBy = ({ asker, result, who }: JournalEntry): boolean =>
    who === CREATE && asker !== undefined && result !== 'done';

// value: the last line of the journal that made this machine, failed to, or deleted it.
// invariant: what another machine tried and did not make hides no other line.
function lastOf(journal: readonly JournalEntry[], machine: string): JournalEntry | undefined {
    const lines = journal
        .filter(
            ({ result, where, who }) =>
                where === machine && (who === CREATE || (who === DELETE && result === 'done')),
        )
        .toSorted((a, b) => b.at - a.at);
    return lines.find((line) => !triedBy(line)) ?? lines[0];
}

const joined = (...said: readonly (string | undefined)[]): string => said.filter(Boolean).join(' ');

type Told = {
    readonly journal: readonly JournalEntry[];
    readonly line: JournalEntry | undefined;
    readonly machine: string;
    readonly operations: readonly Operation[];
};

// value: how long a line of the journal, which is dated to the second, may seem older than what it ended.
const SECOND = 1000;

// value: how the last creation the engine keeps ended, unless a later line says the machine was made or deleted since, or
// value: it was one another machine tried after that.
function endedOf({ journal, line, machine, operations }: Told): string | undefined {
    const [last] = operations
        .filter((one) => one.spawn && one.target === machine)
        .toSorted((a, b) => b.started - a.started);
    if (last?.ended === undefined) {
        return undefined;
    }
    const isTried = journal.some(
        (one) => one.where === machine && triedBy(one) && one.at + SECOND > last.started,
    );
    if (line?.result === 'done' && (isTried || line.at > last.started)) {
        return undefined;
    }
    const how = ENDED[last.state ?? ''];
    return how === undefined ? undefined : joined(how, spoken(last.said ?? ''));
}

// invariant: a machine is said deleted only when its last creation is not known to have failed, by its operation for as
// invariant: long as the engine keeps it, then by its line in the journal.
function unmadeOf(told: Told): string | undefined {
    const { line } = told;
    const isUnfinished = line?.who === CREATE && line.result !== 'done';
    return (
        endedOf(told) ??
        (isUnfinished
            ? joined('Its creation did not finish.', sentenced(spoken(line.sentence ?? '')))
            : undefined)
    );
}

function TryAgain({ name }: { readonly name: string }): ReactElement {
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

// value: the read that failed, a refresh of what was read before among them; none when the read holds.
function unreadOf(read: Read<unknown>): Read<unknown> | undefined {
    const now = read.kind === 'read' ? (read.refresh ?? read) : read;
    return now.kind === 'unread' || (now.kind === 'read' && isUnserved(now.value))
        ? now
        : undefined;
}

type Ending = {
    readonly sentence: string;
    readonly title: string;
    readonly unmade?: true;
    readonly unread?: Read<unknown>;
};

// invariant: a machine is said deleted on what was read alone: a journal or operations that cannot be read are said so.
function endingOf(
    operations: Read<readonly Operation[]>,
    journal: Read<Served<readonly JournalEntry[]>>,
    machine: string,
): Ending {
    const lines = servedOf(valueOf(journal) ?? []) ?? [];
    const line = lastOf(lines, machine);
    const unmade = unmadeOf({
        journal: lines,
        line,
        machine,
        operations: valueOf(operations) ?? [],
    });
    if (unmade !== undefined) {
        const sentence = joined(unmade, line && 'Its journal lines stay.');
        return { sentence, title: `${machine} was not made`, unmade: true };
    }
    const lost = unreadOf(journal);
    const unread = lost ?? unreadOf(operations);
    if (unread === undefined || line?.who === DELETE) {
        return {
            sentence: 'It was deleted. Its journal lines stay.',
            title: 'This machine is gone',
        };
    }
    const what = lost === undefined ? 'What the engine did lately' : 'The Journal';
    return {
        sentence: joined(
            `${what} could not be read, so it is not known whether it was deleted or never made.`,
            unread.kind === 'unread' ? spoken(unread.said) : undefined,
        ),
        title: `${machine} is not here`,
        unread,
    };
}

// value: what forgetting another Mac took away, by the kind of its address: a way to it, or its access to this one.
const PARTED: Readonly<Record<string, string>> = {
    linked: 'Only the way to it was removed.',
    paired: 'Only its access to this Mac through Spwn was removed.',
};

// invariant: another Mac is never said deleted: it is no longer linked or paired once the list of them was read, or the
// invariant: journal says it was forgotten last; until then it is not known. None for a machine of this Mac.
function partedOf(
    devices: Read<unknown>,
    journal: Read<Served<readonly JournalEntry[]>>,
    machine: string,
): Ending | undefined {
    const { how = '', name = '' } =
        /^(?<how>linked|paired):(?<name>.+)$/u.exec(machine)?.groups ?? {};
    const parted = PARTED[how];
    if (parted === undefined) {
        return undefined;
    }
    const [line] = (servedOf(valueOf(journal) ?? []) ?? [])
        .filter(({ result, where, who }) => where === name && KNOWN.has(who) && result === 'done')
        .toSorted((a, b) => b.at - a.at);
    const unread = unreadOf(devices);
    if (unread === undefined || line?.who === FORGET) {
        const sentence = joined(parted, 'Its journal lines stay.');
        return { sentence, title: `${name} is no longer ${how}` };
    }
    const said = unread.kind === 'unread' ? spoken(unread.said) : undefined;
    return {
        sentence: joined(
            `The other Macs could not be read, so it is not known whether it is still ${how}.`,
            said,
        ),
        title: `${name} is not here`,
        unread,
    };
}

/** The page of a machine that is not there: unlinked, deleted, never made, or not known which, with what to do next. */
export function Gone({ machine }: { readonly machine: string }): ReactElement {
    const { announce, fleet, open } = usePage();
    const [operations, journal] = [useRead(fleet.operations), useRead(fleet.journal)];
    const devices = useRead(fleet.devices);
    if (operations.kind === 'waiting' || journal.kind === 'waiting') {
        return <Bones />;
    }
    const { sentence, title, unmade, unread } =
        partedOf(devices, journal, machine) ?? endingOf(operations, journal, machine);
    return (
        <>
            <header className="ph">
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h1>{title}</h1>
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
                sentence={sentence}
                verb={
                    <>
                        {unmade && <TryAgain name={machine} />}
                        {unread && <Again read={unread} />}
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
