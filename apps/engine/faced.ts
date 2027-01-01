import type { Gated } from '@spwn/core/engine/engine/contract/scoped';
import { brick } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';

import { closed } from './asked.ts';
import type { Bound } from './bounded.ts';
import { keptBy, refusing } from './ended.ts';
import type { Acts } from './ended.ts';
import { writeFor } from './quiet.ts';
import type { Logged } from './serve.ts';

// value: what the gate is put before a call with: what judges it, none refusing every machine, the journal and the log.
export type Faced = Acts &
    Logged & {
        readonly bound?: Bound | undefined;
        readonly gated?: Gated | undefined;
    };

// invariant: the gate is around all that answers a call: one it refuses waits for nothing, and is a line of the
// machine that asked it, a read as well.
export function faced(answering: Handler, asked: Faced): Handler {
    const { gated = closed } = asked;
    const kept = keptBy(asked, answering.meta());
    return gated(
        answering,
        (failing, says, asker) => {
            writeFor(asker, asked, { about: brick(failing), says });
        },
        kept && refusing(kept),
    );
}
