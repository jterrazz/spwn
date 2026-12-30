import { ubuntu } from '../../double/src/services.ts';
import { specification } from '../../specification/specification.ts';

const { cleanup, cli } = specification.cli('/usr/bin/touch', {
    services: { machine: ubuntu.compose() },
});

export { cli };

afterAll(cleanup);
