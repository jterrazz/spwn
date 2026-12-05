import type { ReactElement } from 'react';

import type { Ran } from '../../../application/gateway/shell.ts';

// value: what the sheet of a command says of what it became: its exit, or that it was ended, cut, or refused before it
// value: ran.
export function endOf(ran: Ran): string {
    if (ran.state === 'refused') {
        return ran.why;
    }
    const cut = ran.cut ? ' Its output is cut at one mebibyte.' : '';
    if (ran.ended) {
        return `Ended after two minutes, still running.${cut}`;
    }
    return ran.exit === undefined
        ? `Ended by a signal, with no exit code.${cut}`
        : `Exited with ${String(ran.exit)}.${cut}`;
}

/**
 * What a command wrote, both its streams, then how it ended; while it runs, what it `says` it waits on; nothing
 * before it ran.
 */
export function Output({
    ran,
    says,
}: {
    readonly ran: Ran | undefined;
    readonly says?: string | undefined;
}): ReactElement | undefined {
    if (says !== undefined) {
        return (
            <p className="ran-said" role="status">
                {says}
            </p>
        );
    }
    if (ran === undefined) {
        return undefined;
    }
    const written = ran.state === 'ran' ? `${ran.output}${ran.said}` : '';
    return (
        <>
            {written === '' ? undefined : (
                <pre aria-label="What the command wrote" className="ran">
                    {written}
                </pre>
            )}
            <p className="ran-said" role="status">
                {endOf(ran)}
            </p>
        </>
    );
}
