import { settled } from '@spwn/emulate';

import { runnerContract } from '../__setup__/contract.ts';
import { fake, fakeSystems } from '../__setup__/fake.ts';

afterEach(settled);

describe.each(fakeSystems)('fake — on %s', (system) => {
    runnerContract(`testTheFakeRunsAsTheComputerDoes: ${system}`, (installed) =>
        fake(system, installed),
    );
});
