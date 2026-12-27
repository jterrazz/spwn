import { Button } from '@spwn/components/graphite';
import { useCallback, useState } from 'react';
import type { ReactElement } from 'react';

import type { SignIn } from '../../../../application/fleet/gateway.ts';
import { Icon } from '../parts/icons.tsx';
import { Signing, unreadOf } from '../parts/signing.tsx';
import type { Again as Looked } from '../parts/signing.tsx';
import { usePage } from '../shell/context.tsx';

// value: the checks read again, whether they were once, and how a sign-in opened is kept as awaited: what it gives back
// value: takes that word back.
export type Again = Looked & {
    readonly awaits: (name: string) => () => void;
    readonly tried: boolean;
};

// value: the one line a sign-in needs. It says it was copied only once the clipboard took it.
function Line({ command }: { readonly command: string }): ReactElement {
    const { begin } = usePage();
    const [copied, setCopied] = useState(false);
    const seen = useCallback((line: HTMLSpanElement | null): void => {
        line?.closest('li')?.scrollIntoView({ block: 'nearest' });
    }, []);
    return (
        <>
            <span>Paste this in the terminal, press Return and follow what it says.</span>
            <span className="line" ref={seen}>
                <code>{command}</code>
                <Button
                    label="Copy the command"
                    press={() => {
                        begin(async () => {
                            try {
                                await globalThis.navigator.clipboard.writeText(command);
                            } catch {
                                return;
                            }
                            setCopied(true);
                        });
                    }}
                    weight="quiet"
                >
                    {copied ? 'Copied' : 'Copy'}
                </Button>
            </span>
        </>
    );
}

function saysOf({ name }: SignIn, needed: boolean, again: Again | undefined): string {
    if (again?.lost === true) {
        return unreadOf(name);
    }
    if (again?.tried === true) {
        return 'Still signed out.';
    }
    return needed ? 'Sign in to start your own work.' : 'Signed out';
}

function Waits({
    again,
    awaited,
    first,
    needed,
    one,
    terminal,
}: {
    readonly again: Again;
    readonly awaited: boolean;
    readonly first: boolean;
    readonly needed: boolean;
    readonly one: SignIn;
    readonly terminal: () => void;
}): ReactElement {
    const [opened, setOpened] = useState(awaited);
    const says = saysOf(one, needed, opened ? again : undefined);
    return (
        <>
            <div>
                <b>{one.name}</b>
                <span>{says}</span>
                {opened && one.command !== undefined ? <Line command={one.command} /> : null}
            </div>
            {opened ? (
                <Button disabled={again.busy} press={again.run}>
                    {again.busy ? 'Checking' : 'Check again'}
                </Button>
            ) : (
                <Button
                    label={`Sign in to ${one.name}`}
                    press={() => {
                        setOpened(true);
                        again.awaits(one.name);
                        terminal();
                    }}
                    weight={first ? 'primary' : 'secondary'}
                >
                    Sign in
                </Button>
            )}
        </>
    );
}

function Signed({ name }: { readonly name: string }): ReactElement {
    return (
        <li>
            <Icon name="check" />
            <div>
                <b>{name}</b>
                <span role="status">Signed in</span>
            </div>
        </li>
    );
}

// invariant: a sign-in is the owner's own, done in the terminal of the computer. The window opens it, gives the
// invariant: command the check itself gives where the engine cannot open the sign-in itself, and reads the check again.
// invariant: It sees no password and no token.
export function SignIns({
    again,
    awaited,
    first,
    machine,
    needs,
    signed,
    terminal,
    waits,
}: {
    readonly again: Again;
    readonly awaited: readonly string[];
    readonly first: boolean;
    readonly machine: string;
    readonly needs: readonly string[];
    readonly signed: readonly string[];
    readonly terminal: () => void;
    readonly waits: readonly SignIn[];
}): ReactElement {
    const needed = (one: SignIn): boolean => needs.includes(one.name);
    const sorted = waits.toSorted((a, b) => Number(needed(b)) - Number(needed(a)));
    const { shell } = usePage();
    const open = shell?.signIn;
    return (
        <section>
            <h2>{waits.length === 0 ? 'Accounts' : 'Waiting for you'}</h2>
            <ul className="signins">
                {sorted.map((one, index) => (
                    <li key={one.name}>
                        <Icon name="key" />
                        {open !== undefined && one.service !== undefined ? (
                            <Signing
                                again={again}
                                awaited={awaited.includes(one.name)}
                                first={first && index === 0}
                                machine={machine}
                                one={one}
                                open={open}
                                service={one.service}
                            />
                        ) : (
                            <Waits
                                again={again}
                                awaited={awaited.includes(one.name)}
                                first={first && index === 0}
                                needed={needed(one)}
                                one={one}
                                terminal={terminal}
                            />
                        )}
                    </li>
                ))}
                {signed.map((name) => (
                    <Signed key={name} name={name} />
                ))}
            </ul>
        </section>
    );
}
