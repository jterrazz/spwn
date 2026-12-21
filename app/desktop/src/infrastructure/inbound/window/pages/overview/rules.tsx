import { Chip, PageHead, Section } from '@spwn/components/graphite';
import { useId, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import {servedOf} from '../../../../../application/fleet/read.ts';
import {machinesOf} from '../../overlays/read.ts';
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
    const [guest,pick]=useState('');
    const guests=machinesOf(view).filter(({device})=>device.local);
    const {rules}=view;
    const selected=guest===''||guests.some(({machine})=>machine.id===guest);
    const scope=fleet.rulesFor===undefined?null:(
        <label className="row">Rules for
        <select aria-label="Rules for" value={guest} onChange={event=>{pick(event.target.value);}}>
        <option value="">All machines</option>
        {!selected?<option value={guest}>{guest} · unavailable</option>:null}
        {guests.map(({machine})=><option key={machine.id} value={machine.id}>{machine.name} ({machine.id})</option>)}
        </select></label>
    );
    const hour = useRead(fleet.upkeep ?? noHour);
    if(guest!==''&&fleet.rulesFor!==undefined) return <>
        <PageHead title="Rules" />{scope}
        {selected?<Guest key={guest} id={guest} rulesFor={fleet.rulesFor} act={act}/>:<p>This machine is unavailable.</p>}
    </>;
    if (rules === undefined) {
        return (
            <>
                <PageHead title="Rules" />{scope}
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
            {scope}<Section title="Rules">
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

function Guest({id,rulesFor,act}:{readonly id:string;readonly rulesFor:NonNullable<Fleet['rulesFor']>;readonly act:ReturnType<typeof useAct>}):ReactElement{
    const follow=useMemo(()=>rulesFor(id),[id,rulesFor]);
    const read=useRead(follow);
    const rules=read.kind==='read'&&!read.kept?servedOf(read.value):undefined;
    if(!rules)return <p>{read.kind==='unread'?read.said:'Waiting for the rules on '+id+'.'}</p>;
    return <Section title={'Rules for '+id}>
        <p>Inherited rules follow All machines. Disk space and automatic deletion are controlled on the Mac. Check All machines for any automatic deletion that can affect this guest.</p>
        {rules.rules.map(rule=>{
            const choice=rule.inherited?'inherit':rule.on?'on':'off';
            const ruleId=rule.id;
            return <div key={rule.sentence} className="rrow">
                <span className="rs">{rule.sentence}</span>
                {rule.inherited===undefined||!ruleId?<span>Host only</span>:<>
                    <span className="rl">{rule.on?'On':'Off'}</span>
                    <select aria-label={rule.sentence} value={choice} onChange={event=>{act({name:'rules.choose',inputs:{machine:id,rule:ruleId,choice:event.target.value}});}}>
                        <option value="inherit">Inherit</option><option value="on">On</option><option value="off">Off</option>
                    </select>
                </>}
                {rule.caveat?<span className="caveat">{rule.caveat}</span>:null}
            </div>;
        })}
    </Section>;
}
