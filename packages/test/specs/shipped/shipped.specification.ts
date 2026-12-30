import { cell } from '../../cell/src/service.ts';
import { ubuntu } from '../../double/src/services.ts';
import { specification } from '../../specification/specification.ts';

const { cleanup, cli } = specification.cli('/usr/bin/env', {
    services: { cell: cell(), machine: ubuntu.compose({ bin: true }) },
});

export { cli };

afterAll(cleanup);
