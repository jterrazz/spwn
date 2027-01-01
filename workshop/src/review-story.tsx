import { createElement, isValidElement, useState } from 'react';

import type { Entry, Values } from './catalogue';

const format = (v: unknown) =>
    typeof v === 'function'
        ? 'callback'
        : isValidElement(v)
          ? 'ReactNode'
          : typeof v === 'string'
            ? v
            : JSON.stringify(v, (_, item: unknown) =>
                  typeof item === 'function' ? 'callback' : item,
              );

type Changes = {
    entry: Entry;
    args: Values;
    props: Values;
    edited: Values;
    setEdited: (v: Values) => void;
    setAction: (v: string) => void;
};
function wireCallbacks({ args, props, edited, setEdited, setAction }: Changes) {
    for (const [name, v] of Object.entries(args)) {
        if (typeof v === 'function' && name !== 'say') {
            props[name] = (value?: unknown) => {
                setAction(`${name}(${typeof value === 'string' ? value : ''})`);
                if (name === 'pick') {
                    setEdited({ ...edited, open: value });
                }
                if (name === 'onChange' || name === 'choose') {
                    setEdited({ ...edited, value });
                }
                if (name === 'onSelect') {
                    setEdited({ ...edited, selected: value });
                }
            };
        }
    }
}
const isAvailable = (action: unknown) =>
    action !== null && typeof action === 'object' && !('reason' in action);

function wireActions({ entry, args, props, setEdited, setAction }: Changes) {
    if (
        entry.id === 'kit/switch-row' &&
        args.state !== null &&
        typeof args.state === 'object' &&
        'checked' in args.state
    ) {
        props.state = {
            ...args.state,
            onChange: (checked: boolean) => {
                setEdited({ state: { checked } });
                setAction(`onChange(${checked})`);
            },
        };
    }
    if (entry.id === 'spwn/command-option' && isAvailable(args.action)) {
        props.action = {
            onChoose: () => {
                setAction('onChoose()');
            },
        };
    }
    if (entry.id === 'spwn/machinefile-card' && isAvailable(args.action)) {
        props.action = {
            onPreview: () => {
                setAction('onPreview()');
            },
        };
    }
}
function useStory(entry: Entry, state: string) {
    const s = entry.story;
    if (!s) {
        throw new Error('Missing story');
    }
    const [edited, setEdited] = useState<Values>({});
    const [action, setAction] = useState('');
    const [progress, setProgress] = useState<null | number>(null);
    const variants = { Default: {}, ...s.states } as Record<string, Values>;
    const scene = Object.values(s.scenarios ?? {})[0];
    const duration = scene?.duration ?? 0;
    const patch =
        progress === null
            ? {}
            : scene?.at
              ? scene.at(progress)
              : Object.entries(scene?.steps ?? {}).findLast(
                    ([time]) => Number(time) <= progress,
                )?.[1];
    const args: Values = { ...s.args, ...variants[state], ...patch, ...edited };
    const props = { ...args };

    const changes = { entry, args, props, edited, setEdited, setAction };
    wireCallbacks(changes);
    wireActions(changes);
    return {
        s,
        action,
        scene,
        duration,
        setProgress,
        progress,
        setEdited,
        setAction,
        edited,
        variants,
        props,
        args,
    };
}
type Model = { model: ReturnType<typeof useStory> };
function Tools({
    model: { s, action, scene, duration, setProgress, progress, setEdited, setAction },
}: Model) {
    return (
        <div className="ds-tools">
            <span aria-live="polite">{action || 'Interactive preview'}</span>
            {scene && duration > 0 ? (
                <label>
                    {Object.keys(s.scenarios ?? {})[0]}{' '}
                    <input
                        aria-label="Scenario time"
                        max={duration}
                        min="0"
                        onChange={(e) => {
                            setProgress(Number(e.target.value));
                        }}
                        type="range"
                        value={progress ?? 0}
                    />
                    {progress ?? 0} ms
                </label>
            ) : null}
            <button
                onClick={() => {
                    setEdited({});
                    setAction('');
                    setProgress(null);
                }}
                type="button"
            >
                Reset
            </button>
        </div>
    );
}
type Setting = {
    choices: readonly unknown[] | undefined;
    name: string;
    set: (val: unknown) => void;
    v: unknown;
};
function Control({ choices, name, set, v }: Setting) {
    return choices ? (
        <select
            onChange={(e) => {
                set(choices.find((x) => String(x) === e.target.value));
            }}
            value={String(v)}
        >
            {choices.map((k) => (
                <option key={String(k)}>{String(k)}</option>
            ))}
        </select>
    ) : typeof v === 'boolean' ? (
        <input
            checked={v}
            onChange={() => {
                set(!v);
            }}
            type="checkbox"
        />
    ) : typeof v === 'number' ? (
        <input
            onChange={(e) => {
                set(Number(e.target.value));
            }}
            step="any"
            type="number"
            value={v}
        />
    ) : typeof v === 'string' &&
      !['tone', 'name', 'selected', 'kind', 'open', 'size', 'id', 'weight'].includes(name) ? (
        <input
            onChange={(e) => {
                set(e.target.value);
            }}
            value={v}
        />
    ) : (
        <code>{format(v) ?? 'unset'}</code>
    );
}
function Properties({ model: { s, args, setEdited, edited } }: Model) {
    return (
        <div className="ds-props">
            {Object.entries(args).map(([name, v]) => {
                const choices = s.axes?.[name];
                const set = (val: unknown) => {
                    setEdited({ ...edited, [name]: val });
                };
                return (
                    <label key={name}>
                        <code>{name}</code>
                        <Control choices={choices} name={name} set={set} v={v} />
                    </label>
                );
            })}
        </div>
    );
}
export function Story({
    entry,
    state,
    choose,
}: {
    entry: Entry;
    state: string;
    choose: (s: string) => void;
}) {
    const model = useStory(entry, state);
    const { s, variants, props } = model;
    return (
        <>
            <small>{entry.level}</small>
            <h1>{entry.name}</h1>
            <p>{s.summary}</p>
            <div className="ds-variants">
                {Object.keys(variants).map((key) => (
                    <button
                        aria-pressed={key === state}
                        key={key}
                        onClick={() => {
                            choose(key);
                        }}
                        type="button"
                    >
                        {key}
                    </button>
                ))}
            </div>
            <div className="ds-view">
                <div
                    className={`ds-output ${
                        s.stage === 'screen' ? 'screen' : s.stage === 'width' ? 'wide' : 'inline'
                    }`}
                    data-render={entry.id}
                >
                    {s.render ? s.render(props) : createElement(s.component, props)}
                </div>
            </div>
            <Tools model={model} />
            <h2>Props</h2>
            <Properties model={model} />{' '}
        </>
    );
}
