import { listeners } from '../listeners.ts';
import { target } from '../ports.ts';
import { read } from '../tailnet.ts';

const plain = read(
    '{"TCP":{"3000":{"HTTP":true}},"Web":{"box.tail0.ts.net:3000":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}}}',
);
const secure = read(
    '{"TCP":{"3000":{"HTTPS":true}},"Web":{"box.tail0.ts.net:3000":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}}}',
);
const funnelled = read(
    '{"TCP":{"443":{"HTTPS":true}},"Web":{"box.tail0.ts.net:443":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}},"AllowFunnel":{"box.tail0.ts.net:443":true}}',
);
const served = read(
    '{"TCP":{"443":{"HTTPS":true}},"Web":{"box.tail0.ts.net:443":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}}}',
);

function refusal(output: string): string {
    try {
        return `read ${String(read(output).entries.length)} entries`;
    } catch (error) {
        return error instanceof Error ? 'refused' : 'thrown';
    }
}

function airPlay(): void {
    // Given - ControlCenter listens on both AirPlay ports and one unrelated port
    const ports = listeners('macos', 'p12\ncControlCenter\nn*:5000\nn*:7000\nn*:7777\n');

    // Then - only its listeners on ports 5000 and 7000 are identified as AirPlay
    expect(ports.map((one) => one.program)).toStrictEqual([
        'AirPlay (ControlCenter)',
        'AirPlay (ControlCenter)',
        'ControlCenter',
    ]);
    expect(listeners('macos', 'p13\ncOther\nn*:5000')[0]?.program).toBe('Other');
}

describe('ports', () => {
    test('only ControlCenter on its two AirPlay ports is identified as AirPlay', airPlay);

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

    test.each([
        ['a funnel on a listener served to the tailnet alone', served, true, false],
        ['a serve on a listener the internet reaches', funnelled, false, false],
        ['a funnel on a listener the internet reaches', funnelled, true, true],
        ['a serve on a listener served to the tailnet alone', served, false, true],
    ])(
        'an entry reached by another audience is not the one Spwn set: %s',
        (_name, tailnet, funnel, want) => {
            // Given - the entry Spwn set on 443 for port 3000, to the internet or to the tailnet alone
            const set = { funnel, port: 3000, served: 443, target: target(3000) };

            // Then - a tailnet that serves it to the other audience does not have it
            expect(tailnet.has(set)).toBe(want);
        },
    );

    test.each([
        ['Web is a list', '{"Web":[]}'],
        ['Web is a word', '{"Web":"x","TCP":3}'],
        ['a listener is a word', '{"Web":{"box.tail0.ts.net:443":"x"}}'],
        ['Handlers is a number', '{"Web":{"box.tail0.ts.net:443":{"Handlers":5}}}'],
        ['a handler is a list', '{"Web":{"box.tail0.ts.net:443":{"Handlers":{"/":[]}}}}'],
        ['Proxy is a number', '{"Web":{"box.tail0.ts.net:443":{"Handlers":{"/":{"Proxy":7}}}}}'],
        ['TCP is a list', '{"TCP":[]}'],
        ['a port of TCP is a word', '{"TCP":{"443":"x"}}'],
        ['HTTP is a word', '{"TCP":{"443":{"HTTP":"yes"}}}'],
        ['AllowFunnel is a list', '{"AllowFunnel":[]}'],
        ['a listener of AllowFunnel is a word', '{"AllowFunnel":{"box.tail0.ts.net:443":"true"}}'],
    ])(
        'a tailnet whose answer has the wrong shape is refused, never read as empty: %s',
        (_name, output) => {
            // Given - what `tailscale serve status --json` printed, with one field of the wrong type

            // Then - it is refused, as Go's decoding refuses it
            expect(refusal(output)).toBe('refused');
        },
    );

    test('a field Tailscale leaves null or out reads as nothing served there', () => {
        // Given - an answer whose every field is null, and one with none

        // Then - both read as a network that serves nothing, as Go's decoding reads them
        expect([
            refusal('{"Web":null,"TCP":null,"AllowFunnel":null}'),
            refusal('{"Web":{"box.tail0.ts.net:443":{"Handlers":{"/":{"Proxy":null}}}}}'),
            refusal('{}'),
            refusal('null'),
        ]).toStrictEqual(['read 0 entries', 'read 1 entries', 'read 0 entries', 'read 0 entries']);
    });
});
