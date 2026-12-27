import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Shell } from '../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import { Refused, Sheet } from './sheet.tsx';
import type { SignInAt, SignIns, Standing } from './signin.ts';

type Page = NonNullable<Standing['page']>;

function Code({ begin, code }: { readonly begin: Begin; readonly code: string }): ReactElement {
    const [copied, setCopied] = useState(false);
    return (
        <div className="signin-code">
            <code aria-label="Code">{code}</code>
            <button
                className="btn"
                data-first=""
                onClick={() => {
                    begin(async () => {
                        try {
                            await globalThis.navigator.clipboard.writeText(code);
                        } catch {
                            return;
                        }
                        setCopied(true);
                    });
                }}
                type="button"
            >
                {copied ? 'Copied' : 'Copy'}
            </button>
        </div>
    );
}

// invariant: the address is said before it is opened, and the app opens it by the process, which refuses any other.
function Address({
    address,
    begin,
    open,
}: {
    readonly address: string;
    readonly begin: Begin;
    readonly open: Shell['page'];
}): ReactElement {
    const [why, setWhy] = useState<string>();
    return (
        <>
            <div className="signin-page">
                <span>{address.replace('https://', '')}</span>
                {open === undefined ? (
                    <a className="btn pri" href={address} rel="noreferrer" target="_blank">
                        Open
                    </a>
                ) : (
                    <button
                        className="btn pri"
                        onClick={() => {
                            begin(async () => {
                                const opened = await open(address);
                                setWhy(opened.state === 'refused' ? opened.why : undefined);
                            });
                        }}
                        type="button"
                    >
                        Open
                    </button>
                )}
            </div>
            <Refused said={why} />
        </>
    );
}

function quietOf({ state }: Standing, service: string): string | undefined {
    if (state === 'waiting') {
        return `Waiting for ${service}`;
    }
    if (state === 'asking') {
        return `Asking ${service}…`;
    }
    if (state === 'checking') {
        return 'Reading who signed in…';
    }
    return state === 'cancelling' ? 'Cancelling…' : undefined;
}

function Body({
    begin,
    open,
    page,
    service,
    standing,
}: {
    readonly begin: Begin;
    readonly open: Shell['page'];
    readonly page: Page | undefined;
    readonly service: string;
    readonly standing: Standing;
}): ReactNode {
    const { said, state } = standing;
    if (state === 'done') {
        return <p role="status">{said}</p>;
    }
    if (state === 'expired') {
        return <p role="status">The code expired before it was used.</p>;
    }
    return (
        <>
            {page?.code === undefined ? null : <Code begin={begin} code={page.code} />}
            {page === undefined ? null : (
                <Address address={page.address} begin={begin} open={open} />
            )}
            {state === 'failed' ? null : (
                <p className="signin-quiet" role="status">
                    {quietOf(standing, service)}
                </p>
            )}
            <Refused said={said} />
        </>
    );
}

// value: the one thing to press at the end of a sign-in that did not go through.
const RETRY: Partial<Record<Standing['state'], string>> = {
    expired: 'Get a new code',
    failed: 'Try again',
};

function Foot({
    at: { key },
    begin,
    close,
    signIns,
    state,
}: {
    readonly at: SignInAt;
    readonly begin: Begin;
    readonly close: () => void;
    readonly signIns: SignIns;
    readonly state: Standing['state'];
}): ReactElement {
    if (state === 'done') {
        return (
            <button className="btn pri" data-first="" onClick={close} type="button">
                Done
            </button>
        );
    }
    const retry = RETRY[state];
    if (retry === undefined) {
        return (
            <button
                className="btn"
                data-cancel=""
                disabled={state === 'cancelling'}
                onClick={() => {
                    begin(async () => {
                        await signIns.cancel(key);
                    });
                }}
                type="button"
            >
                Cancel
            </button>
        );
    }
    return (
        <>
            <button className="btn" onClick={close} type="button">
                Close
            </button>
            <button
                className="btn pri"
                data-first=""
                onClick={() => {
                    begin(async () => {
                        await signIns.again(key);
                    });
                }}
                type="button"
            >
                {retry}
            </button>
        </>
    );
}

// value: what the sheet focuses first in each state: the code to copy, else the page to open, else the foot's button.
function focusOf(state: Standing['state']): string {
    if (state === 'waiting') {
        return '.sbody [data-first], .signin-page .btn';
    }
    return state in RETRY || state === 'done' ? '.ft [data-first]' : '[data-cancel]';
}

// value: a sign-in from its press to its end: the code to use large, the page it is used at, and whom the window waits
// value: for. Cancel ends it on the machine; closing the sheet leaves it going.
export function SignInSheet({
    at,
    begin,
    close,
    named,
    open,
    signIns,
}: {
    readonly at: SignInAt;
    readonly begin: Begin;
    readonly close: () => void;
    readonly named: string;
    readonly open: Shell['page'];
    readonly signIns: SignIns;
}): ReactNode {
    const standing = signIns.standing(at.key);
    if (standing === undefined) {
        return null;
    }
    const { page, state } = standing;
    return (
        <Sheet
            close={close}
            focus={focusOf(state)}
            foot={<Foot at={at} begin={begin} close={close} signIns={signIns} state={state} />}
            stage={state}
        >
            <h2 id="sh-t">{`Sign ${named} in to ${at.service}`}</h2>
            <Body
                begin={begin}
                key={page?.code}
                open={open}
                page={page}
                service={at.service}
                standing={standing}
            />
        </Sheet>
    );
}
