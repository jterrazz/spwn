import { useId } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { named } from '../../../../../application/gateway/shell.ts';
import { Icon } from '../../parts/icons.tsx';
import type { IconName } from '../../parts/icons.tsx';
import { Stated } from './drawn.tsx';
import type { Drawn, Stepped } from './drawn.tsx';
import type { Guiding, Said } from './guiding.ts';
import { factsOf, loginAs, notifiedAs, PROMPT, summed } from './walk.ts';

function Named({
    drawn,
    save,
}: {
    readonly drawn: Drawn;
    readonly save: () => void;
}): ReactElement {
    const field = useId();
    return (
        <>
            <div className="gd-field">
                <label htmlFor={field}>Name</label>
                <input
                    autoComplete="off"
                    id={field}
                    onChange={(event) => {
                        drawn.type(event.target.value);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            save();
                        }
                    }}
                    spellCheck={false}
                    value={drawn.name}
                />
                <small>You can always change this later.</small>
            </div>
            <div className="gd-facts">
                {factsOf(drawn.walked).map((said) => (
                    <Stated key={said[1]} said={said} />
                ))}
            </div>
        </>
    );
}

// value: what the preview says under its picks: that macOS asks while an ask waits for the owner's answer, nothing
// value: before any, then what it found.
function triedAs(drawn: Drawn): Said | undefined {
    const { found, said } = drawn.walked.network;
    if (drawn.busy) {
        return ['busy', 'macOS is asking'];
    }
    return found === 'untried' ? undefined : said;
}

// invariant: the step previews the prompt macOS shows, and never draws one of its own: the pick drawn is the answer
// invariant: the last ask found, Allow before any and while macOS may still be asking.
function Preview({ drawn }: { readonly drawn: Drawn }): ReactElement {
    const { app, busy, walked } = drawn;
    const { found } = walked.network;
    const refused = found === 'refused';
    const state = triedAs(drawn);
    const before = found === 'untried' && !busy;
    return (
        <div className="gd-pv" data-ln={busy ? 'busy' : refused ? 'denied' : found}>
            <small>{before ? 'macOS will ask' : 'macOS asked'}</small>
            <b>{named(PROMPT, app)}</b>
            <div>
                <span {...(refused ? { 'data-pick': '' } : {})}>Don’t Allow</span>
                <span {...(refused ? {} : { 'data-pick': '' })}>Allow</span>
            </div>
            {state === undefined ? null : (
                <p>
                    <Stated said={state} />
                </p>
            )}
        </div>
    );
}

// value: the way out under the preview: System Settings before any answer and while macOS may still be asking, another
// value: ask once it refused, why the ask is closed while nothing was read, and nothing once it let the app through.
function Fallback({
    drawn,
    guiding,
}: {
    readonly drawn: Drawn;
    readonly guiding: Guiding;
}): ReactNode {
    const { app, press, walked } = drawn;
    const { found, waits } = walked.network;
    if (found === 'allowed') {
        return null;
    }
    if (found === 'untried' && waits !== undefined) {
        return <p className="gd-fall">{waits}.</p>;
    }
    const refused = found === 'refused';
    return (
        <p className="gd-fall" {...(refused ? { 'data-tone': 'bad' } : {})}>
            {refused
                ? named(
                      'Turn Spwn on in System Settings, under Privacy & Security, Local Network.',
                      app,
                  )
                : 'No prompt, or refused before?'}{' '}
            <button
                onClick={() => {
                    press(refused ? guiding.reach : guiding.pane);
                }}
                type="button"
            >
                {refused ? 'Try again' : 'Open System Settings'}
            </button>
        </p>
    );
}

function Pick({
    icon,
    on,
    press,
    said,
    title,
}: {
    readonly icon: IconName;
    readonly on: boolean;
    readonly press: (() => void) | undefined;
    readonly said: Said;
    readonly title: string;
}): ReactElement {
    return (
        <button
            aria-disabled={press === undefined ? true : undefined}
            aria-pressed={on}
            onClick={press}
            type="button"
        >
            <span className="nic">
                <Icon name={icon} />
            </span>
            <b>{title}</b>
            <span>
                <Stated said={said} />
            </span>
        </button>
    );
}

// invariant: a tile is pressed only where its press does something: the login item where a process turns it, and
// invariant: Notifications while macOS would still show its prompt.
function Picked({
    drawn,
    guiding,
}: {
    readonly drawn: Drawn;
    readonly guiding: Guiding;
}): ReactElement {
    const { press, walked } = drawn;
    const { login, notifications } = walked;
    const turn = (): void => {
        press(async () => await guiding.login(!login.on));
    };
    const ask = (): void => {
        press(guiding.notify);
    };
    return (
        <div className="gd-picks">
            <Pick
                icon="play"
                on={login.on}
                press={login.switched ? turn : undefined}
                said={loginAs(login)}
                title="Open at login"
            />
            <Pick
                icon="pulse"
                on={notifications.said[0] === 'ok'}
                press={notifications.asked && notifications.waits === undefined ? ask : undefined}
                said={notifiedAs(notifications)}
                title="Notifications"
            />
        </div>
    );
}

function Summed({ drawn }: { readonly drawn: Drawn }): ReactElement {
    return (
        <div className="blk gd-sum">
            {summed(drawn.walked).map(([label, said]) => (
                <div className="row" key={label}>
                    <span className="tx">
                        <b>{label}</b>
                    </span>
                    <Stated said={said} />
                </div>
            ))}
        </div>
    );
}

/** What a step draws under its question. */
export function Middle({ drawn, guiding, save, step }: Stepped): ReactNode {
    const { machines } = drawn.walked;
    switch (step) {
        case 'name': {
            return <Named drawn={drawn} save={save} />;
        }
        case 'reach': {
            return (
                <>
                    <Preview drawn={drawn} />
                    <Fallback drawn={drawn} guiding={guiding} />
                </>
            );
        }
        case 'close': {
            return <Picked drawn={drawn} guiding={guiding} />;
        }
        case 'machines': {
            return (
                <div className="gd-facts">
                    {machines === undefined ? null : <Stated said={machines.said} />}
                </div>
            );
        }
        default: {
            return <Summed drawn={drawn} />;
        }
    }
}

// value: what an act answered, said under its step: a refusal, and for Local Network what an ask found only where the
// value: step itself draws nothing of it, since its preview says every answer macOS gave.
export function Answered({ drawn, step }: Pick<Stepped, 'drawn' | 'step'>): ReactNode {
    const { ran, walked } = drawn;
    if (ran === undefined) {
        return null;
    }
    const refused = ran.kind === 'refused';
    const said = step === 'reach' ? walked.network.found === 'untried' : refused;
    return said ? (
        <p className="gd-fall" {...(refused ? { 'data-tone': 'bad' } : {})} role="status">
            {ran.said}
        </p>
    ) : null;
}
