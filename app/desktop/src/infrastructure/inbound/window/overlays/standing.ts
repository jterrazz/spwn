import { useCallback, useEffect, useRef } from 'react';

// value: how long a sheet stands before a Return answers it, in milliseconds: the second press of a double one, made for
// value: what opened the sheet, is over by then.
export const STANDS = 500;

// value: the time as a press carries it, on the clock of the page's own events.
const now = (): number => new Event('shown').timeStamp;

// invariant: a Return is a yes only when it is pressed anew once the sheet, and what it asks when that is read first, has
// invariant: been shown for a moment: a key kept down repeats, and a repeat answers nothing. True for one that is not a
// invariant: yes; the palette, `top`, asks nothing and refuses the repeat alone. A sheet that goes on to another `stage`
// invariant: has other buttons in the same place, so it stands anew.
export function useStanding(
    reading: boolean,
    top: boolean,
    stage?: string,
): (press: Pick<KeyboardEvent, 'key' | 'repeat' | 'timeStamp'>) => boolean {
    const since = useRef(Number.POSITIVE_INFINITY);
    useEffect(() => {
        since.current = reading ? Number.POSITIVE_INFINITY : now();
    }, [reading, stage]);
    return useCallback(
        ({ key, repeat, timeStamp }) =>
            key === 'Enter' && (repeat || (!top && timeStamp < since.current + STANDS)),
        [top],
    );
}
