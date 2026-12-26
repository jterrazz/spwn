import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { commandOf } from '../../../../application/fleet/commands.ts';
import { failedOf } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { seatName } from '../../../../application/fleet/viewed.ts';
import { AS_TYPED } from '../parts/typed.ts';
import { CommandLine } from './command.tsx';
import type { Around } from './layered.tsx';
import { goneIn, renamedOf } from './naming.ts';
import { Cancel, Reading, Refused, Sheet } from './sheet.tsx';

type Given = { readonly around: Around; readonly machine: string };

// value: an act followed by its sheet is said there alone, and not on a card beside the page.
const saidHere = (): void => undefined;

// invariant: the sheet is the question, so its press is the owner's yes. What a sheet left meanwhile became is said
// invariant: beside the page, and a refusal stays in the sheet with the name typed.
function useRename({ around, machine }: Given) {
    const { begin, close, fleet, report, toast } = around;
    const [busy, setBusy] = useState(false);
    const [refused, setRefused] = useState<string>();
    const open = useRef(true);
    useEffect(() => {
        open.current = true;
        return () => {
            open.current = false;
        };
    }, []);
    const run = (name: string): void => {
        setBusy(true);
        setRefused(undefined);
        begin(async () => {
            const ran = await fleet.run(
                callOf(machine, name),
                { kind: 'yes' },
                undefined,
                saidHere,
            );
            if (!open.current) {
                report(ran.said, failedOf(ran));
                return;
            }
            setBusy(false);
            if (ran.kind === 'refused') {
                setRefused(ran.said);
                return;
            }
            close();
            toast(ran.said);
        });
    };
    return {
        busy,
        forget: () => {
            setRefused(undefined);
        },
        refused,
        run,
    };
}

const callOf = (machine: string, name: string): Call => ({
    inputs: { machine, name },
    name: 'machines.edit',
});

// invariant: until its person types, the field holds the name the machine has now, whoever gave it.
function useTyped(shown: string) {
    const [written, write] = useState<string>();
    const field = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (written === undefined) {
            field.current?.select();
        }
    }, [shown, written]);
    return { field, typed: written ?? shown, write };
}

export function Renaming({ around, machine }: Given): ReactElement {
    const { close, copy, fleet, view } = around;
    const shown = seatName(view, machine);
    const { field, typed, write } = useTyped(shown);
    const isGone = goneIn(view, machine);
    const { busy, forget, refused, run } = useRename({ around, machine });
    const asked = renamedOf(view, machine, typed);
    const command = commandOf(callOf(machine, asked.name ?? '<name>'), fleet.built);
    useEffect(() => {
        if (refused !== undefined) {
            field.current?.focus();
        }
    }, [field, refused]);
    const name = isGone ? undefined : asked.name;
    const next =
        busy || name === undefined || 'waits' in command
            ? undefined
            : () => {
                  run(name);
              };
    const foot = (
        <>
            <Cancel close={close} />
            <button className="btn pri" disabled={next === undefined} onClick={next} type="button">
                Rename
            </button>
        </>
    );
    return (
        <Sheet close={close} focus="input" foot={foot} submit={next}>
            <h2 id="sh-t">Rename {shown}</h2>
            <p>
                Only its name changes. SSH and file paths keep{' '}
                <span className="whole">{machine}</span>.
            </p>
            <label className="fld">
                <span>Name</span>
                <input
                    {...AS_TYPED}
                    onChange={(event) => {
                        write(event.target.value);
                        forget();
                    }}
                    readOnly={busy || isGone}
                    ref={field}
                    value={typed}
                />
            </label>
            {isGone ? null : <CommandLine command={command} copy={copy} />}
            {busy ? <Reading>Renaming…</Reading> : null}
            <Refused said={isGone ? 'This machine is gone.' : (refused ?? asked.refused)} />
        </Sheet>
    );
}
