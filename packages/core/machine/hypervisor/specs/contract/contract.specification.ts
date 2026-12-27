import { contract } from '@spwn/test/cell';
import { specification } from '@spwn/test/specification';

export const { cleanup, integration } = specification.integration({ services: { vm: contract() } });

afterAll(cleanup);
