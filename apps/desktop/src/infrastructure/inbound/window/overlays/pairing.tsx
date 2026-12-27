import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import { AS_TYPED } from '../parts/typed.ts';
import { Cancel, Reading, Refused, Sheet } from './sheet.tsx';

type Given = {
    readonly aimed: Fleet['aimed'];
    readonly begin: Begin;
    readonly close: () => void;
    readonly perform: (call: Call) => void;
};

// invariant: the link is asked only once the host its name leads to is read, so the question names the other Mac; a host
// invariant: not read is said here and asks nothing, and one read after the sheet closed is dropped.
function useAim({ aimed, begin, close, perform }: Given) {
    const [reading, setReading] = useState(false);
    const [said, setSaid] = useState<string>();
    const open = useRef(true);
    useEffect(() => {
        open.current = true;
        return () => {
            open.current = false;
        };
    }, []);
    const ask = (name: string): void => {
        setReading(true);
        setSaid(undefined);
        begin(async () => {
            const found = await aimed(name);
            if (!open.current) {
                return;
            }
            setReading(false);
            if ('said' in found) {
                setSaid(found.said);
                return;
            }
            close();
            perform({ inputs: { name }, name: 'devices.link', windowHost: found.host });
        });
    };
    return {
        ask,
        forget: () => {
            setSaid(undefined);
        },
        reading,
        said,
    };
}

export function Pairing(given: Given): ReactElement {
    const { close } = given;
    const [name, setName] = useState('');
    const { ask, forget, reading, said } = useAim(given);
    const field = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (said !== undefined) {
            field.current?.focus();
        }
    }, [said]);
    const closed = reading || !name.trim();
    const next = closed
        ? undefined
        : () => {
              ask(name.trim());
          };
    return (
        <Sheet
            close={close}
            focus="input"
            foot={
                <>
                    <Cancel close={close} />
                    <button className="btn pri" disabled={closed} onClick={next} type="button">
                        Continue →
                    </button>
                </>
            }
            submit={next}
        >
            <h2 id="sh-t">Add a device</h2>
            <p>
                Set device-target in preferences.yaml to the SSH host of the other Mac. Give it a
                name here.
            </p>
            <label>
                Device name{' '}
                <input
                    {...AS_TYPED}
                    className="inp"
                    onChange={(event) => {
                        setName(event.target.value);
                        forget();
                    }}
                    readOnly={reading}
                    ref={field}
                    value={name}
                />
            </label>
            {reading ? <Reading>Reading where it is…</Reading> : null}
            <Refused said={said} />
        </Sheet>
    );
}
