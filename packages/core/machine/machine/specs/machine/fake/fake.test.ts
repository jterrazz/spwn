import { imageDisk, suite } from '../../../__tests__/machine/gateway.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';

const cases = suite((...fleet) => {
    const opened = new Host(...fleet).says('up\n', 3, 'sh', '-c', 'echo up; exit 3');
    opened.disk = imageDisk;
    return opened;
});

describe('fake', () => {
    test.each(cases.map((one) => [one.name, one] as const))(
        'testTheFakeIsAHost: %s',
        async (_, one) => {
            // Given - a host held in memory, laid with the machines the case names

            // When - the case acts on it and reads what it holds
            const [got, want] = await one.run();

            // Then - it reads what every adapter of Host must
            expect(got).toStrictEqual(want);
        },
    );
});
