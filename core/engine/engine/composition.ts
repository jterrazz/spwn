import { bind } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Status } from './contract/status.ts';
import { statusOf } from './contract/status.ts';

export { home } from './internal/infrastructure/process/environment.ts';

// invariant: the calls the engine composes, each bound to the engine that started: the one list the shipped engine
// serves, and the one the differential reads as the calls the port declares.
export function calls(started: Omit<Status, 'open'>): readonly Handler[] {
    return [
        bind(
            statusOf,
            async () =>
                await Promise.resolve({
                    open: true,
                    pid: started.pid,
                    since: started.since,
                    socket: started.socket,
                }),
        ),
    ];
}
