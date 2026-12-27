import { Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Rule } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { Choice } from '../../parts/choice.tsx';
import { useRead } from '../../shell/context.tsx';
import type { useAct } from './acting.ts';

// invariant: a caveat is drawn for a rule that is on, once for all those that share it. A rule that is off keeps it for a
// invariant: screen reader, and its confirmation says it before it is turned on.
export const warned = (rules: readonly Rule[], at: number): boolean => {
    const caveat = rules[at]?.caveat;
    return caveat !== undefined && rules.findIndex((one) => one.on && one.caveat === caveat) === at;
};

export function Caveat({
    drawn,
    id,
    said,
}: {
    readonly drawn: boolean;
    readonly id: string;
    readonly said: string | undefined;
}): null | ReactElement {
    return said === undefined ? null : (
        <span className={drawn ? 'caveat' : 'vh-only'} id={id}>
            {said}
        </span>
    );
}

const CHOICES = [
    ['inherit', 'Inherit'],
    ['on', 'On'],
    ['off', 'Off'],
] as const;

type GuestProps = {
    readonly id: string;
    readonly rulesFor: NonNullable<Fleet['rulesFor']>;
    readonly act: ReturnType<typeof useAct>['act'];
};

export function Guest({ id, rulesFor, act }: GuestProps): ReactElement {
    const follow = useMemo(() => rulesFor(id), [id, rulesFor]);
    const read = useRead(follow);
    const rules = read.kind === 'read' && !read.kept ? servedOf(read.value) : undefined;
    if (!rules) {
        return <p>{read.kind === 'unread' ? read.said : `Waiting for the rules on ${id}.`}</p>;
    }
    return (
        <Section
            description="Disk space and automatic deletion are set for all machines, and reach this one too."
            title={`Rules for ${id}`}
        >
            {rules.rules.map((rule, at) => {
                const choice = rule.inherited === true ? 'inherit' : rule.on ? 'on' : 'off';
                const ruleId = rule.id;
                return (
                    <div className="rrow" key={rule.sentence}>
                        <span className="rs">{rule.sentence}</span>
                        {rule.inherited === undefined || ruleId === undefined ? (
                            <span>Host only</span>
                        ) : (
                            <>
                                <span className="rl">{rule.on ? 'On' : 'Off'}</span>
                                <Choice
                                    choose={(picked) => {
                                        act({
                                            name: 'rules.choose',
                                            inputs: { choice: picked, machine: id, rule: ruleId },
                                        });
                                    }}
                                    label={rule.sentence}
                                    options={CHOICES}
                                    value={choice}
                                />
                            </>
                        )}
                        <Caveat
                            drawn={warned(rules.rules, at)}
                            id={`caveat-${String(at)}`}
                            said={rule.caveat}
                        />
                    </div>
                );
            })}
        </Section>
    );
}
