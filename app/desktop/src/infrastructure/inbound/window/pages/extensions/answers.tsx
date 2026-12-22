import type { ReactElement } from 'react';

import type { Extension } from '../../../../../application/fleet/model.ts';
import { OLDER_SAID, servedOf } from '../../../../../application/fleet/read.ts';
import { Icon } from '../../parts/icons.tsx';
import type { IconName } from '../../parts/icons.tsx';
import { SaidOnce, useLacking } from '../../parts/older.tsx';
import { usePage } from '../../shell/context.tsx';
import { tabOf } from '../../shell/modules.ts';
import { bodyOf } from '../../tabs/extensions/bodies.tsx';
import { resolvedAt, spotsOf } from '../../tabs/extensions/levels.ts';
import type { Spot } from '../../tabs/extensions/levels.ts';
import type { Held } from '../../tabs/extensions/source.tsx';

function Answer({
    extension,
    held,
    icon,
    spot,
}: {
    readonly extension: Extension;
    readonly held: Held;
    readonly icon: IconName;
    readonly spot: Spot;
}): ReactElement {
    const { open } = usePage();
    const id = tabOf(extension.id);
    const Body = bodyOf(id);
    const resolved = resolvedAt(extension, spot);
    const unset = servedOf(extension.levels) !== undefined && resolved === undefined;
    return (
        <article className="answer">
            {extension.tab ? (
                <button
                    aria-label={`Open ${extension.name} on ${spot.name}`}
                    className="open-place"
                    onClick={() => {
                        open({ page: 'machine', machine: spot.id, tab: id });
                    }}
                    type="button"
                >
                    <Icon name={icon} />
                    {spot.name}
                    <Icon name="chev" />
                </button>
            ) : (
                <b>{spot.name}</b>
            )}
            {unset ? (
                <span className="t3">Not set here</span>
            ) : Body ? (
                <Body here={{ held, spot, extension, resolved, within: true }} />
            ) : (
                <p className="t2">{resolved?.value ?? 'No reading available.'}</p>
            )}
        </article>
    );
}

// value: what each machine answers for one extension, a card each.
export function Answers({
    held,
    icons,
    extension,
}: {
    readonly held: Held;
    readonly icons: ReadonlyMap<string, IconName>;
    readonly extension: Extension;
}): ReactElement {
    const { tabs } = usePage();
    const older = useLacking();
    const id = tabOf(extension.id);
    const registered = tabs.find((tab) => tab.id === id);
    const spots = spotsOf(held.devices ?? []).filter(
        (spot) =>
            (spot.isDevice || servedOf(extension.deviceOnly) !== true) &&
            (registered?.applies({ id: spot.id, device: spot.isDevice }) ?? true),
    );
    if (!spots.length) {
        return <p className="empty">No matching machines.</p>;
    }
    return (
        <SaidOnce.Provider value={older.lacking}>
            {older.some ? <p className="t2">{OLDER_SAID}</p> : null}
            <div className="answers">
                {spots.map((spot) => (
                    <Answer
                        extension={extension}
                        held={held}
                        icon={icons.get(spot.id) ?? 'host'}
                        key={spot.id}
                        spot={spot}
                    />
                ))}
            </div>
        </SaidOnce.Provider>
    );
}
