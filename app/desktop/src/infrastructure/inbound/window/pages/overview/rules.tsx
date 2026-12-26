import { Chip, PageHead } from '@spwn/components/graphite';
import { memo, useId, useState } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Rule } from '../../../../../application/fleet/model.ts';
import { hm, plural } from '../../../../../application/fleet/said.ts';
import { alike } from '../../../../../application/fleet/same.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { machinesOf } from '../../overlays/read.ts';
import { Cut } from '../../parts/dated.tsx';
import { Refusal } from '../../parts/refused.tsx';
import { useSteady } from '../../parts/steady.ts';
import { usePage, useRead } from '../../shell/context.tsx';
import { useAct, useView } from './acting.ts';
import { Caveat, Guest, warned } from './guest.tsx';

// value: a rule's last run as its row says it: not run yet, or when, on how many, and what was retried or failed. The
// value: switch alone says that a rule is off.
export function lastOf(rule: Rule): string | undefined {
    if (!rule.on) {
        return undefined;
    }
    if (rule.last === undefined) {
        return 'Has not run yet';
    }
    const { at, count, failed, retried } = rule.last;
    const on = plural(count, rule.kind === 'Blocks' ? 'spawn' : 'machine');
    const more = `${retried === undefined ? '' : ` · ${String(retried)} retried`}${failed === undefined ? '' : ` · ${String(failed)} failed`}`;
    return `Last ran ${hm(at)} on ${on}${more}`;
}

function RuleOf({
    act,
    at,
    drawn,
    open,
    rule,
}: {
    readonly act: ReturnType<typeof useAct>['act'];
    readonly at: number;
    readonly drawn: boolean;
    readonly open: (route: Route) => void;
    readonly rule: Rule;
}): ReactElement {
    const said = lastOf(rule);
    const description = useId();
    return (
        <div className="rrow">
            <span className="rs">{rule.sentence}</span>
            {said === undefined ? null : (
                <span className="rl">
                    {rule.last === undefined ? (
                        said
                    ) : (
                        <button
                            className="lnk"
                            onClick={() => {
                                open({ page: 'journal', query: { rule: rule.id ?? String(at) } });
                            }}
                            type="button"
                        >
                            {said}
                        </button>
                    )}
                </span>
            )}
            <Chip>{rule.kind}</Chip>
            <button
                aria-checked={rule.on}
                aria-describedby={rule.caveat === undefined ? undefined : description}
                aria-label={rule.sentence}
                className="swt"
                onClick={() => {
                    act({
                        inputs: { rule: String(at + 1) },
                        name: rule.on ? 'rules.disable' : 'rules.enable',
                    });
                }}
                role="switch"
                type="button"
            />
            <Caveat drawn={drawn} id={description} said={rule.caveat} />
        </div>
    );
}

// invariant: a rule is drawn again only when what it says changed, whatever became of the others.
const RuleRow = memo(RuleOf, alike);

const noHour = () => () => undefined;
const CHANGE = { color: 'var(--t2)' } as const;

// invariant: a rule is switched only through a confirmation, its call naming the rule by its place counted from one;
// while no source serves the rules the page says so in words.
export function Rules(): ReactElement {
    const { fleet, open } = usePage();

    const view = useView();
    const { act, refused } = useAct(view);
    const [guest, pick] = useState('');
    const { rules } = view;
    const { scope: picker, selected } = selector({ view, fleet, guest, pick });
    const scope = (
        <>
            {picker}
            <Refusal refused={refused} />
        </>
    );
    const hour = useRead(fleet.upkeep ?? noHour);
    if (guest !== '' && fleet.rulesFor !== undefined) {
        return (
            <>
                <PageHead sub={<Cut />} title="Rules" />
                {scope}
                {selected ? (
                    <Guest act={act} id={guest} key={guest} rulesFor={fleet.rulesFor} />
                ) : (
                    <p>This machine is unavailable.</p>
                )}
            </>
        );
    }
    if (rules === undefined) {
        return (
            <>
                <PageHead sub={<Cut />} title="Rules" />
                {scope}
                <div className="row">
                    <span className="t3">
                        The rules are not read yet, so none can be switched here.
                    </span>
                </div>
            </>
        );
    }
    return <Global act={act} hour={hour} open={open} rules={rules} scope={scope} />;
}

function Global({
    rules,
    scope,
    hour,
    open,
    act,
}: {
    readonly rules: NonNullable<ReturnType<typeof useView>['rules']>;
    readonly scope: null | ReactElement;
    readonly hour: ReturnType<typeof useRead<string>>;
    readonly open: ReturnType<typeof usePage>['open'];
    readonly act: ReturnType<typeof useAct>['act'];
}): ReactElement {
    const overlays = useOverlays();
    const [steady, opened] = [useSteady(act), useSteady(open)];
    const on = rules.rules.filter((rule) => rule.on).length;
    return (
        <>
            <PageHead
                sub={
                    <Cut>
                        {`${String(on)} of ${String(rules.rules.length)} on · Nightly upkeep runs at ${hour.kind === 'read' ? hour.value : rules.upkeep} · `}
                        <button
                            className="lnk"
                            onClick={(event) => {
                                overlays.upkeep(event.currentTarget);
                            }}
                            style={CHANGE}
                            type="button"
                        >
                            Change…
                        </button>
                    </Cut>
                }
                title="Rules"
            />
            {scope}
            <div className="blk">
                {rules.rules.map((rule, at) => (
                    <RuleRow
                        act={steady}
                        at={at}
                        drawn={warned(rules.rules, at)}
                        key={rule.sentence}
                        open={opened}
                        rule={rule}
                    />
                ))}
            </div>
        </>
    );
}

function selector({
    view,
    fleet,
    guest,
    pick,
}: {
    readonly view: ReturnType<typeof useView>;
    readonly fleet: Fleet;
    readonly guest: string;
    readonly pick: (id: string) => void;
}) {
    const guests = machinesOf(view).filter(({ device }) => device.local);

    const selected = guest === '' || guests.some(({ machine }) => machine.id === guest);
    const scope =
        fleet.rulesFor === undefined ? null : (
            <label className="row" style={{ border: 0, padding: 0 }}>
                Rules for
                <select
                    aria-label="Rules for"
                    onChange={(event) => {
                        pick(event.target.value);
                    }}
                    value={guest}
                >
                    <option value="">All machines</option>
                    {selected ? null : <option value={guest}>{guest} · unavailable</option>}
                    {guests.map(({ machine }) => (
                        <option key={machine.id} value={machine.id}>
                            {machine.name}
                        </option>
                    ))}
                </select>
            </label>
        );

    return { scope, selected };
}
