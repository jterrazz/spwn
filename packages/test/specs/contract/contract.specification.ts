import { contract } from '../../cell/src/service.ts';
import { specification } from '../../specification/specification.ts';

export const { cleanup, integration } = specification.integration({
    services: { vm: contract() },
});

afterAll(cleanup);
