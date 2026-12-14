import { useId, useState } from 'react';
import type { MouseEvent, ReactElement, ReactNode } from 'react';

import { Icon } from './icons.tsx';

export type Verb =
    | { readonly disabled?: boolean; readonly label: string; readonly press: () => void }
    | { readonly place: string };

export type Alternative = { readonly label: string; readonly press: () => void };

function VerbOf({ verb }: { readonly verb: Verb }): ReactElement {
    if ('place' in verb) {
        return <span className="t3 small">{verb.place}</span>;
    }
    return (
        <button
            className="btn sm"
            disabled={verb.disabled === true}
            onClick={verb.press}
            type="button"
        >
            {verb.label}
        </button>
    );
}

// invariant: a click on the row pins its sentence, unless it lands on one of the row's own buttons.
function onRow(toggle: () => void): (event: MouseEvent<HTMLDivElement>) => void {
    return (event) => {
        if (event.target instanceof Element && event.target.closest('button') !== null) {
            return;
        }
        toggle();
    };
}

export function NeedRow({
    alternative,
    now,
    sentence,
    subject,
    verb,
    why,
}: {
    readonly alternative?: Alternative | undefined;
    readonly now: boolean;
    readonly sentence: string;
    readonly subject: ReactNode;
    readonly verb: Verb;
    readonly why: string;
}): ReactElement {
    const said = useId();
    const [pinned, pin] = useState(false);
    const toggle = (): void => {
        pin((was) => !was);
    };
    return (
        <div
            aria-describedby={said}
            className={pinned ? 'row need two pinned' : 'row need'}
            onClick={onRow(toggle)}
        >
            <i aria-hidden="true" className="dot" data-tone={now ? 'warn' : ''} />
            <div className="tx">
                <b>{subject}</b>
                <span className="tip" id={said} role="tooltip">
                    {sentence}
                </span>
            </div>
            <div className="acts">
                <button
                    aria-controls={said}
                    aria-expanded={pinned}
                    aria-label={why}
                    className="nx"
                    onClick={toggle}
                    type="button"
                >
                    <Icon name={pinned ? 'down' : 'chev'} />
                </button>
                {alternative === undefined ? null : (
                    <button className="btn sm ghost" onClick={alternative.press} type="button">
                        {alternative.label}
                    </button>
                )}
                <VerbOf verb={verb} />
            </div>
        </div>
    );
}

export function ResolvedNeed({ subject }: { readonly subject: ReactNode }): ReactElement {
    return (
        <div aria-hidden="true" className="row need gone">
            <span className="okc">
                <Icon name="check" />
            </span>
            <div className="tx">
                <b>{subject}</b>
            </div>
        </div>
    );
}
