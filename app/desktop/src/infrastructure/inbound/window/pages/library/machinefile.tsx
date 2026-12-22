import { PageHead } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { creationSource } from '../../../../../application/fleet/rules.ts';
import { Icon } from '../../parts/icons.tsx';
import { Checks, Meta, Plan, What } from './about.tsx';
import { iconNamed } from './acted.ts';
import { Contents } from './contents.tsx';
import { Detail } from './detail.tsx';
import { Followers } from './followers.tsx';
import type { Opened } from './opened.ts';
import { kindOf } from './placed.ts';
import { headingOf } from './title.ts';

// value: one Machinefile's page: what the agent gets, whether a real spawn proves it, the plan, what it checks and who
// value: follows it, before anything is spawned.
export function Machinefile(
    every: Opened & { readonly library?: readonly Opened['entry'][] },
): ReactElement {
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
                sub={servedOf(every.entry.shipped) === undefined ? undefined : every.entry.sentence}
                tile={
                    servedOf(every.entry.shipped) === undefined ? undefined : (
                        <Icon name={iconNamed(servedOf(every.entry.icon), every.entry.kind)} />
                    )
                }
                title={headingOf(every.entry)}
            />
            {servedOf(every.entry.shipped) === undefined ? (
                <Contents every={every} library={every.library ?? []} />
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
