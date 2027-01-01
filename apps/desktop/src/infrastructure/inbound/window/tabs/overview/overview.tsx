import { RowText, Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import { verbOf } from '../../../../../application/fleet/commands.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Need, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import { heldBy } from '../../../../../application/fleet/rules.ts';
import { capital } from '../../../../../application/fleet/said.ts';
import { grantedSaid } from '../../../../../application/fleet/scoped.ts';
import { parsed } from '../../../../../application/routes/route.ts';
import type { Acting } from '../../pages/machine/acting.ts';
import { idOf } from '../../pages/machine/machine.ts';
import { Icon } from '../../parts/icons.tsx';
import { heldOf, NeedRow } from '../../parts/need.tsx';
import type { Verb } from '../../parts/need.tsx';
import { Older } from '../../parts/older.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { lastSeen } from './vitals.ts';
import { WidgetBox } from './widget.tsx';
import type { Widget } from './widgets.ts';

import sheet from './overview.css?inline';

type Open = (address: string) => void;

type Doing = { readonly acting: Acting; readonly fleet: Fleet; readonly go: Open };

function useOpenAddress(): Open {
    const { open } = usePage();
    return (address) => {
        open(parsed(`#/${address}`).route);
    };
}

// value: whether another version of Spwn is what holds the verb of a need.
function isHeld(fleet: Fleet, { resolution }: Need): boolean {
    return resolution.kind === 'act' && heldOf(fleet, resolution.call) !== undefined;
}

function verbOfNeed(need: Need, { acting, fleet, go }: Doing, busy: boolean): Verb {
    const { resolution } = need;
    if (resolution.kind === 'place') {
        return { place: resolution.where };
    }
    if (resolution.kind === 'go') {
        return {
            label: resolution.verb,
            press: () => {
                go(resolution.route);
            },
        };
    }
    return {
        disabled: busy || isHeld(fleet, need),
        label: servedOf(resolution.verb) ?? verbOf(resolution.call) ?? 'Fix…',
        otherwise: resolution.otherwise,
        press: () => {
            acting.run(resolution.call);
        },
    };
}

function NeedsHere({
    acting,
    needs,
    operations,
}: {
    readonly acting: Acting;
    readonly needs: readonly Need[];
    readonly operations: readonly Operation[];
}): ReactElement {
    const { fleet } = usePage();
    const go = useOpenAddress();
    return (
        <Section title="Needs here">
            {needs.map((need) => {
                const busy =
                    need.machine !== undefined && heldBy(operations, need.machine) !== undefined;
                return (
                    <NeedRow
                        key={need.id}
                        sentence={need.sentence}
                        subject={capital(need.text)}
                        verb={verbOfNeed(need, { acting, fleet, go }, busy)}
                        why={`Why: ${need.text}`}
                    />
                );
            })}
        </Section>
    );
}

// value: the cards of a place, and above them when they were read on a Mac that is away.
function Grid({
    acting,
    id,
    seen,
    widgets,
}: {
    readonly acting: Acting;
    readonly id: string;
    readonly seen: string | undefined;
    readonly widgets: readonly Widget[];
}): null | ReactElement {
    if (widgets.length === 0) {
        return null;
    }
    const histories = widgets.length === 6 && widgets.some((widget) => widget.key === 'cpu');
    return (
        <div>
            {seen === undefined ? null : <p className="lastseen">{seen}</p>}
            <div className="wgrid" data-histories={histories || undefined}>
                {widgets.map((widget) => (
                    <WidgetBox acting={acting} key={widget.key} place={id} widget={widget} />
                ))}
            </div>
        </div>
    );
}

const UNASKED: Follow<never> = () => () => undefined;

// value: what the owner let this machine ask of Spwn, and whether it is protected. Nothing is said of a machine given
// value: nothing, nor of another device's, which this Mac knows nothing of.
function Granted({ id }: { readonly id: string }): null | ReactElement {
    const { composing } = usePage().fleet;
    const read = useRead(useMemo(() => composing?.granted(id) ?? UNASKED, [composing, id]));
    const said = read.kind === 'read' ? grantedSaid(read.value) : [];
    return said.length === 0 ? null : (
        <Section
            description="Its Machinefile gives this. To change it, edit the file, then review and apply it."
            title="What it may do"
        >
            {said.map(({ detail, title }) => (
                <div className="row two given" key={detail}>
                    <Icon name={title.startsWith('Protected') ? 'lock' : 'key'} />
                    <RowText detail={detail} title={title} />
                </div>
            ))}
        </Section>
    );
}

// invariant: another version of Spwn is said once on the page, under the needs whose verbs it holds.
export function Overview({
    acting,
    needs,
    now,
    older,
    operations,
    place,
    widgets,
}: {
    readonly acting: Acting;
    readonly needs: readonly Need[];
    readonly now: number;
    readonly older: boolean;
    readonly operations: readonly Operation[];
    readonly place: Parameters<typeof idOf>[0];
    readonly widgets: readonly Widget[];
}): ReactElement {
    const { fleet } = usePage();
    const id = idOf(place);
    const here = needs.filter((one) => one.machine === id);
    return (
        <>
            <style href="window-machine-overview" precedence="tab">
                {sheet}
            </style>
            {here.length === 0 ? null : (
                <NeedsHere acting={acting} needs={here} operations={operations} />
            )}
            {older || here.some((need) => isHeld(fleet, need)) ? <Older /> : null}
            <Grid acting={acting} id={id} seen={lastSeen(place, now)} widgets={widgets} />
            {place.kind === 'machine' && place.device.local ? <Granted id={id} /> : null}
        </>
    );
}
