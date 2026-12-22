import { createContext, useCallback, useContext, useEffect, useId, useState } from 'react';
import type { ReactElement } from 'react';

import { OLDER_SAID } from '../../../../application/fleet/read.ts';

type Lacks = (id: string, is: boolean) => void;

// value: the parts of a page this Spwn is too old to fill, for the page to say so once.
export function useLacking() {
    const [ids, setIds] = useState<readonly string[]>([]);
    const lacking = useCallback<Lacks>((id, is) => {
        setIds((was) =>
            was.includes(id) === is ? was : is ? [...was, id] : was.filter((one) => one !== id),
        );
    }, []);
    return { lacking, some: ids.length > 0 };
}

// value: given by a page of many cards, which says the sentence of them all above them.
export const SaidOnce = createContext<Lacks | undefined>(undefined);

// invariant: an older Spwn is no failure, so it has no red dot; and it is said once a page, its cards keeping a dash.
export function Older(): ReactElement {
    const lacking = useContext(SaidOnce);
    const id = useId();
    useEffect(() => {
        lacking?.(id, true);
        return () => {
            lacking?.(id, false);
        };
    }, [id, lacking]);
    return lacking === undefined ? (
        <p className="t2">{OLDER_SAID}</p>
    ) : (
        <span className="t3" title={OLDER_SAID}>
            —
        </span>
    );
}
