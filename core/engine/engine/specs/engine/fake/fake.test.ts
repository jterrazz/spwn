import { configurationSuite } from '../../__setup__/configuration.ts';
import { heldConfiguration } from '../../__setup__/fake.ts';

describe('testTheFakeHoldsAConfiguration', () => {
    configurationSuite((written) =>
        heldConfiguration(written ? new Map([['engine', new Map([['hypervisor', 'stub']])]]) : new Map()),
    );
});
