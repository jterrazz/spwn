import { useState } from 'react';
import type { ReactElement } from 'react';

import { Button, Field, Sheet } from '../../../../../../ui/components/package/src/index.ts';
import type { Ran } from '../../../application/gateway/shell.ts';
import type { Commanding } from './reached.ts';

// value: what the sheet says of what a command became: its exit, or that it was ended, cut, or refused before it ran.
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

function Output({ ran }: { readonly ran: Ran | undefined }): ReactElement | undefined {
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

// invariant: the sheet asks one command of one machine and runs nothing until Run is pressed: what is typed is cut
// invariant: into its words, never read by a shell of this Mac, and what it wrote is shown under it with its exit.
// invariant: Run is closed while one runs and while nothing is typed; Close leaves the sheet.
function Asked({
    command,
    run,
}: {
    readonly command: Commanding;
    readonly run: (typed: string | undefined) => void;
}): ReactElement {
    const [typed, type] = useState(command.typed);
    const leave = (): void => {
        run(undefined);
    };
    return (
        <Sheet
            actions={
                <>
                    <Button label="Close" press={leave} small={false} weight="plain" />
                    <Button
                        busy={command.running}
                        label="Run"
                        off={command.running || typed.trim() === ''}
                        press={() => {
                            run(typed);
                        }}
                        small={false}
                        weight="primary"
                    />
                </>
            }
            detail={`On ${command.machine}, as its user. Its words are passed as typed, a space between two, quotes keeping one whole; no shell of this Mac reads them.`}
            field={
                <>
                    <Field
                        caption="The command"
                        hint="uname -a"
                        label="The command"
                        text={typed}
                        type={type}
                    />
                    <Output ran={command.ran} />
                </>
            }
            leave={leave}
            title="Run a command"
        />
    );
}

/** The sheet of the command a machine is asked, when one is. */
export function Command({
    command,
    run,
}: {
    readonly command: Commanding | undefined;
    readonly run: (typed: string | undefined) => void;
}): ReactElement | undefined {
    return command === undefined ? undefined : (
        <Asked command={command} key={command.machine} run={run} />
    );
}
