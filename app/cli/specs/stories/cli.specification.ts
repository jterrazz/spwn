import { specification } from '@jterrazz/test';
import { afterAll } from 'vitest';

import { OPENED } from '../__setup__/built.js';

export const { cleanup, cli } = await specification.cli(OPENED, {
    defaults: {
        GNUPGHOME: null,
        HOME: '$WORKDIR/.home',
        SPWN_CLI_DESKTOP: '$WORKDIR/desktop/open',
        SPWN_ENGINE_HYPERVISOR: '$WORKDIR/hypervisor/tart',
        SPWN_HOME: null,
        TART_HOME: '$WORKDIR/inherited',
        SSH_AGENT_PID: null,
        SSH_AUTH_SOCK: null,
        XDG_CACHE_HOME: '$WORKDIR/.home/cache',
        XDG_CONFIG_HOME: '$WORKDIR/.home/config',
        XDG_DATA_HOME: '$WORKDIR/.home/data',
        XDG_STATE_HOME: '$WORKDIR/.home/state',
    },
});

afterAll(cleanup);
