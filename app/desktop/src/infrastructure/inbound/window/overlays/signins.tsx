import { Button } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import type { SignIn } from '../../../../application/fleet/gateway.ts';
import { Icon } from '../parts/icons.tsx';

export type Again = {
    readonly busy: boolean;
    readonly run: () => void;
    readonly tried: boolean;
};

function Waits({
    again,
    first,
    needed,
    one,
    terminal,
}: {
    readonly again: Again;
    readonly first: boolean;
    readonly needed: boolean;
    readonly one: SignIn;
    readonly terminal: () => void;
}): ReactElement {
    const [opened, setOpened] = useState(false);
    const says = again.tried && opened ? 'Still signed out.' : 'Sign in to start your own work.';
    return (
        <li>
            <Icon name="key" />
            <div>
                <b>{one.name}</b>
                <span>{needed || (again.tried && opened) ? says : 'Signed out'}</span>
                {opened && one.command !== undefined ? (
                    <span>
                        In the terminal, run <code>{one.command}</code>
                    </span>
                ) : null}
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
                        terminal();
                    }}
                    weight={first ? 'primary' : 'secondary'}
                >
                    Sign in
                </Button>
            )}
        </li>
    );
}

// invariant: a sign-in is the owner's own, done in the terminal of the computer. The window opens it, gives the
// invariant: command the check itself gives, and reads the check again. It sees no password and no token.
export function SignIns({
    again,
    first,
    needs,
    terminal,
    waits,
}: {
    readonly again: Again;
    readonly first: boolean;
    readonly needs: readonly string[];
    readonly terminal: () => void;
    readonly waits: readonly SignIn[];
}): ReactElement {
    const needed = (one: SignIn): boolean => needs.includes(one.name);
    const sorted = waits.toSorted((a, b) => Number(needed(b)) - Number(needed(a)));
    return (
        <section>
            <h2>Waiting for you</h2>
            <ul className="signins">
                {sorted.map((one, index) => (
                    <Waits
                        again={again}
                        first={first && index === 0}
                        key={one.name}
                        needed={needed(one)}
                        one={one}
                        terminal={terminal}
                    />
                ))}
            </ul>
        </section>
    );
}
