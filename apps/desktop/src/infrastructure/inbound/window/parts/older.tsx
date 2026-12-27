import type { ReactElement } from 'react';

import { OLDER_SAID } from '../../../../application/fleet/read.ts';

// invariant: another version of Spwn is no failure: its sentence has no red dot, and stands where the thing is missing.
export function Older(): ReactElement {
    return <p className="t2">{OLDER_SAID}</p>;
}
