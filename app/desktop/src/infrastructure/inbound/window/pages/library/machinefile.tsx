import { PageHead, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { creationSource } from '../../../../../application/fleet/rules.ts';
import { Icon } from '../../parts/icons.tsx';
import { Checks, Meta, Plan, What } from './about.tsx';
import { iconNamed } from './acted.ts';
import { Detail } from './detail.tsx';
import { Followers } from './followers.tsx';
import type { Opened } from './opened.ts';
import { kindOf } from './placed.ts';

// value: one Machinefile's page: what the agent gets, whether a real spawn proves it, the plan, what it checks and who
// value: follows it, before anything is spawned.
export function Machinefile(every: Opened): ReactElement {
    const kind = kindOf(every.entry.id, every.devices);
    return (
        <>
            <PageHead
                actions={
                    kind === 'device' || !creationSource(every.entry) ? undefined : (
                        <button
                            className="btn pri"
                            onClick={() => {
                                every.spawn(every.entry);
                            }}
                            type="button"
                        >
                            <Icon name="plus" />
                            Spawn one
                        </button>
                    )
                }
                sub={every.entry.sentence}
                tile={<Icon name={iconNamed(servedOf(every.entry.icon), every.entry.kind)} />}
                title={every.entry.name}
            />
            {servedOf(every.entry.shipped) === undefined ? (
                <Section pad title="File">
                    <dl className="kv">
                        <dt>Kind</dt>
                        <dd>{every.entry.kind}</dd>
                        <dt>Source</dt>
                        <dd>{every.entry.source}</dd>
                        <dt>Name</dt>
                        <dd className="mono">{every.entry.name}</dd>
                    </dl>
                </Section>
            ) : (
                <>
                    <Meta entry={every.entry} open={every.open} />
                    <div className="cols">
                        <div className="col">
                            <What entry={every.entry} kind={kind} />
                            <Plan every={every} kind={kind} />
                            <Checks entry={every.entry} kind={kind} source={every.source} />
                            <Detail every={every} kind={kind} />
                        </div>
                        <div className="col">
                            <Followers every={every} kind={kind} />
                        </div>
                    </div>
                </>
            )}
        </>
    );
}
