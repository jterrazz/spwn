import { specification } from '../../../../specification/specification.ts';
import { cell, contract } from '../../service.ts';

export const { cleanup, integration } = specification.integration({
    services: { box: cell(), vm: contract() },
});

afterAll(cleanup);
