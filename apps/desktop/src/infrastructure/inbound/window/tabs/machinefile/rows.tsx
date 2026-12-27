import { Fragment } from 'react';
import type { ReactElement } from 'react';

import { Icon } from '../../parts/icons.tsx';
import { Worded } from '../../parts/worded.tsx';
import type { Pressed, Unfolded } from './pressed.ts';
import type { Detail, Said, Setting, Value } from './seen.ts';
import { Act, VerbOf } from './verbs.tsx';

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
        case 'note':
        case 'unread': {
            return (
                <span className="ck">
                    <i className="dot" data-tone="off" />
                    <span className="w t3">
                        <Worded said={said.said} />
                    </span>
                </span>
            );
        }
        default: {
            return (
                <span className="ck">
                    <i className="dot" data-tone="warn" />
                    <span className="w">
                        <b>{said.word ?? 'Failed'}</b>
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

function Told({
    name,
    said,
}: {
    readonly name: string;
    readonly said: string | undefined;
}): null | ReactElement {
    return said === undefined ? null : (
        <>
            <dt>{name}</dt>
            <dd>
                <Worded said={said} />
            </dd>
        </>
    );
}

function DetailOf({
    detail,
    pressed,
}: {
    readonly detail: Detail;
    readonly pressed: Pressed;
}): ReactElement {
    if (detail.facts !== undefined) {
        return (
            <dl className="sdet">
                {detail.facts.map(([name, said]) => (
                    <Fragment key={name}>
                        <dt>{name}</dt>
                        <dd>{said}</dd>
                    </Fragment>
                ))}
            </dl>
        );
    }
    return (
        <dl className="sdet">
            <Told name="Why" said={detail.why} />
            <dt>Expected</dt>
            <dd>{detail.expected}</dd>
            <dt>Read</dt>
            <dd>{detail.read}</dd>
            <dt>How</dt>
            <dd className="mono">{detail.how}</dd>
            {detail.when === undefined ? null : (
                <>
                    <dt>When</dt>
                    <dd>{detail.when}</dd>
                </>
            )}
            <dt>Declared at</dt>
            <dd className="mono">{detail.declared}</dd>
            <Told name="If that is not enough" said={detail.otherwise} />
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

function OriginOf({
    pressed,
    setting,
}: {
    readonly pressed: Pressed;
    readonly setting: Setting;
}): ReactElement {
    return (
        <button
            aria-haspopup="dialog"
            aria-label={setting.origin.label}
            className="og"
            onClick={(event) => {
                pressed.why(setting, event.currentTarget);
            }}
            title={setting.origin.label}
            type="button"
        >
            <Icon name={setting.origin.glyph} />
        </button>
    );
}

export function SettingRow({
    pressed,
    setting,
    unfolded,
}: {
    readonly pressed: Pressed;
    readonly setting: Setting;
    readonly unfolded: Unfolded;
}): ReactElement {
    const open = unfolded.settings.has(setting.key);
    // value: where a value comes from is drawn beside a value, never alone.
    const valued = setting.value.kind === 'diff' || setting.value.text !== '';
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
                    {valued && setting.detail.facts === undefined ? (
                        <OriginOf pressed={pressed} setting={setting} />
                    ) : null}
                </span>
                <CheckOf said={setting.check} />
                <span className="sverb">
                    {setting.verb === undefined ? null : (
                        <VerbOf pressed={pressed} verb={setting.verb} />
                    )}
                </span>
            </div>
            {open ? <DetailOf detail={setting.detail} pressed={pressed} /> : null}
        </>
    );
}
