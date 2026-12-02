import { host, imageDisk } from '../__setup__/gateway.ts';
import { Host } from '../__setup__/host.adapter.ts';

const cases = host((...fleet) => {
    const opened = new Host(...fleet).says('up\n', 3, 'sh', '-c', 'echo up; exit 3');
    opened.disk = imageDisk;
    return opened;
});

describe('the fake host', () => {
    test.each(cases.map((one) => [one.name, one] as const))('testTheFakeIsAHost: %s', async (_, one) => {
        // Given - a host held in memory, laid with the machines the case names

        // When - the case acts on it and reads what it holds
        const [got, want] = await one.run();

        // Then - it reads what every adapter of Host must
        expect(got).toStrictEqual(want);
    });
});
