import { macos, ubuntu } from '../../double/src/services.ts';
import { specification } from '../../specification/specification.ts';

const { cleanup, integration } = specification.integration({
    services: { darwin: macos.compose(), linux: ubuntu.compose() },
});

export { integration };

afterAll(cleanup);
