import { Dot, PageHead, Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Device, Need } from '../../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { stampOf } from '../../../../../application/fleet/said.ts';
import { Ghost } from '../../parts/ghost.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { useAct, useView } from './acting.ts';
import { Rooms, Spawn, Summary } from './blocks.tsx';
import { GoneLine, Later, NeedLine, useGone } from './needs.tsx';
import type { Around } from './needs.tsx';
import { everyOne, lastCheck, lastChecked, served, valueOf } from './post.ts';

function namesOf(devices: readonly Device[]): Readonly<Record<string, string>> {
    const named: Record<string, string> = {};
    for (const device of devices) {
        named[device.id] = device.name;
        for (const machine of servedOf(device.machines) ?? []) {
            named[machine.id] = machine.name;
        }
    }
    return named;
}

function Unread({ said }: { readonly said: string }): ReactElement {
    return (
        <div className="row">
            <Dot tone="bad" />
            <span className="tx">
                <b>{said}</b>
            </span>
        </div>
    );
}

// invariant: the needs band says only what was read: bones while waiting, the engine's sentence when it could not be
// read, then the now band, or the calm when nothing needs the owner now and nothing was just met.
function Needs({
    all,
    around,
    checked,
    needs,
    now,
}: {
    readonly all: number;
    readonly around: Around;
    readonly checked: string;
    readonly needs: Read<readonly Need[]>;
    readonly now: number;
}): ReactElement {
    const list = valueOf(needs);
    const present = useMemo(() => list?.filter((one) => one.band === 'now'), [list]);
    const gone = useGone(present);
    if (needs.kind !== 'read') {
        return (
            <Section title="Needs you">
                {needs.kind === 'unread' ? <Unread said={needs.said} /> : <div className="row" />}
            </Section>
        );
    }
    const stamp = stampOf(needs, now);
    const nowBand = present ?? [];
    if (nowBand.length === 0 && gone.length === 0) {
        const later = <Later around={around} needs={needs.value} />;
        return (
            <section aria-label="Needs you" className="sx calm">
                <div className="calmart">
                    <Ghost pose="sleep" size={120} />
                    <p className="verdict">{inOrder(all)}</p>
                    <span className="t3">{checked}</span>
                </div>
                {needs.value.some((one) => one.band !== 'now') ? (
                    <div className="blk">{later}</div>
                ) : null}
            </section>
        );
    }
    return (
        <Section
            description={stamp}
            title={nowBand.length > 0 ? `Needs you · ${String(nowBand.length)}` : 'Needs you'}
        >
            {gone.map((need) => (
                <GoneLine around={around} key={`gone-${need.id}`} need={need} />
            ))}
            {nowBand.map((need) => (
                <NeedLine around={around} key={need.id} need={need} />
            ))}
            <Later around={around} needs={needs.value} />
        </Section>
    );
}

// value: the verdict of a fleet in order, counted in words: one machine is not "all 1".
export function inOrder(all: number): string {
    if (all === 0) {
        return 'Nothing to check yet';
    }
    return all === 1 ? 'Your machine is in order' : `All ${String(all)} in order`;
}

export function CommandPost(): ReactElement {
    const { clock, fleet, open } = usePage();
    const view = useView();
    const act = useAct(view);
    const needs = useRead(fleet.needs);
    const health = valueOf(useRead(fleet.health));
    const rules = valueOf(useRead(fleet.rules));
    const journal = served(useRead(fleet.journal));
    const now = clock();
    const all = everyOne(view.devices);
    const around: Around = { act, names: namesOf(view.devices), open, operations: view.operations };
    return (
        <>
            <PageHead title="Command post" />
            <Needs
                all={all}
                around={around}
                checked={
                    isUnserved(health) ? 'Checks unavailable' : lastChecked(lastCheck(health), now)
                }
                needs={needs}
                now={now}
            />
            <Summary health={health} journal={journal} now={now} open={open} rules={rules} />
            <Rooms all={all} devices={view.devices} open={open} operations={view.operations} />
            <Spawn library={view.library} open={open} />
        </>
    );
}
