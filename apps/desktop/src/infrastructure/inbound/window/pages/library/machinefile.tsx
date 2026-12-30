import { PageHead } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { creationSource } from '../../../../../application/fleet/rules.ts';
import { Cut } from '../../parts/dated.tsx';
import { Icon } from '../../parts/icons.tsx';
import { iconNamed } from '../../parts/machine-icon.ts';
import { Checks, Meta, Plan, What } from './about.tsx';
import { Contents } from './contents.tsx';
import { Detail } from './detail.tsx';
import { Followers } from './followers.tsx';
import type { Opened } from './opened.ts';
import { kindOf } from './placed.ts';

// value: one Machinefile's page: what the machine gets, whether a real spawn proves it, the plan, what it checks and who
// value: follows it, before anything is spawned.
export function Machinefile(
    every: Opened & { readonly library?: readonly Opened['entry'][] },
): ReactElement {
    const { entry } = every;
    const kind = kindOf(entry.id, every.devices);
    if (servedOf(entry.shipped) === undefined) {
        return <Contents every={every} library={every.library ?? []} />;
    }
    return (
        <>
            <PageHead
                actions={
                    kind === 'device' || !creationSource(entry) ? undefined : (
                        <button
                            className="btn pri"
                            onClick={() => {
                                every.spawn(entry);
                            }}
                            type="button"
                        >
                            <Icon name="plus" />
                            Spawn one
                        </button>
                    )
                }
                sub={<Cut date={every.date}>{entry.sentence}</Cut>}
                tile={<Icon name={iconNamed(servedOf(entry.icon), entry.kind)} />}
                title={entry.name}
            />
            <Meta entry={entry} open={every.open} />
            <div className="cols">
                <div className="col">
                    <What entry={entry} kind={kind} />
                    <Plan every={every} kind={kind} />
                    <Checks entry={entry} kind={kind} source={every.source} />
                    <Detail every={every} kind={kind} />
                </div>
                <div className="col">
                    <Followers every={every} kind={kind} />
                </div>
            </div>
        </>
    );
}
