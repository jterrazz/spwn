import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { Begin } from '../../../../application/gateway/work.ts';
import { Cancel, Refused, Sheet } from './sheet.tsx';

// invariant: the link is asked only once the host its name leads to is read, so the question names the other Mac; a host
// invariant: not read is said here and asks nothing.
export function Pairing({
    aimed,
    begin,
    close,
    perform,
}: {
    readonly aimed: Fleet['aimed'];
    readonly begin: Begin;
    readonly close: () => void;
    readonly perform: (call: Call) => void;
}): ReactElement {
    const [name, setName] = useState('');
    const [reading, setReading] = useState(false);
    const [said, setSaid] = useState<string>();
    const open = useRef(true);
    useEffect(() => {
        open.current = true;
        return () => {
            open.current = false;
        };
    }, []);
    const next = () => {
        const device = name.trim();
        setReading(true);
        setSaid(undefined);
        begin(async () => {
            const found = await aimed(device);
            if (!open.current) {
                return;
            }
            setReading(false);
            if ('said' in found) {
                setSaid(found.said);
                return;
            }
            close();
            perform({
                name: 'devices.link',
                inputs: { name: device },
                windowHost: found.host,
            });
        });
    };
    return (
        <Sheet
            close={close}
            focus="input"
            foot={
                <>
                    <Cancel close={close} />
                    <button
                        className="btn pri"
                        disabled={reading || !name.trim()}
                        onClick={next}
                        type="button"
                    >
                        Continue →
                    </button>
                </>
            }
        >
            <h2 id="sh-t">Add a device</h2>
            <p>
                Set device-target in preferences.yaml to the SSH host of the other Mac. Give it a
                name here.
            </p>
            <label>
                Device name{' '}
                <input
                    className="inp"
                    disabled={reading}
                    onChange={(event) => {
                        setName(event.target.value);
                        setSaid(undefined);
                    }}
                    value={name}
                />
            </label>
            <Refused said={said} />
        </Sheet>
    );
}
