import { applies } from '@spwn/core/extension';

import { followsItsMac, notAMac } from '../../../contract/awake.ts';
import { awake } from '../../../extension.ts';

const kept =
    '{"machine":"This Mac","battery":true,"percent":85,"on-battery":false,"kept":{"for":14400,"left":11520,"battery":false}}';

const keptPage =
    '{"actions":[{"kind":"call","asks":{"kind":"none"},"call":"awake.off","label":"End now","target":"This Mac","weight":"danger"}],"blocks":[{"kind":"split","main":[{"kind":"form","aside":{"kind":"badge","text":"Awake · 3 h 12 min left","tone":"ok"},"rows":[{"control":{"kind":"choice","options":[{"action":{"kind":"call","asks":{"kind":"none"},"call":"awake.off","label":"Off","target":"This Mac","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"30m"},"asks":{"kind":"none"},"call":"awake.keep","label":"30 min","target":"This Mac","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"1h"},"asks":{"kind":"none"},"call":"awake.keep","label":"1 h","target":"This Mac","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"4h"},"asks":{"kind":"none"},"call":"awake.keep","label":"4 h","target":"This Mac","weight":"plain"},"picked":true},{"action":{"kind":"call","arguments":{"for":"24h"},"asks":{"kind":"none"},"call":"awake.keep","label":"24 h","target":"This Mac","weight":"plain"},"picked":false}]},"detail":"From 1 minute to 24 hours, then it ends by itself","label":"Keep awake"},{"control":{"kind":"switch","on":false,"press":{"kind":"call","arguments":{"battery":"true","for":"4h"},"asks":{"kind":"none"},"call":"awake.keep","label":"Also on battery","target":"This Mac","weight":"plain"}},"detail":"Otherwise unplugging ends it","label":"Also on battery"}],"title":"This Mac"}],"side":[{"kind":"facts","facts":[{"label":"Kept for","value":{"kind":"text","quiet":true,"text":"4 h"}},{"label":"Ends","value":{"kind":"text","quiet":true,"text":"in 3 h 12 min"}},{"label":"Lid closed","value":{"kind":"text","quiet":true,"text":"ends it"}},{"label":"Unplugged","value":{"kind":"text","quiet":true,"text":"ends it"}}],"title":"Now on This Mac"}]}],"says":"Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac."}';

const asleep = '{"machine":"Mac mini","battery":false,"percent":0,"on-battery":false,"kept":null}';

const asleepPage =
    '{"blocks":[{"kind":"split","main":[{"kind":"form","aside":{"kind":"badge","text":"Sleeps normally","tone":"plain"},"rows":[{"control":{"kind":"choice","options":[{"action":{"kind":"call","asks":{"kind":"none"},"call":"awake.off","label":"Off","target":"Mac mini","weight":"plain"},"picked":true},{"action":{"kind":"call","arguments":{"for":"30m"},"asks":{"kind":"none"},"call":"awake.keep","label":"30 min","target":"Mac mini","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"1h"},"asks":{"kind":"none"},"call":"awake.keep","label":"1 h","target":"Mac mini","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"4h"},"asks":{"kind":"none"},"call":"awake.keep","label":"4 h","target":"Mac mini","weight":"plain"},"picked":false},{"action":{"kind":"call","arguments":{"for":"24h"},"asks":{"kind":"none"},"call":"awake.keep","label":"24 h","target":"Mac mini","weight":"plain"},"picked":false}]},"detail":"Mac mini has no battery: it is kept on its power adapter alone","label":"Keep awake"}],"title":"Mac mini"}],"side":[]}],"says":"Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac."}';

describe('page', () => {
    test("testThePageIsTheDesktopsAwakePage: the desktop's Awake page, of a Mac kept and of one asleep", () => {
        // Given - the answers of two reads
        const blocks = awake().pages?.[0]?.blocks;

        // When - the page is drawn of each
        const drawn = [kept, asleep].map((answer) =>
            blocks === undefined ? '' : JSON.stringify(blocks(answer)),
        );

        // Then - each is the desktop's Awake page, byte for byte
        expect(drawn).toStrictEqual([keptPage, asleepPage]);
    });

    test('the extension of Awake applies to the Mac the engine runs on alone, so no machine of the fleet lists it', () => {
        // Given - the extension of Awake, and a Mac host, a macOS guest and a Linux guest
        const mac = { arch: 'arm64', distro: 'macos', like: [], system: 'macos', version: '26.1' };
        const ubuntu = {
            arch: 'aarch64',
            distro: 'ubuntu',
            like: ['debian'],
            system: 'linux',
            version: '24.04',
        };

        // When - each machine is asked whether Awake applies there
        const told = [
            applies(awake(), { ...mac, role: 'host' }),
            applies(awake(), { ...mac, role: 'guest' }),
            applies(awake(), { ...ubuntu, role: 'guest' }),
        ];

        // Then - its one part is placed on `macos.host`, which the host alone resolves
        expect(
            awake().adapters?.map((part) => [part.name, part.by.map((one) => one.on)]),
        ).toStrictEqual([['power', [{ role: 'host', system: 'macos' }]]]);
        expect(told).toStrictEqual([true, false, false]);
    });

    test('a machine that follows its Mac, or is no Mac, draws the page empty, never a page that could not be read', () => {
        // Given - the page the extension gives

        // When - the refusals it names as a state of the machine are read
        const states = awake().pages?.[0]?.emptyWhen?.map((one) => one.code);

        // Then - both are states, and a fault reading the machine is none
        expect(states).toStrictEqual([followsItsMac.code, notAMac.code]);
    });
});
