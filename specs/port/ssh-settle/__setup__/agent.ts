import type { Duplex } from 'node:stream';

import { agent } from '../../../../core/engine/link/internal/infrastructure/door/agent.ts';
import { background } from '../../../../core/kernel/confirmation/context.ts';
import { asynchronous } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';

// invariant: one connection of the link's own agent (`core/engine/link`) is served, with a device key that signs by a
// Promise: the agent holds the device key alone, signs only the publickey login of that key, and its login bound to
// the host is pinned and not forwarded.
export const serveAgent = async (
    stream: Duplex,
    key: DeviceKey,
    pinned: (line: string) => boolean,
): Promise<void> => {
    await agent(background(), stream, asynchronous(key), async (_context, line) => {
        await Promise.resolve();
        return pinned(line);
    });
};
