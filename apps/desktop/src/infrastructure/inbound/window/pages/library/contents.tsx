import { Button, PageHead } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { About } from '../../../../../application/fleet/gateway.ts';
import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { creationSource } from '../../../../../application/fleet/rules.ts';
import { serviceOf } from '../../../../../application/fleet/service.ts';
import { Computer } from '../../parts/computer.tsx';
import { Cut } from '../../parts/dated.tsx';
import { Icon } from '../../parts/icons.tsx';
import { usePage } from '../../shell/context.tsx';
import { Composition, useComposed } from './composition.tsx';
import { systemName } from './declared.ts';
import { Can, useAbout, useMade, wantedBy } from './offer.tsx';
import type { Opened } from './opened.ts';
import { followersOf } from './placed.ts';
import { Sign } from './sign.tsx';
import { identity } from './title.ts';

export function Requirements({ entry }: { readonly entry: LibraryEntry }): ReactElement {
    const accounts = servedOf(entry.accounts);
    const system = servedOf(entry.system);
    return (
        <>
            {system ? (
                <span className="job-info">
                    <Icon name="host" />
                    {systemName(system)}
                </span>
            ) : null}
            {accounts !== undefined && accounts.length > 0 ? (
                <span className="job-info">
                    <Icon name="key" />
                    Works with {accounts.map(([, name]) => serviceOf(name)).join(', ')}
                </span>
            ) : null}
        </>
    );
}

const PROOFS: Readonly<Record<string, string>> = {
    preview: 'Preview, no verified run yet',
    proven: 'Proven, verified on a machine',
};

function Tags({ entry, open }: Opened): null | ReactElement {
    const tags = servedOf(entry.tags) ?? [];
    return tags.length === 0 ? null : (
        <>
            <dt>Tags</dt>
            <dd className="tags">
                {tags.map((tag) => (
                    <button
                        className="chip pv"
                        key={tag}
                        onClick={() => {
                            open({ page: 'library', query: { tag } });
                        }}
                        type="button"
                    >
                        {tag}
                    </button>
                ))}
            </dd>
        </>
    );
}

function Followed({ entry, devices, open }: Opened): null | ReactElement {
    const followers = followersOf(entry.id, devices);
    return followers.length === 0 ? null : (
        <>
            <dt>Machines that follow it</dt>
            <dd className="tags">
                {followers.map(({ device, machine }) => {
                    const place = machine ?? device;
                    return (
                        <button
                            className="lnk"
                            key={place.id}
                            onClick={() => {
                                open({ page: 'machine', machine: place.id, tab: 'machinefile' });
                            }}
                            type="button"
                        >
                            {place.name}
                        </button>
                    );
                })}
            </dd>
        </>
    );
}

// invariant: the exact name, the file and its proof are there for who asks, never before the promise.
function FileInfo(every: Opened): ReactElement {
    const { fleet } = usePage();
    const { entry } = every;
    const proof = servedOf(entry.proof);
    return (
        <details className="quiet">
            <summary>
                <Icon name="chev" />
                {fleet.composing === undefined ? 'File and details' : 'Details'}
            </summary>
            <dl className="kv">
                <dt>Name</dt>
                <dd className="mono">{entry.name}</dd>
                <dt>Kind</dt>
                <dd>{entry.kind}</dd>
                <dt>Source</dt>
                <dd>{entry.source}</dd>
                {proof === undefined || PROOFS[proof] === undefined ? null : (
                    <>
                        <dt>Proof</dt>
                        <dd>{PROOFS[proof]}</dd>
                    </>
                )}
                <Tags {...every} />
                {fleet.composing === undefined ? <Followed {...every} /> : null}
            </dl>
        </details>
    );
}

function First({ about, entry }: Pick<Opened, 'entry'> & { readonly about: About | undefined }) {
    const wants = wantedBy(entry, about);
    return (
        <div>
            {about?.sample === undefined ? null : (
                <section>
                    <h2>Works right away</h2>
                    <p className="t2">{about.sample} No account needed.</p>
                </section>
            )}
            {wants.length === 0 ? null : (
                <section>
                    <h2>For your own work</h2>
                    <p className="t2">
                        {(about?.waits ?? []).length > 0
                            ? `Sign in to ${wants.join(' and ')} once it is ready.`
                            : `It can use ${wants.join(', ')}.`}
                    </p>
                </section>
            )}
        </div>
    );
}

// value: what an entry is and the press that makes a machine of it: one band above a composition, which says the size and
// value: the system itself, and the computer it would be above anything else.
function Heading({
    every: { date, entry },
    spawning,
}: {
    readonly every: Opened;
    readonly spawning: ReactElement | undefined;
}): ReactElement {
    const { composing } = usePage().fleet;
    const made = useMade(entry);
    const { title } = identity(entry);
    const says = <Cut date={date}>{entry.sentence}</Cut>;
    return entry.kind === 'machinefile' && composing !== undefined ? (
        <PageHead actions={spawning} sub={says} tile={<Sign entry={entry} />} title={title} />
    ) : (
        <Computer
            actions={
                <>
                    {spawning}
                    {made === '' ? null : <span>{made}</span>}
                </>
            }
            life="asleep"
            mark={<Sign entry={entry} />}
            says={says}
            title={title}
        />
    );
}

// value: the page of an entry the engine serves: the computer first, then what one gets, and the file on demand.
export function Contents({
    every,
    library,
}: {
    readonly every: Opened;
    readonly library: readonly LibraryEntry[];
}): ReactElement {
    const { entry, spawn } = every;
    const about = useAbout(entry.id);
    const reading = useComposed(entry.kind === 'machinefile' ? entry.id : undefined);
    const isTorn = reading.read.kind === 'read' && reading.read.value.faults.length > 0;
    const spawning = creationSource(entry) ? (
        <Button
            disabled={isTorn}
            icon={<Icon name="plus" />}
            press={() => {
                spawn(entry);
            }}
            weight="primary"
        >
            Spawn this computer
        </Button>
    ) : undefined;
    return (
        <>
            <Heading every={every} spawning={spawning} />
            {entry.kind === 'machinefile' ? (
                <Composition every={every} library={library} reading={reading} />
            ) : null}
            <div className="two-up">
                <div>
                    <Can about={about} library={library} />
                </div>
                <First about={about} entry={entry} />
            </div>
            <FileInfo {...every} />
        </>
    );
}
