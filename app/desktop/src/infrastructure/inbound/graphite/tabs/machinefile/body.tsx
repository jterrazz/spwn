import { Ring, Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { Call } from '../../../../../application/fleet/model.ts';
import { Icon } from '../../parts/icons.tsx';
import type { Area, Detail, Line, Said, Seen, Setting, Value, Verb } from './seen.ts';

// value: what the body does when the owner presses something: ask an act, choose Apply or Keep for a program, open
// value: an overlay it does not own, or another page.
export type Pressed = {
    readonly act: (call: Call) => void;
    readonly built: (call: Call) => boolean;
    readonly edit: (verb: Extract<Verb, { kind: 'edit' }>, opener: HTMLElement) => void;
    readonly go: (route: string) => void;
    readonly pick: (name: string, apply: boolean) => void;
    readonly picked: (name: string) => boolean;
    readonly why: (setting: Setting, opener: HTMLElement) => void;
};

// value: what the owner unfolded: settings by key, areas by title, and the technical detail.
export type Unfolded = {
    readonly areas: ReadonlySet<string>;
    readonly detail: boolean;
    readonly settings: ReadonlySet<string>;
    readonly toggle: (what: string) => void;
};

function Act({
    call,
    className,
    children,
    pressed,
}: {
    readonly call: Call;
    readonly children: ReactNode;
    readonly className: string;
    readonly pressed: Pressed;
}): ReactElement {
    const built = pressed.built(call);
    return (
        <button
            className={className}
            disabled={!built}
            onClick={() => {
                pressed.act(call);
            }}
            title={built ? undefined : 'Not built yet'}
            type="button"
        >
            {children}
        </button>
    );
}

function VerbOf({ pressed, verb }: { readonly pressed: Pressed; readonly verb: Verb }): ReactElement {
    switch (verb.kind) {
        case 'act': {
            return (
                <Act call={verb.call} className={verb.hover ? 'btn sm ghost hvb' : 'btn sm'} pressed={pressed}>
                    {verb.label}
                </Act>
            );
        }
        case 'edit': {
            return (
                <button
                    className="btn sm ghost hvb"
                    onClick={(event) => {
                        pressed.edit(verb, event.currentTarget);
                    }}
                    type="button"
                >
                    {verb.label}
                </button>
            );
        }
        case 'pick': {
            const on = pressed.picked(verb.name);
            return (
                <div aria-label={verb.name} className="seg" role="group">
                    <button
                        aria-pressed={on}
                        onClick={() => {
                            pressed.pick(verb.name, true);
                        }}
                        type="button"
                    >
                        Apply
                    </button>
                    <button
                        aria-pressed={!on}
                        onClick={() => {
                            pressed.pick(verb.name, false);
                        }}
                        type="button"
                    >
                        Keep
                    </button>
                </div>
            );
        }
        default: {
            const { route } = verb;
            return (
                <span className="t3 small">
                    In{' '}
                    {route === undefined ? (
                        verb.where
                    ) : (
                        <button
                            className="lnk"
                            onClick={() => {
                                pressed.go(route);
                            }}
                            type="button"
                        >
                            {verb.where}
                        </button>
                    )}
                </span>
            );
        }
    }
}

function CheckOf({ said }: { readonly said: Said }): ReactElement {
    switch (said.kind) {
        case 'pass': {
            return (
                <span className="ck pass" title={said.title}>
                    <Icon name="check" />
                    <span className="vh-only">Passed</span>
                </span>
            );
        }
        case 'checking': {
            return (
                <span className="ck">
                    <i className="dot" data-tone="busy" />
                    <span className="w t2">Checking…</span>
                </span>
            );
        }
        case 'unread': {
            return (
                <span className="ck">
                    <i className="dot" data-tone="off" />
                    <span className="w t3">{said.said}</span>
                </span>
            );
        }
        default: {
            return (
                <span className="ck">
                    <i className="dot" data-tone="warn" />
                    <span className="w">
                        <b>Failed</b>
                        {said.read === undefined ? null : (
                            <>
                                {' '}
                                <span className="t2">{`· ${said.read}`}</span>
                            </>
                        )}
                    </span>
                </span>
            );
        }
    }
}

function ValueOf({ value }: { readonly value: Value }): ReactElement {
    if (value.kind === 'diff') {
        return (
            <span className="v diff">
                {value.have} <span className="to">→</span> {value.want}
            </span>
        );
    }
    return <span className="v">{value.text}</span>;
}

function DetailOf({ detail, pressed }: { readonly detail: Detail; readonly pressed: Pressed }): ReactElement {
    return (
        <dl className="sdet">
            <dt>Expected</dt>
            <dd>{detail.expected}</dd>
            <dt>Read</dt>
            <dd>{detail.read}</dd>
            <dt>How</dt>
            <dd className="mono">{detail.how}</dd>
            <dt>When</dt>
            <dd>{detail.when}</dd>
            <dt>Declared at</dt>
            <dd className="mono">{detail.declared}</dd>
            <div className="acts">
                {detail.againOff ? (
                    <button className="btn sm" disabled type="button">
                        Check again
                    </button>
                ) : (
                    <Act call={detail.again} className="btn sm" pressed={pressed}>
                        Check again
                    </Act>
                )}
                {detail.verb === undefined ? null : <VerbOf pressed={pressed} verb={detail.verb} />}
            </div>
        </dl>
    );
}

function SettingRow({
    pressed,
    setting,
    unfolded,
}: {
    readonly pressed: Pressed;
    readonly setting: Setting;
    readonly unfolded: Unfolded;
}): ReactElement {
    const open = unfolded.settings.has(setting.key);
    return (
        <>
            <div className="srow">
                <button
                    aria-expanded={open}
                    className="sn"
                    onClick={() => {
                        unfolded.toggle(`setting:${setting.key}`);
                    }}
                    type="button"
                >
                    <span className="x">
                        <Icon name="chev" />
                    </span>
                    {setting.name}
                </button>
                <span className="sv">
                    <ValueOf value={setting.value} />
                    <button
                        aria-haspopup="dialog"
                        aria-label={setting.origin.label}
                        className={setting.origin.glyph === 'pen' ? 'og here' : 'og'}
                        onClick={(event) => {
                            pressed.why(setting, event.currentTarget);
                        }}
                        title={setting.origin.label}
                        type="button"
                    >
                        <Icon name={setting.origin.glyph} />
                    </button>
                </span>
                <CheckOf said={setting.check} />
                <span className="sverb">
                    {setting.verb === undefined ? null : <VerbOf pressed={pressed} verb={setting.verb} />}
                </span>
            </div>
            {open ? <DetailOf detail={setting.detail} pressed={pressed} /> : null}
        </>
    );
}

function AreaOf({
    area,
    machine,
    pressed,
    unfolded,
}: {
    readonly area: Area;
    readonly machine: string;
    readonly pressed: Pressed;
    readonly unfolded: Unfolded;
}): ReactElement {
    const open = unfolded.areas.has(area.title);
    const row = (setting: Setting): ReactElement => (
        <SettingRow key={setting.key} pressed={pressed} setting={setting} unfolded={unfolded} />
    );
    return (
        <Section
            {...(area.chosen === undefined
                ? {}
                : { action: <span className="t2 small">{area.chosen}</span> })}
            title={area.title}
        >
            {area.open.map(row)}
            {area.folded.length > 0 ? (
                <>
                    <button
                        aria-expanded={open}
                        className="later fold"
                        onClick={() => {
                            unfolded.toggle(`area:${area.title}`);
                        }}
                        type="button"
                    >
                        <Icon name={open ? 'down' : 'chev'} />
                        <span>{`${String(area.folded.length)} pass`}</span>
                        <span className="okg">
                            <Icon name="check" />
                        </span>
                    </button>
                    {open ? area.folded.map(row) : null}
                </>
            ) : null}
            {area.extras.map((extra) => (
                <div className="extra" key={extra.name}>
                    <span className="tx">
                        Also on this machine, not declared: <b>{extra.name}</b>{' '}
                        <span className="mono t3">{extra.have}</span>
                    </span>
                    <Act
                        call={{ inputs: { keep: extra.name, machines: [machine] }, name: 'machinefile.apply' }}
                        className="btn sm ghost"
                        pressed={pressed}
                    >
                        Keep…
                    </Act>
                    <Act
                        call={{ inputs: { machines: [machine], remove: extra.name }, name: 'machinefile.apply' }}
                        className="btn sm"
                        pressed={pressed}
                    >
                        Remove…
                    </Act>
                </div>
            ))}
        </Section>
    );
}

function LineFacts({ kept, line }: { readonly kept: string | undefined; readonly line: Line }): ReactElement {
    const stamped = kept === undefined ? null : <span className="mono t3">{kept}</span>;
    switch (line.kind) {
        case 'ring': {
            return (
                <div className="tt">
                    <Ring failing={line.failing} pass={line.pass} total={line.total} />
                    <span className="mono">{`${String(line.pass)}/${String(line.total)}`}</span>
                    <span className="t3">
                        checked{' '}
                        <time dateTime={line.iso} title={line.title}>
                            {line.at}
                        </time>
                    </span>
                    {stamped}
                </div>
            );
        }
        case 'checking': {
            return (
                <div className="tt">
                    <i className="dot" data-tone="busy" />
                    <span className="t2">Checking…</span>
                </div>
            );
        }
        case 'refused': {
            return (
                <div className="tt">
                    <i className="dot" data-tone="bad" />
                    <span>{line.said}</span>
                    {stamped}
                </div>
            );
        }
        case 'off': {
            return (
                <div className="tt">
                    <i className="dot" data-tone="off" />
                    <span className="mono">—</span>
                    <span className="t3">{line.said}</span>
                    {stamped}
                </div>
            );
        }
        default: {
            return (
                <div className="tt">
                    <i className="dot" data-tone="off" />
                    <span className="mono">—</span>
                    {line.said === undefined ? null : <span className="t3">{line.said}</span>}
                    {stamped}
                </div>
            );
        }
    }
}

// value: the Machinefile tab (F6 A): the ring line, every area with its failing settings open and its passing ones
// value: folded, the programs installed by hand, and the technical detail (demo v9, p-machine.js `mMachinefile`).
export function MachinefileBody({
    pressed,
    seen,
    unfolded,
}: {
    readonly pressed: Pressed;
    readonly seen: Seen;
    readonly unfolded: Unfolded;
}): ReactElement {
    const { library, machine, technical } = seen;
    const check: Call = { inputs: { machine }, name: 'checks.run' };
    const change: Call = { inputs: { machine }, name: 'machinefile.follow' };
    return (
        <>
            <div className="mfline">
                <LineFacts kept={seen.kept} line={seen.line} />
                <div className="acts">
                    {seen.checkNow.off ? (
                        <button className="btn sm" disabled type="button">
                            {seen.checkNow.label}
                        </button>
                    ) : (
                        <Act call={check} className="btn sm" pressed={pressed}>
                            {seen.checkNow.label}
                        </Act>
                    )}
                    {seen.change ? (
                        <Act call={change} className="btn sm" pressed={pressed}>
                            Change…
                        </Act>
                    ) : null}
                </div>
            </div>
            {seen.areas.map((area) => (
                <AreaOf area={area} key={area.title} machine={machine} pressed={pressed} unfolded={unfolded} />
            ))}
            {technical === undefined ? null : (
                <>
                    <button
                        aria-expanded={unfolded.detail}
                        className="disc"
                        onClick={() => {
                            unfolded.toggle('detail');
                        }}
                        type="button"
                    >
                        {`${unfolded.detail ? 'Hide' : 'Show'} the technical detail`}
                    </button>
                    {unfolded.detail ? (
                        <Section
                            {...(library === undefined
                                ? {}
                                : {
                                      action: (
                                          <button
                                              className="btn sm"
                                              onClick={() => {
                                                  pressed.go(`library/${library}`);
                                              }}
                                              type="button"
                                          >
                                              Open its Machinefile
                                          </button>
                                      ),
                                  })}
                            title="Technical detail"
                        >
                            <pre className="code">{technical.join('\n')}</pre>
                        </Section>
                    ) : null}
                </>
            )}
        </>
    );
}
