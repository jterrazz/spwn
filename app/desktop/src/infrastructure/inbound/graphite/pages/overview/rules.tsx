import { Chip, PageHead, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Rule } from '../../../../../application/fleet/model.ts';
import { hm, plural } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useFleet, useRead } from '../../shell/fleeted.tsx';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';
import { useAct, useView } from './acting.ts';
import { served } from './post.ts';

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
    return (
        <div className="rrow">
            <span className="rs">{rule.sentence}</span>
            <span className="rl">
                {ran ? (
                    <button
                        className="lnk"
                        onClick={() => {
                            open({ page: 'journal', query: { rule: String(at) } });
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
                aria-label={rule.sentence}
                className="swt"
                onClick={act}
                role="switch"
                type="button"
            />
        </div>
    );
}

const CHANGE = { color: 'var(--t2)' } as const;

// invariant: a rule is switched only through a confirmation, its call naming the rule by its place counted from one;
// while no source serves the rules the page draws a dash.
export function Rules(): ReactElement {
    const { fleet } = useFleet();
    const { open } = useNavigation();
    const announce = useAnnounce();
    const act = useAct(useView());
    const rules = served(useRead(fleet.rules));
    if (rules === undefined) {
        return (
            <>
                <PageHead title="Rules" />
                <Section title="Rules">
                    <div className="row">
                        <span className="t3">—</span>
                    </div>
                </Section>
            </>
        );
    }
    const on = rules.rules.filter((rule) => rule.on).length;
    return (
        <>
            <PageHead
                sub={
                    <>
                        {`${String(on)} of ${String(rules.rules.length)} on · Nightly upkeep runs at ${rules.upkeep} · `}
                        <button
                            className="lnk"
                            onClick={() => {
                                announce('Choosing the upkeep time is not built yet.');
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
