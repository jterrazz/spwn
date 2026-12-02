import type { Service } from '../../../service.ts';
import { specification } from '../../specification.ts';

// value: a service written by hand that says it is a cell and checks nothing, as no service of the package does.
const forged: Service<object> = {
    end: () => undefined,
    start: () => ({ handle: {}, reset: () => undefined }),
    tier: 'cell',
};

export const { cleanup, cli } = specification.cli('/usr/bin/touch', { services: { cell: forged } });

afterAll(cleanup);
