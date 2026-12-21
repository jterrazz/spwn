import { Button, Dot } from '@spwn/components/graphite';
import type { CSSProperties, ReactElement } from 'react';

import { gb } from '../../../../../application/fleet/said.ts';
import type { Acting } from '../../pages/machine/acting.ts';
import { usePage } from '../../shell/context.tsx';
import type { Body, Widget } from './widgets.ts';

function Figure({
    acting,
    body,
}: {
    readonly acting: Acting;
    readonly body: Extract<Body, { kind: 'figure' }>;
}): ReactElement {
    const { act } = body;
    return (
        <>
            <div
                className={body.figure === undefined ? 'fig none' : 'fig'}
                style={body.verdict === true ? { font: 'var(--f-verdict)' } : undefined}
            >
                {body.figure ?? '—'}
                {body.unit === undefined || body.figure === undefined ? null : (
                    <small>{body.unit}</small>
                )}
            </div>
            {body.line === undefined ? null : <div className="mt">{body.line}</div>}
            {body.spark === undefined ? null : (
                <div aria-hidden="true" className="spark">
                    {body.spark.map((bar, at) => (
                        <i
                            className={bar.high ? 'hi' : undefined}
                            key={at}
                            style={
                                bar.height === 0
                                    ? { visibility: 'hidden' }
                                    : { height: `${String(bar.height)}%` }
                            }
                        />
                    ))}
                </div>
            )}
            {body.bar === undefined ? null : (
                <div className="share foot" style={{ height: '4px' }}>
                    <i
                        style={{
                            backgroundColor: body.bar.warn ? 'var(--warn)' : 'var(--t3)',
                            width: `${String(body.bar.width)}%`,
                        }}
                    />
                </div>
            )}
            {act === undefined ? null : (
                <div className="foot">
                    <Button
                        disabled={acting.closed(act.call)}
                        press={() => {
                            acting.run(act.call);
                        }}
                        small
                    >
                        {act.label}
                    </Button>
                </div>
            )}
        </>
    );
}

function BodyOf({ acting, body }: { readonly acting: Acting; readonly body: Body }): ReactElement {
    if (body.kind === 'figure') {
        return <Figure acting={acting} body={body} />;
    }
    if (body.kind === 'said') {
        return (
            <>
                <div className="st" style={{ whiteSpace: 'normal' }}>
                    <Dot tone={body.tone} />
                    {body.text}
                </div>
                <div className="mt">{body.line}</div>
            </>
        );
    }
    const { kept } = body;
    return (
        <>
            <div className="fig">
                {body.figure}
                <small>{body.unit}</small>
            </div>
            <div className="share big">
                {body.segments.map((one) => (
                    <i
                        key={one.name}
                        style={{
                            backgroundColor: `var(${one.colour})`,
                            width: `${String(one.width)}%`,
                        }}
                        title={`${one.name} · ${gb(one.size)}`}
                    />
                ))}
                <i style={{ background: 'none', flex: 1 }} />
                {kept === undefined ? null : (
                    <i
                        className="rs"
                        style={{ width: `${String(kept.width)}%` }}
                        title={`kept for macOS · ${gb(kept.size)}`}
                    />
                )}
            </div>
            <div className="legend">
                {body.segments.map((one) => (
                    <span key={one.name}>
                        <i style={{ background: `var(${one.colour})` }} />
                        {one.name} <b>{gb(one.size)}</b>
                    </span>
                ))}
                {kept === undefined ? null : (
                    <span>
                        <i className="rs" style={{ backgroundColor: 'var(--s3)' }} />
                        macOS <b>{gb(kept.size)}</b>
                    </span>
                )}
            </div>
        </>
    );
}

export function WidgetBox({
    acting,
    place,
    widget,
}: {
    readonly acting: Acting;
    readonly place: string;
    readonly widget: Widget;
}): ReactElement {
    const { open } = usePage();
    const spans: CSSProperties & Record<'--w' | '--wm' | '--wp', number> = {
        '--w': widget.w,
        '--wm': widget.wm,
        '--wp': widget.wp,
    };
    return (
        <section aria-label={widget.title} className={widget.figure ? 'wg fw' : 'wg'} style={spans}>
            <div className="wgh">
                <button
                    className="wt"
                    onClick={() => {
                        open({ machine: place, page: 'machine', tab: widget.tab });
                    }}
                    title={`Open the ${widget.by ?? widget.title} tab`}
                    type="button"
                >
                    {widget.title}
                </button>
                {widget.by === undefined ? null : <span className="by">{widget.by}</span>}
            </div>
            <BodyOf acting={acting} body={widget.body} />
        </section>
    );
}
