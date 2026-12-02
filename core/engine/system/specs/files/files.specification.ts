import { specification } from '@spwn/test/specification';
import { macos, ubuntu } from '@spwn/test/systems';

import { accountOn } from '../../internal/infrastructure/local/__tests__/__setup__/accounts.ts';

export const { cleanup, integration } = specification.integration({
    services: {
        darwin: macos.compose({ ground: [accountOn('darwin')] }),
        linux: ubuntu.compose({ ground: [accountOn('linux')] }),
    },
});

afterAll(cleanup);
