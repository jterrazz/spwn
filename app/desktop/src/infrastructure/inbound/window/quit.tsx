import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { Button, Sheet } from '../../../../../../ui/components/package/src/index.ts';
import type { Shell } from '../../../application/gateway/shell.ts';

/** What the window says when Quit Spwn waits on what runs: its title, its two answers, and what it says of them. */
export const QUITTING = {
    cancel: 'Cancel them and quit',
    title: 'Quit Spwn?',
    wait: 'Wait',
} as const;

/** The sentence of the question, naming each operation that runs, in the engine's labels. */
export function quittingSaid(running: readonly string[]): string {
    const named = running.join(', ');
    return running.length === 1
        ? `${named} is in progress. Quitting now cancels it; waiting lets it finish.`
        : `${String(running.length)} operations are in progress: ${named}. Quitting now cancels them; waiting lets them finish.`;
}

/**
 * The question Quit Spwn asks while operations run (plan amendment 162: "quitting asks first, Wait or Cancel and
 * quit"): drawn each time the shell hears a quit that waits, naming what runs; Wait leaves it and quits nothing, and
 * Cancel them and quit is the owner's yes, which the shell hands to the engine's quit.
 */
export function Quitting({ shell }: { readonly shell: Shell }): ReactElement | undefined {
    const [running, asked] = useState<readonly string[] | undefined>(undefined);
    const { quit, quitting } = shell;
    useEffect(() => quitting?.(asked), [quitting]);
    if (running === undefined || quit === undefined) {
        return undefined;
    }
    const wait = (): void => {
        asked(undefined);
    };
    return (
        <Sheet
            actions={
                <>
                    <Button label={QUITTING.wait} press={wait} small={false} weight="plain" />
                    <Button
                        label={QUITTING.cancel}
                        press={() => {
                            asked(undefined);
                            quit();
                        }}
                        small={false}
                        weight="danger"
                    />
                </>
            }
            detail={quittingSaid(running)}
            leave={wait}
            title={QUITTING.title}
        />
    );
}
