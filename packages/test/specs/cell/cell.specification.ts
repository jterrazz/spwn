import { cell } from '../../cell/src/service.ts';
import { specification } from '../../specification/specification.ts';

const { cleanup, integration } = specification.integration({
    services: { cell: cell({ users: [{ name: 'alice' }] }) },
});

export { integration };

afterAll(cleanup);
