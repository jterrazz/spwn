import { cell } from '../../cell/src/service.ts';
import { specification } from '../../specification/specification.ts';

export const { cleanup, integration } = specification.integration({
    services: { cell: cell({ users: [{ name: 'alice' }] }) },
});

afterAll(cleanup);
