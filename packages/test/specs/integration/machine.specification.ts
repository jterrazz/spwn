import { ubuntu } from '../../double/src/services.ts';
import { specification } from '../../specification/specification.ts';

const { cleanup, integration } = specification.integration({
    services: { machine: ubuntu.compose() },
});

export { integration };

afterAll(cleanup);
