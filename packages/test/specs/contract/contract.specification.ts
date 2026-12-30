import { contract } from '../../cell/src/service.ts';
import { specification } from '../../specification/specification.ts';

const { cleanup, integration } = specification.integration({
    services: { vm: contract() },
});

export { integration };

afterAll(cleanup);
