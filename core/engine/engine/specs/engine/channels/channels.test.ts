import { bind } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import { compare, greet } from '../../../../../kernel/channel/channel.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { channels } from '../../../composition.ts';

const grant = wire.document('grant', { grant: wire.text(), part: wire.text() });

const parted = wire.document('parted', { part: wire.text() });

function listed(name: string, answers: typeof grant | typeof parted): Handler {
    return bind(
        {
            answers,
            errors: [],
            example: name.replaceAll('.', ' '),
            far: true,
            inputs: {},
            mark: 'reads',
            name,
            summary: 'List.',
        },
        async () => await Promise.resolve({ grant: '', part: '' }),
    );
}

const names = ['grants.list', 'device.list', 'permissions.list', 'vault.list', 'example.list'];

describe('channels', () => {
    test('testEveryChannelOfSecurityIsAGuard', () => {
        // Given - five far calls, one a channel, the four of security among them
        const calls = names.map((name) => listed(name, grant));
        const here = channels(calls);
        const guards = here.filter((one) => one.guard).map((one) => one.channel);

        // Then - each of the four is marked a guard, and the fifth is not
        expect(guards).toStrictEqual(['device', 'grants', 'permissions', 'vault']);

        // Then - a guard that differs between two engines refuses the whole link, by its own name
        const refused = guards.map((guard) => {
            const there = channels(
                names.map((name) => listed(name, name.startsWith(`${guard}.`) ? parted : grant)),
            );
            const verdict = compare(
                greet({ commit: '', version: '0.42.0' }, here),
                greet({ commit: '', version: '0.43.0' }, there),
            );
            return [verdict.open(), verdict.refused];
        });
        expect(refused).toStrictEqual(guards.map((guard) => [false, guard]));
    });
});
