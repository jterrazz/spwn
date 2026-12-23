import { Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { verbOf } from '../../../../../application/fleet/commands.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { JournalEntry, Need, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import { capital } from '../../../../../application/fleet/said.ts';
import { parsed } from '../../../../../application/routes/route.ts';
import type { Acting } from '../../pages/machine/acting.ts';
import { idOf, runningOn } from '../../pages/machine/machine.ts';
import { heldOf, NeedRow } from '../../parts/need.tsx';
import type { Verb } from '../../parts/need.tsx';
import { usePage } from '../../shell/context.tsx';
import { History } from './journal.tsx';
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
        disabled: busy,
        held: heldOf(fleet, resolution.call),
        label: servedOf(resolution.verb) ?? verbOf(resolution.call) ?? 'Fix…',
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
                    need.machine !== undefined && runningOn(operations, need.machine) !== undefined;
                const { alternative } = need;
                return (
                    <NeedRow
                        alternative={
                            alternative === undefined
                                ? undefined
                                : {
                                      label: alternative.label,
                                      press: () => {
                                          go(alternative.route);
                                      },
                                  }
                        }
                        key={need.id}
                        now={need.band === 'now'}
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

// value: the name of the Mac an away history is said of: the page's own, or the one its machine runs on.
function awayWord(place: Parameters<typeof idOf>[0]): string | undefined {
    return place.device.reach === 'away' ? place.device.name : undefined;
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
    const histories = widgets.length === 6 && widgets.some((widget) => widget.title === 'Load');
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

export function Overview({
    acting,
    journal,
    needs,
    now,
    older,
    operations,
    place,
    widgets,
}: {
    readonly acting: Acting;
    readonly journal: Served<readonly JournalEntry[]> | undefined;
    readonly needs: readonly Need[];
    readonly now: number;
    readonly older: string | undefined;
    readonly operations: readonly Operation[];
    readonly place: Parameters<typeof idOf>[0];
    readonly widgets: readonly Widget[];
}): ReactElement {
    const { fleet } = usePage();
    const id = idOf(place);
    const target = fleet.source === 'engine' && place.kind === 'machine' ? place.machine.name : id;
    const here = needs.filter((one) => one.machine === id);
    return (
        <>
            <style href="window-machine-overview" precedence="tab">
                {sheet}
            </style>
            {here.length === 0 ? null : (
                <NeedsHere acting={acting} needs={here} operations={operations} />
            )}
            {older === undefined ? null : <p className="t2">{older}</p>}
            <Grid acting={acting} id={id} seen={lastSeen(place, now)} widgets={widgets} />
            <History
                away={awayWord(place)}
                journal={journal}
                local={place.kind === 'device' && place.device.local}
                now={now}
                place={target}
            />
        </>
    );
}
