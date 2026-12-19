import { Chip, PageHead, Section } from '@spwn/components/graphite';
import { useId } from 'react';
import type { ReactElement } from 'react';

import type { Rule } from '../../../../../application/fleet/model.ts';
import { hm, plural } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { useAct, useView } from './acting.ts';

// value: a rule's last run as its row says it: off, not run yet, or when, on how many, and what was retried or failed.
export function lastOf(rule: Rule): string {
    if (!rule.on) {
        return 'Off';
    }
    if (rule.last === undefined) {
        return 'Has not run yet';
    }
    const { at, count, failed, retried } = rule.last;
    const on = plural(count, rule.kind === 'Blocks' ? 'spawn' : 'machine');
    const more = `${retried === undefined ? '' : ` · ${String(retried)} retried`}${failed === undefined ? '' : ` · ${String(failed)} failed`}`;
    return `Last ran ${hm(at)} on ${on}${more}`;
}

function RuleRow({
    act,
    at,
    open,
    rule,
}: {
    readonly act: () => void;
    readonly at: number;
    readonly open: (route: Route) => void;
    readonly rule: Rule;
}): ReactElement {
    const said = lastOf(rule);
    const ran = rule.on && rule.last !== undefined;
    const description = useId();
    return (
        <div className="rrow">
            <span className="rs">{rule.sentence}</span>
            <span className="rl">
                {ran ? (
                    <button
                        className="lnk"
                        onClick={() => {
                            open({ page: 'journal', query: { rule: rule.id ?? String(at) } });
                        }}
                        type="button"
                    >
                        {said}
                    </button>
                ) : (
                    said
                )}
            </span>
            <Chip>{rule.kind}</Chip>
            <button
                aria-checked={rule.on}
                aria-describedby={rule.caveat === undefined ? undefined : description}
                aria-label={rule.sentence}
                className="swt"
                onClick={act}
                role="switch"
                type="button"
            />
            {rule.caveat === undefined ? null : (
                <span className="caveat" id={description}>
                    {rule.caveat}
                </span>
            )}
        </div>
    );
}

const noHour = () => () => undefined;
const CHANGE = { color: 'var(--t2)' } as const;

// invariant: a rule is switched only through a confirmation, its call naming the rule by its place counted from one;
// while no source serves the rules the page says so in words.
export function Rules(): ReactElement {
    const { fleet, open } = usePage();
    const overlays = useOverlays();
    const view = useView();
    const act = useAct(view);
    const { rules } = view;
    const hour = useRead(fleet.upkeep ?? noHour);
    if (rules === undefined) {
        return (
            <>
                <PageHead title="Rules" />
                <div className="row">
                    <span className="t3">
                        The rules are not read yet, so none can be switched here.
                    </span>
                </div>
            </>
        );
    }
    const on = rules.rules.filter((rule) => rule.on).length;
    return (
        <>
            <PageHead
                sub={
                    <>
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
                    </>
                }
                title="Rules"
            />
            <Section title="Rules">
                {rules.rules.map((rule, at) => (
                    <RuleRow
                        act={() => {
                            act({
                                inputs: { rule: String(at + 1) },
                                name: rule.on ? 'rules.disable' : 'rules.enable',
                            });
                        }}
                        at={at}
                        key={rule.sentence}
                        open={open}
                        rule={rule}
                    />
                ))}
            </Section>
        </>
    );
}
