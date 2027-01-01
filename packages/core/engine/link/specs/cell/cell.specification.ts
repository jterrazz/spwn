import { cell } from '@spwn/test/cell';
import { specification } from '@spwn/test/specification';

const { cleanup, integration } = specification.integration({ services: { cell: cell() } });

export { integration };

afterAll(cleanup);
