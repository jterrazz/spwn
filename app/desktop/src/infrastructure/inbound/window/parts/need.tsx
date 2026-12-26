import { Button, Dot } from '@spwn/components/graphite';
import { useId, useState } from 'react';
import type { MouseEvent, ReactElement, ReactNode } from 'react';

import { needOf } from '../../../../application/fleet/commands.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { OLDER_SAID } from '../../../../application/fleet/read.ts';
import { Icon } from './icons.tsx';
import { Fixes, isBrief } from './repair.tsx';
import { spoken } from './worded.tsx';

export type Verb =
    | {
          readonly disabled?: boolean;
          // value: why the verb is held, said under the need.
          readonly held?: string | undefined;
          readonly label: string;
          // value: what to do by hand when the button is not enough.
          readonly otherwise?: string | undefined;
          readonly press: () => void;
      }
    | { readonly place: string };

function VerbOf({ verb }: { readonly verb: Verb }): ReactElement {
    if ('place' in verb) {
        return <span className="t3 small">{verb.place}</span>;
    }
    return (
        <Button
            disabled={verb.disabled === true || verb.held !== undefined}
            press={verb.press}
            small
        >
            {verb.label}
        </Button>
    );
}

// invariant: a need the engine read is met by its own id, and is never held.
export function heldOf({ built }: Pick<Fleet, 'built'>, call: Call): string | undefined {
    return needOf(call) === '' && !built(call.name, call) ? OLDER_SAID : undefined;
}

// invariant: a click on the row pins its sentence, unless it lands on one of the row's own buttons.
function onRow(toggle: () => void): (event: MouseEvent<HTMLDivElement>) => void {
    return (event) => {
        if (event.target instanceof Element && event.target.closest('button, .fixes') !== null) {
            return;
        }
        toggle();
    };
}

export function NeedRow({
    sentence,
    subject,
    verb,
    why,
}: {
    readonly sentence: string;
    readonly subject: ReactNode;
    readonly verb: Verb;
    readonly why: string;
}): ReactElement {
    const said = useId();
    const [pinned, pin] = useState(false);
    if ('place' in verb && !isBrief(verb.place)) {
        return (
            <div className="row need">
                <Dot tone="warn" />
                <div className="tx">
                    <b>{subject}</b>
                </div>
                <Fixes text={verb.place} />
            </div>
        );
    }
    const held = 'held' in verb ? verb.held : undefined;
    const otherwise = 'otherwise' in verb ? verb.otherwise : undefined;
    const toggle = (): void => {
        pin((was) => !was);
    };
    return (
        <div
            aria-describedby={said}
            className={`row need${held === undefined ? '' : ' two'}${pinned ? ' pinned' : ''}`}
            onClick={onRow(toggle)}
        >
            <Dot tone="warn" />
            <div className="tx">
                <b>{subject}</b>
                {held === undefined ? null : <span>{spoken(held)}</span>}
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
                <VerbOf verb={verb} />
            </div>
            <span className="tip" id={said} role="tooltip">
                {spoken(sentence)}
            </span>
            {otherwise === undefined ? null : <Fixes behind text={otherwise} />}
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
