import { Gauge, Trace } from '@spwn/components/graphite';
import { Computer } from '@window/computer.tsx';
import { Mark } from '@window/marks.tsx';
import { useState } from 'react';

import { index, stories } from './catalogue';
import { flows } from './flows';
import { destination } from './review-location';
import { themes } from './themes';

const total = stories.reduce((n, x) => n + 1 + Object.keys(x.story.states).length, 0);
const bars = [
    18, 24, 16, 18, 24, 30, 29, 31, 42, 35, 39, 29, 23, 17, 16, 16, 14, 15, 30, 38, 53, 60, 72, 76,
    108, 116, 94, 83, 59, 48, 30, 34, 26, 29, 19, 13, 16, 14, 20, 20, 16, 26, 34, 35, 27, 32, 44,
    56, 41, 48, 33, 38, 28, 25, 24, 18,
];
function QuickLinks() {
    return (
        <div className="ds-scenarios">
            {(
                [
                    ['New machine', 'Dialogs', 'draft'],
                    ['Command menu', 'Dialogs', 'preferences'],
                    ['Guest allocations', 'Machines', 'stack'],
                    ['Activity', 'Extensions', 'pulse'],
                    ['Editor', 'Machinefiles', 'shelf'],
                    ['Journal', 'Settings', 'journal'],
                ] as const
            ).map(([name, group, mark]) => (
                <button
                    key={name}
                    onClick={() => {
                        const item = index.find((x) => x.group === group && x.name === name);
                        if (item) {
                            destination(item.id);
                        }
                    }}
                    type="button"
                >
                    <Mark name={mark} />
                    <span>{name}</span>↗
                </button>
            ))}
        </div>
    );
}
function Instruments() {
    return (
        <div className="ds-grid">
            <button
                onClick={() => {
                    destination('kit/trace');
                }}
                type="button"
            >
                <span>CPU load</span>
                <strong>18%</strong>
                <Trace series={{ bars, high: [24, 25] }} />
            </button>
            <button
                onClick={() => {
                    destination('kit/gauge');
                }}
                type="button"
            >
                <span>Memory</span>
                <Gauge ratio={0.625} />
            </button>
            <button
                onClick={() => {
                    destination('tokens');
                }}
                type="button"
            >
                <span>Theme & tokens</span>
                <div className="ds-paints">
                    {['t1', 't3', 'subtle', 'cpu', 'memory', 'disk', 'amber'].map((k) => (
                        <i key={k} style={{ background: `var(--${k})` }} />
                    ))}
                </div>
                <p>Color, type, shape and motion</p>
            </button>
        </div>
    );
}
export function Overview() {
    return (
        <div className="ds-home">
            <div className="ds-lead">
                <div>
                    <small>Spwn / React DOM</small>
                    <h1>Design system</h1>
                    <p>
                        {stories.length} components · {total} states · {flows.length} app scenarios
                    </p>
                    <button
                        className="btn pri"
                        onClick={() => {
                            destination('spwn/machine-overview');
                        }}
                        type="button"
                    >
                        Explore the machine view <span>↗</span>
                    </button>
                </div>
                <Computer active host />
            </div>
            <h2>Instruments</h2>
            <Instruments />
            <h2>Try a scenario</h2>
            <QuickLinks />{' '}
        </div>
    );
}

export function Tokens({ dark }: { dark: boolean }) {
    const [edited, setEdited] = useState<Record<string, string>>({});
    const values = dark ? themes.dark : themes.light;

    return (
        <>
            <h1>Theme & tokens</h1>
            <p>Change a color to preview it in this catalogue. Reload to restore the defaults.</p>
            <div className="ds-tokens">
                {Object.entries(values).map(([key, v]) => (
                    <label key={key}>
                        {/^#[a-f0-9]{6}$/iu.test(v) ? (
                            <input
                                onChange={(e) => {
                                    document.documentElement.style.setProperty(
                                        `--${key}`,
                                        e.target.value,
                                    );
                                    setEdited({ ...edited, [key]: e.target.value });
                                }}
                                type="color"
                                value={edited[key] ?? v}
                            />
                        ) : (
                            <i style={{ background: `var(--${key})` }} />
                        )}
                        <b>{key}</b>
                        <code>{edited[key] ?? v}</code>
                    </label>
                ))}
            </div>
        </>
    );
}
