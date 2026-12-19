import { cell as box } from '../../../cell/src/service.ts';
import { specification } from '../../../specification/specification.ts';

export const { cleanup, integration } = specification.integration({
    services: { held: box() },
});

afterAll(cleanup);
