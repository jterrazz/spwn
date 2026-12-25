import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

// invariant: a list shows the value it is given, never the one picked, which its question may refuse. The Mac's web view
// invariant: remembers the last pick, and says nothing when the same one is made again: the list is drawn new after each
// invariant: pick, under the same id, and keeps the focus it had.
export function Choice<T extends string>({
    choose,
    label,
    options,
    value,
}: {
    readonly choose: (picked: T) => void;
    readonly label: string;
    readonly options: readonly (readonly [T, string])[];
    readonly value: T;
}): ReactElement {
    const id = useId();
    const list = useRef<HTMLSelectElement>(null);
    const [{ focused, turn }, draw] = useState({ focused: false, turn: 0 });
    useLayoutEffect(() => {
        if (focused) {
            list.current?.focus({ preventScroll: true });
        }
    }, [focused, turn]);
    return (
        <select
            aria-label={label}
            id={id}
            key={turn}
            onChange={({ target }) => {
                const picked = options.find(([one]) => one === target.value)?.[0];
                draw({ focused: document.activeElement === target, turn: turn + 1 });
                if (picked !== undefined && picked !== value) {
                    choose(picked);
                }
            }}
            ref={list}
            value={value}
        >
            {options.map(([one, said]) => (
                <option key={one} value={one}>
                    {said}
                </option>
            ))}
        </select>
    );
}
