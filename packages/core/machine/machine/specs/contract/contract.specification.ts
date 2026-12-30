import { contract } from '@spwn/test/cell';
import { specification } from '@spwn/test/specification';

const { cleanup, integration } = specification.integration({ services: { vm: contract() } });

export { integration };

afterAll(cleanup);
