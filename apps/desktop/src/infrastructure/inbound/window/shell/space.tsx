import type { ReactElement } from 'react';

import { Icon } from '../parts/icons.tsx';
import type { IconName } from '../parts/icons.tsx';

export type Soon = 'agent' | 'os';

const SPACES: readonly (readonly [string, string, IconName])[] = [
    ['machine', 'Machine', 'mspace'],
    ['agent', 'Agent', 'agent'],
    ['os', 'OS', 'dots9'],
];

const NOTES: Readonly<Record<Soon, string>> = {
    agent: 'Agents come after the beta.',
    os: 'The OS view comes after the beta.',
};

function isSoon(key: string): key is Soon {
    return key === 'agent' || key === 'os';
}

export function Space({
    note,
    press,
}: {
    readonly note: null | Soon;
    readonly press: (space: null | Soon) => void;
}): ReactElement {
    return (
        <div className="sw">
            <div aria-hidden="true" className="gr" />
            <div aria-label="Space" className="sg" role="radiogroup">
                <i aria-hidden="true" className="thumb" />
                {SPACES.map(([key, label, icon], index) => {
                    const soon = isSoon(key) ? key : null;
                    return (
                        <button
                            aria-checked={soon === null}
                            aria-disabled={soon === null ? undefined : 'true'}
                            aria-label={soon === null ? undefined : `${label}, soon`}
                            data-sp={key}
                            key={key}
                            onClick={() => {
                                press(soon === null || note === soon ? null : soon);
                            }}
                            role="radio"
                            tabIndex={soon === null ? 0 : -1}
                            title={`${label}${soon === null ? '' : ' · soon'} (⌘${index + 1})`}
                            type="button"
                        >
                            <span className="nic">
                                <Icon name={icon} />
                            </span>
                            <span className="lb">{label}</span>
                        </button>
                    );
                })}
            </div>
            {note === null ? null : (
                <div className="spop" role="status">
                    {NOTES[note]}
                </div>
            )}
        </div>
    );
}
