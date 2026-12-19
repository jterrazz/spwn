import { macos, ubuntu } from '../../double/src/services.ts';
import { specification } from '../../specification/specification.ts';

export const { cleanup, integration } = specification.integration({
    services: { darwin: macos.compose(), linux: ubuntu.compose() },
});

afterAll(cleanup);
