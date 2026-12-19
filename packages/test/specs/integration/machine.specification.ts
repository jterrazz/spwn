import { ubuntu } from '../../double/src/services.ts';
import { specification } from '../../specification/specification.ts';

export const { cleanup, integration } = specification.integration({
    services: { machine: ubuntu.compose() },
});

afterAll(cleanup);
