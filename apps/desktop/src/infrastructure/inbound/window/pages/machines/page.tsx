import { Button, PageHead } from '@spwn/components/graphite';
import { program } from '@spwn/core/extension/display';
import { useCallback, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Call } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import { checkNamed } from '../../../../../application/fleet/said.ts';
import type { Query, Route } from '../../../../../application/routes/route.ts';
import { ReadCaption } from '../../parts/dated.tsx';
import { EmptyState } from '../../parts/empty.tsx';
import { Refusal } from '../../parts/refused.tsx';
import { useSteady } from '../../parts/steady.ts';
import { Bones } from '../../parts/wait.tsx';
import { Worded } from '../../parts/worded.tsx';
import { usePage } from '../../shell/context.tsx';
import { focusHeading } from '../../shell/holding.ts';
import { Allocation } from '../../shell/insights.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { cardsOf, filtering } from './cards.ts';
import type { Card } from './cards.ts';
import { Filters } from './filters.tsx';
import { Foot } from './foot.tsx';
import { useActing, useFleetwide } from './reads.ts';
import { countOf, rowsOf } from './rows.ts';
import type { Row } from './rows.ts';
import type { Seen } from './seen.ts';
import { FleetTable } from './table.tsx';
import type { Acts, Selecting } from './table.tsx';

import sheet from './machines.css?inline';

type Act = (call: Call, confirmed?: () => void) => void;

type Setter = (key: string, value: string | undefined) => void;

// value: the name of the check a Health link filters on: Programs, or the name a machine's checks give it.
function checkName(seen: Seen, id: string): string {
    if (id === 'programs') {
        return 'Programs';
    }
    const checks = seen.health === undefined || isUnserved(seen.health) ? [] : seen.health;
    const found = checks.flatMap((one) => one.checks).find((one) => one.id === id);
    return checkNamed(found?.name ?? id, seen.library);
}

// invariant: a filter change writes the address and replaces it; '' takes every filter off.
function written(query: Query, key: string, value: string | undefined): Query {
    if (key === '') {
        return {};
    }
    return Object.fromEntries([
        ...Object.entries(query).filter(([one]) => one !== key),
        ...(value === undefined || value === '' ? [] : [[key, value] as const]),
    ]);
}

function useSelection(rows: readonly Row[]): Selecting & { readonly clear: () => void } {
    const [picked, pick] = useState<ReadonlySet<string>>(new Set());
    const kids = useCallback(
        (row: Row): readonly string[] =>
            rows.filter((one) => !one.head && one.device === row.device).map((one) => one.id),
        [rows],
    );
    // invariant: a selection holds only machines the fleet still has.
    const selected = useMemo(
        () => new Set([...picked].filter((id) => rows.some((row) => !row.head && row.id === id))),
        [picked, rows],
    );
    const toggle = useCallback(
        (row: Row): void => {
            const ids = row.head ? kids(row) : [row.id];
            const on = !ids.every((id) => selected.has(id));
            pick(
                new Set(
                    on ? [...selected, ...ids] : [...selected].filter((id) => !ids.includes(id)),
                ),
            );
        },
        [selected, kids],
    );
    const clear = useCallback((): void => {
        pick(new Set());
    }, []);
    return { clear, kids, selected, toggle: useSteady(toggle) };
}

// value: the bar over the cards while machines are selected: Stop the running ones, Apply their Machinefile, Clear.
function Bulk({
    act,
    chosen,
    clear,
}: {
    readonly act: Act;
    readonly chosen: readonly Row[];
    readonly clear: () => void;
}): ReactElement {
    const { announce } = usePage();
    const running = chosen.filter((row) => row.state.key === 'running').map((row) => row.id);
    const stop = (): void => {
        if (running.length === 0) {
            announce('None of them is running');
            return;
        }
        act({ inputs: { names: running }, name: 'machines.stop' }, clear);
    };
    const apply = (): void => {
        act(
            { inputs: { machines: chosen.map((row) => row.id) }, name: 'machinefile.apply' },
            clear,
        );
    };
    return (
        <div aria-label="Selected machines" className="bulk sticky" role="toolbar">
            <b style={{ fontWeight: 500 }}>{`${String(chosen.length)} selected`}</b>
            <span className="sp" />
            <Button press={stop} small>
                {`Stop ${String(running.length)}…`}
            </Button>
            <Button press={apply} small>
                {`Apply to ${String(chosen.length)}…`}
            </Button>
            <Button press={clear} small weight="quiet">
                Clear
            </Button>
        </div>
    );
}

