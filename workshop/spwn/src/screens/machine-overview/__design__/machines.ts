import { defineFixtures } from '@jterrazz/design/workshop';

export const machineSamples = defineFixtures({
    stopped: () =>
        ({
            identity: {
                name: 'dev',
                kind: 'guest',
                detail: 'Linux · 4 cores · 8 GB',
                status: { tone: 'off', label: 'Stopped' },
            },
            active: false,
            mac: false,
            load: { kind: 'missing', reason: 'No reading yet' },
            memory: { kind: 'missing', reason: 'No reading yet' },
        }) as const,
});
