import { Dot, Section } from '@spwn/components/graphite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Composed, Fault } from '../../../../../application/fleet/composed.ts';
import type { LibraryEntry, MachineMachinefile } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import { capital } from '../../../../../application/fleet/said.ts';
import { Worded } from '../../parts/worded.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { Allowed } from './allowed.tsx';
import { useChanging } from './changing.ts';
import type { Opened } from './opened.ts';
import { Pieces } from './pieces.tsx';
import { followersOf } from './placed.ts';
import type { Follower } from './placed.ts';
import { Base } from './starting.tsx';
import { File } from './written.tsx';

const UNASKED: Follow<never> = () => () => undefined;

const IN_THE_EDITOR = 'Open the file in your editor, put this right and save it.';

// invariant: a repair the engine words for its command line names no command here: the editor is one press away.
const repaired = (write: string): string =>
    write === '' || write.includes('`spwn ') ? IN_THE_EDITOR : capital(write);

function Faults({ faults }: { readonly faults: readonly Fault[] }): null | ReactElement {
    return faults.length === 0 ? null : (
        <Section
            description="No machine can be made from it until this is repaired. What can still be read is below."
            title="This file has a fault"
        >
            {faults.map(({ place, says, write }) => (
                <div className="row two part fault" key={`${place} ${says}`} role="status">
                    <Dot tone="bad" />
                    <div className="tx">
                        <span className="nm">
                            <Worded said={capital(says)} />
                        </span>
                        <span>
                            <Worded said={repaired(write)} />
                        </span>
                        {place === '' ? null : (
                            <span>
                                Under <code>{place}</code> in the file
                            </span>
                        )}
                    </div>
                </div>
            ))}
        </Section>
    );
}

// value: how a machine stands beside its file, in words: what could not be compared never reads as a match.
function comparedOf(
    read: Read<MachineMachinefile>,
    { machine }: Follower,
): { readonly differs: boolean; readonly said: string } {
    const matches = read.kind === 'read' ? servedOf(read.value.matches) : undefined;
    if (matches !== undefined) {
        return { differs: !matches, said: matches ? 'Matches its file' : 'Differs from its file' };
    }
    if (read.kind === 'waiting') {
        return { differs: false, said: 'Comparing with its file…' };
    }
    return {
        differs: false,
        said:
            machine === undefined || machine.power === 'running'
                ? 'Could not be compared with its file'
                : 'Not running, so not compared with its file',
    };
}

function FollowerRow({
    answered,
    every: { entry, open },
    isAsked,
    one,
}: {
    readonly answered: (id: string) => void;
    readonly every: Opened;
    readonly isAsked: boolean;
    readonly one: Follower;
}): ReactElement {
    const { fleet } = usePage();
    const { id, name } = one.machine ?? one.device;
    const read = useRead(
        useMemo(() => (isAsked ? fleet.machinefile(id) : UNASKED), [fleet, id, isAsked]),
    );
    const isAnswered = read.kind !== 'waiting';
    useEffect(() => {
        if (isAnswered) {
            answered(id);
        }
    }, [answered, id, isAnswered]);
    const { differs, said } = comparedOf(read, one);
    return (
        <div className="row two part">
            <Dot tone={differs ? 'warn' : undefined} />
            <div className="tx">
                <span className="nm">{name}</span>
                <span>{said}</span>
            </div>
            <button
                aria-label={`${differs ? 'Review the changes of' : 'Open'} ${name}`}
                className={differs ? 'btn sm' : 'btn sm ghost'}
                onClick={() => {
                    open({ machine: id, page: 'machine', tab: 'machinefile' });
                }}
                title={entry.name}
                type="button"
            >
                {differs ? 'Review' : 'Open'}
            </button>
        </div>
    );
}

// value: how many machines are compared with their file at once, from the top of the list.
const AT_ONCE = 4;

// invariant: a change of a file is applied to one machine at a time, from its own page: no button applies it to all.
function Following({ every }: { readonly every: Opened }): ReactElement {
    const followers = followersOf(every.entry.id, every.devices);
    const [told, tell] = useState<ReadonlySet<string>>(new Set());
    const answered = useCallback((id: string) => {
        tell((before) => (before.has(id) ? before : new Set([...before, id])));
    }, []);
    return (
        <Section title="Machines that follow it">
            {followers.map((one, index) => (
                <FollowerRow
                    answered={answered}
                    every={every}
                    isAsked={index < AT_ONCE + told.size}
                    key={(one.machine ?? one.device).id}
                    one={one}
                />
            ))}
            {followers.length === 0 ? <p className="none">None yet.</p> : null}
        </Section>
    );
}

export type Reading = {
    readonly read: Read<Composed>;
    readonly renew: () => void;
};

// value: what a file is made of, nothing of an entry that is no Machinefile, asked once for the whole page, and again once it is written.
export function useComposed(id: string | undefined): Reading {
    const { composing } = usePage().fleet;
    const [asked, ask] = useState(0);
    const follow = useMemo(
        () => (id === undefined ? undefined : composing?.of(id)) ?? UNASKED,
        [composing, id],
    );
    const read = useRead(follow, asked);
    const renew = useCallback(() => {
        ask((times) => times + 1);
    }, []);
    return { read, renew };
}

/** What a Machinefile is made of, each part with where it comes from and what changes it, then who follows it. */
export function Composition({
    every,
    library,
    reading: { read, renew },
}: {
    readonly every: Opened;
    readonly library: readonly LibraryEntry[];
    readonly reading: Reading;
}): null | ReactElement {
    const { composing } = usePage().fleet;
    const { open } = every;
    const composed = read.kind === 'read' ? read.value : undefined;
    const changing = useChanging({ composing, read, renew });
    if (composing === undefined) {
        return null;
    }
    if (composed === undefined) {
        return (
            <p className="t2" role="status">
                {read.kind === 'unread' ? read.said : 'Reading what it is made of…'}
            </p>
        );
    }
    const made = {
        changing: composed.writable ? changing : undefined,
        composed,
        library,
        open: (file: string): void => {
            open({ id: file, page: 'machinefile' });
        },
    };
    return (
        <>
            <Faults faults={composed.faults} />
            <div className="cols composed">
                <div className="col">
                    <Base made={made} />
                    <Pieces area="packs" made={made} />
                    <Pieces area="plugins" made={made} />
                </div>
                <div className="col">
                    <Following every={every} />
                    <Allowed made={made} />
                    <File composed={composed} composing={composing} />
                </div>
            </div>
        </>
    );
}