function Empty({ set }: { readonly set: Setter }): ReactElement {
    const { announce } = usePage();
    return (
        <div className="blk">
            <EmptyState
                command={`${program} machines list`}
                docs={() => {
                    announce('The docs open in your browser');
                }}
                sentence="No machine matches these filters."
                verb={
                    <Button
                        press={() => {
                            set('', undefined);
                            focusHeading();
                        }}
                        small
                    >
                        Clear the filters
                    </Button>
                }
            />
        </div>
    );
}

function Cards({
    seen,
    acts,
    cards,
    checked,
    now,
    selection,
}: {
    readonly acts: Acts;
    readonly seen: ReturnType<typeof useFleetwide>['seen'];
    readonly cards: readonly Card[];
    readonly checked: string | undefined;
    readonly now: number;
    readonly selection: Selecting;
}): ReactElement {
    // value: one machine alone has the room to say its figures in full.
    const alone = cards.length === 1 && cards[0]?.rows.length === 1;
    return (
        <div className="grps" data-alone={alone || undefined}>
            {cards.map((card) => (
                <div className={card.first ? 'blk grp first' : 'blk grp'} key={card.device}>
                    <Allocation
                        capacity={seen.usage(card.device, 'memory')?.max}
                        device={seen.devices.find((d) => d.id === card.device)}
                        operations={seen.operations}
                    />
                    <FleetTable
                        acts={acts}
                        drawn={{ alone, kids: true, quiet: false, select: selection }}
                        rows={card.rows}
                    />
                </div>
            ))}
            <Foot checked={checked} now={now} rows={cards.flatMap((card) => card.rows)} />
        </div>
    );
}

function Head({ count }: { readonly count: number }): ReactElement {
    return <PageHead sub={countOf(count)} title="Machines" />;
}

function Unread({ said }: { readonly said: string }): ReactElement {
    return (
        <p role="alert">
            <Worded said={said} />
        </p>
    );
}

function useActs(act: Act): Acts {
    const { open } = usePage();
    return {
        act: useSteady((verb) => {
            act(verb.call);
        }),
        open: useSteady((row) => {
            open({ machine: row.id, page: 'machine', tab: 'overview' });
        }),
    };
}

function Machines({ route }: { readonly route: Route }): ReactElement {
    const query: Query = 'query' in route ? route.query : {};
    const { filter } = usePage();
    const { checked, devices, seen, view } = useFleetwide();
    const { act, refused } = useActing(view);
    const rows = useMemo(() => rowsOf(seen), [seen]);
    const selection = useSelection(rows);
    const cards = cardsOf(rows, query);
    const set: Setter = (key, value) => {
        filter({ page: 'machines', query: written(query, key, value) });
    };
    const acts = useActs(act);
    if (devices.kind === 'waiting') {
        return <Bones />;
    }
    if (devices.kind === 'unread') {
        return <Unread said={devices.said} />;
    }
    const chosen = rows.filter((row) => selection.selected.has(row.id));
    return (
        <>
            <style href="window-machines" precedence="default">
                {sheet}
            </style>
            <Head count={rows.length} />
            <ReadCaption isDrawn>
                Each device hosts its own machines. Allocation shows reserved memory for the whole
                device, even when you filter the list. The rows show usage.
            </ReadCaption>
            <Filters
                check={query.check === undefined ? undefined : checkName(seen, query.check)}
                devices={rows.filter((row) => row.head).map((row) => [row.device, row.name])}
                filtered={filtering(query)}
                query={query}
                set={set}
            />
            {cards.length > 0 && chosen.length > 0 ? (
                <Bulk act={act} chosen={chosen} clear={selection.clear} />
            ) : null}
            <Refusal refused={refused} />
            {cards.length === 0 ? (
                <Empty set={set} />
            ) : (
                <Cards
                    acts={acts}
                    cards={cards}
                    checked={checked}
                    now={seen.now}
                    seen={seen}
                    selection={selection}
                />
            )}
        </>
    );
}

export const module: PageModule = { Page: Machines, routes: ['machines'] };
