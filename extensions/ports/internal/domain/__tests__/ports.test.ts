import { target } from '../ports.ts';
import { read } from '../tailnet.ts';

const plain = read(
    '{"TCP":{"3000":{"HTTP":true}},"Web":{"box.tail0.ts.net:3000":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}}}',
);
const secure = read(
    '{"TCP":{"3000":{"HTTPS":true}},"Web":{"box.tail0.ts.net:3000":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}}}',
);

describe('ports', () => {
    test.each([
        ['https on a plain listener', plain, false, false],
        ['http on an https listener', secure, true, false],
        ['http on a plain listener', plain, true, true],
        ['https on an https listener', secure, false, true],
    ])(
        'testAnEntryServedByTheOtherSchemeIsNotTheOneSpwnSet: %s',
        (_name, tailnet, servedPlain, want) => {
            // Given - the entry Spwn set on port 3000, served over https or plain http
            const set = {
                funnel: false,
                plain: servedPlain,
                port: 3000,
                served: 3000,
                target: target(3000),
            };

            // Then - a tailnet that serves it by the other scheme does not have it
            expect(tailnet.has(set)).toBe(want);
        },
    );
});
