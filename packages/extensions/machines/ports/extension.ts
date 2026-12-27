import type { Extension } from '@spwn/core/extension';

import { declared } from './internal/application/declaration.ts';
import { answering, clock } from './internal/infrastructure/clock/clock.ts';
import { ports as drawn } from './internal/infrastructure/page/ports.ts';

// value: the ports of a machine: what listens on it, and a share of a port beyond it, to its private network or to the
// internet through Tailscale on that machine, each program cut off at 30 s on the host's clock; ported from
// `packages/extensions/machines/ports/extension.go`, written against `@spwn/core/extension` alone.
export function ports(): Extension {
    return declared({ bound: clock(answering), drawn });
}
