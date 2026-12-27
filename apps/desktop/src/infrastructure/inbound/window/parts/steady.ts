import { useCallback, useLayoutEffect, useRef } from 'react';

/** One function for as long as a page shows, which runs the last one drawn: a row handed it is never drawn for it. */
export function useSteady<T extends readonly unknown[]>(
    run: (...given: T) => void,
): (...given: T) => void {
    const last = useRef(run);
    useLayoutEffect(() => {
        last.current = run;
    });
    return useCallback((...given: T) => {
        last.current(...given);
    }, []);
}
