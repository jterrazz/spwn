import { newMachine } from '@spwn/core/extensiontest';

import { meterSuite } from '../../gatewaytest/meter.ts';
import { fake } from '../meter.ts';

const probe = { name: 'probe', summary: 'a probe' } as const;

describe('fake', () => {
    meterSuite('testTheFakeMeasuresAMachine', (reading, silent) => ({
        machine: newMachine('dev', probe),
        meter: fake(silent ? new Map() : new Map([['dev', reading]])),
    }));
});
