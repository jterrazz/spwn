import { createContext, useCallback, useContext, useEffect, useId, useState } from 'react';
import type { ReactElement } from 'react';

import { OLDER_SAID } from '../../../../application/fleet/read.ts';

// invariant: what an older Spwn does not give is said once a page, with what to do.
export function olderSaid(lacks: Readonly<Record<string, boolean>>): string | undefined {
    const names = Object.keys(lacks).filter((name) => lacks[name] === true);
    const last = names.at(-1);
    if (last === undefined) {
        return undefined;
    }
    const listed = names.length < 2 ? last : `${names.slice(0, -1).join(', ')} or ${last}`;
    return `This Spwn is older: it does not give ${listed}. Install the latest Spwn to see them.`;
}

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
