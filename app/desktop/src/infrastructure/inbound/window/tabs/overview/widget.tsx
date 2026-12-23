import { Button, Dot } from '@spwn/components/graphite';
import type { CSSProperties, ReactElement } from 'react';

import type { Acting } from '../../pages/machine/acting.ts';
import { barStyle } from '../../parts/activity.ts';
import { Reading } from '../../parts/number.tsx';
import { usePage } from '../../shell/context.tsx';
import { isUnknown } from './body.ts';
import type { Body, Widget } from './widgets.ts';

function Spark({
    body,
    load,
}: {
    readonly body: Extract<Body, { kind: 'figure' }>;
    readonly load: boolean;
}): null | ReactElement {
    return body.spark === undefined ? null : (
        <div aria-hidden="true" className="spark">
            {load && body.unscaled !== true ? (
                <span className="scale-line" style={{ bottom: '33.333%' }}>
                    <span>100%</span>
                </span>
            ) : null}
            {body.spark.map((bar, at) => (
                <i className={bar.height === 0 ? 'gap' : bar.tint} key={at} style={barStyle(bar)} />
            ))}
        </div>
    );
}
function Value({
    body,
    load,
}: {
    readonly body: Extract<Body, { kind: 'figure' }>;
    readonly load: boolean;
}): ReactElement {
    const reading =
        body.figure !== undefined && /^\d+$/u.test(body.figure) ? (
            <Reading value={Number(body.figure)} />
        ) : (
            body.figure
        );
    return (
        <>
            <div
                className={body.figure === undefined ? 'fig none' : 'fig'}
                style={body.verdict === true ? { font: 'var(--f-verdict)' } : undefined}
            >
                {load && body.strain !== undefined ? (
                    <>
                        <span className="strained" data-strain={body.strain}>
                            {body.strain}
                        </span>
                        <small>
                            {reading}
                            {body.unit}
                        </small>
                    </>
                ) : (
                    (reading ?? '—')
                )}
                {load || body.unit === undefined || body.figure === undefined ? null : (
                    <small>{body.unit}</small>
                )}
            </div>
        </>
    );
}
function Figure({
    load,
    acting,
    body,
}: {
    readonly acting: Acting;
    readonly body: Extract<Body, { kind: 'figure' }>;
    readonly load: boolean;
}): ReactElement {
    const { act } = body;
    return (
        <>
            <Value body={body} load={load} />
            {body.line === undefined ? null : <div className="mt">{body.line}</div>}
            <Spark body={body} load={load} />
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

function BodyOf({
    acting,
    body,
    load,
}: {
    readonly acting: Acting;
    readonly body: Body;
    readonly load: boolean;
}): ReactElement {
    if (body.kind === 'figure') {
        return <Figure acting={acting} body={body} load={load} />;
    }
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
    const unknown = isUnknown(widget.body);
    const spans: CSSProperties & Record<'--w' | '--wm' | '--wp', number> = {
        '--w': widget.w,
        '--wm': widget.wm,
        '--wp': widget.wp,
    };
    return (
        <section
            aria-label={widget.title}
            className={['wg', widget.figure && 'fw', widget.dim && 'dim', unknown && 'bare']
                .filter(Boolean)
                .join(' ')}
            data-widget={widget.key}
            style={spans}
        >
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
                {unknown ? (
                    <span className="by" title={`${widget.title}: unknown`}>
                        —
                    </span>
                ) : widget.by === undefined && widget.aged === undefined ? null : (
                    <span className="by">{widget.aged ?? widget.by}</span>
                )}
            </div>
            {unknown ? null : (
                <BodyOf acting={acting} body={widget.body} load={widget.title === 'Load'} />
            )}
        </section>
    );
}
