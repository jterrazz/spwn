import { useState } from 'react';
import type { ReactElement } from 'react';

import type { Call } from '../../../../application/fleet/model.ts';
import { Cancel, Sheet } from './sheet.tsx';

export function Pairing({
    close,
    perform,
}: {
    readonly close: () => void;
    readonly perform: (call: Call) => void;
}): ReactElement {
    const [name, setName] = useState('');
    const next = () => {
        close();
        perform({ name: 'devices.link', inputs: { name: name.trim() } });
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
                        disabled={!name.trim()}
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
                    onChange={(event) => {
                        setName(event.target.value);
                    }}
                    value={name}
                />
            </label>
        </Sheet>
    );
}
