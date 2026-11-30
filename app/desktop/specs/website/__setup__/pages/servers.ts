import type { Asked, Cell, PageDocument } from '@spwn/extension';

import { badge, call, pressed, quiet } from '../../../../src/infrastructure/outbound/demo/cells.ts';
import { counted, machine, scope, scoped, shows } from './scoped.ts';

// value: the servers of the demo, as `servers list --all-machines` answers them: the machine, its health, its check,
// value: its uptime over thirty days, and its tries to come back in the last ten minutes.
const SERVERS: readonly {
    readonly check: string;
    readonly health: Cell;
    readonly on: string;
    readonly restarts: string;
    readonly uptime: string;
}[] = [
    {
        check: 'http://127.0.0.1:8080/health',
        health: badge('ok', 'Healthy'),
        on: 'Mac mini',
        restarts: '0 in 10 min',
        uptime: '99.93 % over 30 days, 1 down',
    },
    {
        check: 'db:5432',
        health: badge('warn', 'Check silent'),
        on: 'linux-dev',
        restarts: '2 in 10 min',
        uptime: '97.41 % over 30 days, 3 down',
    },
];

/** The page of Servers: the machines Spwn keeps, each with its health and its uptime, and the button that disables one. */
export function servers(asked: Asked): PageDocument {
    const picked = scoped(asked);
    const kept = SERVERS.filter((server) => shows(server.on, picked));
    return {
        blocks: [
            {
                columns: ['Machine', 'Health', 'Check', 'Uptime', 'Brought back', ''],
                kind: 'table',
                none: 'This machine is no server: `spwn servers enable` makes it one.',
                rows: kept.map((server) => [
                    machine(server.on),
                    server.health,
                    quiet(server.check),
                    quiet(server.uptime),
                    quiet(server.restarts),
                    pressed(
                        call('Disable', 'servers.disable', {
                            asks: { kind: 'yes' },
                            target: server.on,
                        }),
                    ),
                ]),
                title: '',
            },
        ],
        says: `${counted(kept.length, 'server', 'servers')} kept: started again when they stop, and watched by their check`,
        scope: scope(picked),
    };
}
