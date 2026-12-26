import type { ReactElement } from 'react';

import type { Command } from '../../../../application/fleet/commands.ts';
import { CommandLine } from './command.tsx';
import { Cancel, Reading, Refused, Sheet } from './sheet.tsx';

// value: the hours Nightly upkeep may run at (the demo's three).
export const HOURS: readonly string[] = ['01:00', '03:00', '05:00'];

// invariant: `now` is the hour the rules serve, and none while they are not served, so no hour shows as set and
// invariant: every hour can be run; `at` is the hour picked, none until one is.
export type Upkeeping = { readonly at?: string; readonly now?: string; readonly refused?: string };

function Hours({
    at,
    pick,
}: {
    readonly at: string | undefined;
    readonly pick: (at: string) => void;
}): ReactElement {
    return (
        <div aria-label="Time" className="seg" role="group">
            {HOURS.map((hour) => (
                <button
                    aria-pressed={at === hour}
                    key={hour}
                    onClick={() => {
                        pick(hour);
                    }}
                    type="button"
                >
                    {hour}
                </button>
            ))}
        </div>
    );
}

export function Upkeep({
    busy = false,
    close,
    command,
    copy,
    pick,
    run,
    upkeep,
}: {
    readonly busy?: boolean;
    readonly close: () => void;
    readonly command: Command;
    readonly copy: (line: string) => void;
    readonly pick: (at: string) => void;
    readonly run: () => void;
    readonly upkeep: Upkeeping;
}): ReactElement {
    const closed =
        busy || upkeep.at === undefined || upkeep.at === upkeep.now || 'waits' in command;
    const foot = (
        <>
            <Cancel close={close} />
            <button className="btn pri" disabled={closed} onClick={run} type="button">
                {upkeep.at === undefined ? 'Run' : `Run at ${upkeep.at}`}
            </button>
        </>
    );
    return (
        <Sheet
            close={close}
            focus={upkeep.at === undefined ? '.seg button' : '[aria-pressed=true]'}
            foot={foot}
            submit={closed ? undefined : run}
        >
            <h2 id="sh-t">When Nightly upkeep runs</h2>
            <p>Only enabled rules run at this time. A machine can have its own update hour.</p>
            <Hours at={upkeep.at} pick={pick} />
            <CommandLine command={command} copy={copy} />
            {busy ? <Reading>Setting the hour…</Reading> : null}
            <Refused said={upkeep.refused} />
        </Sheet>
    );
}
