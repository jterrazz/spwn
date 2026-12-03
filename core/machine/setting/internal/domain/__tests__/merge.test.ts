import { marshal } from '../../../../../kernel/call/json.ts';
import { merge, owner, unmerge } from '../merge.ts';
import type { Entry } from '../merge.ts';

// value: the owner's file, two spaces deep, with keys in an order of his.
const his = `{
  "theme": "dark",
  "hooks": {
    "PreToolUse": "his-hook"
  },
  "editor": {
    "tabSize": 4
  }
}
`;

const fragment =
    '{"hooks":{"PreToolUse":"spwn-hook","Stop":"rtk"},"editor":{"tabSize":2,"rulers":[80]},"telemetry":{"off":true}}';

function refusal(run: () => unknown): string {
    try {
        run();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('merge', () => {
    test('testAMergeKeepsTheOwnersTreeAndTheTakingBackGivesBackHisFile: what the file does not hold is added, and the taking back gives his file again', () => {
        // Given - the owner's file and a fragment that overlaps it
        const [merged, wrote, kept] = merge(his, fragment, new Map());

        // When - what the merge wrote is taken back
        const back = unmerge(merged, wrote);

        // Then - every value of his stays in its place, and taken back the file is his byte for byte
        expect([merged, kept, back]).toStrictEqual([
            `{
  "theme": "dark",
  "hooks": {
    "PreToolUse": "his-hook",
    "Stop": "rtk"
  },
  "editor": {
    "tabSize": 4,
    "rulers": [
      80
    ]
  },
  "telemetry": {
    "off": true
  }
}
`,
            [
                { path: 'hooks.PreToolUse', whose: owner },
                { path: 'editor.tabSize', whose: owner },
            ],
            [his, []],
        ]);
    });

    test('testAValueTheOwnerPutInAContainerAMergeMadeIsHis: the container stays his after the taking back, and after the next', () => {
        // Given - a container a merge made, in which the owner put a value of his
        const [, wrote] = merge('{}\n', '{"telemetry":{"off":true}}', new Map());
        const [back] = unmerge('{"telemetry":{"off":true,"mine":1}}', wrote);

        // When - the same fragment is merged again, then taken back
        const [again, wroteAgain] = merge(back, '{"telemetry":{"off":true}}', new Map());
        const [second] = unmerge(again, wroteAgain);

        // Then - his value and its container stay both times
        expect([back, second]).toStrictEqual([
            '{\n  "telemetry": {\n    "mine": 1\n  }\n}\n',
            '{\n  "telemetry": {\n    "mine": 1\n  }\n}\n',
        ]);
    });

    test('testTheTakingBackSaysAValueEditedSince: a value edited since the merge wrote it is left and said by its path', () => {
        // Given - a value a merge wrote, edited since
        const [, wrote] = merge('', '{"hooks":{"Stop":"rtk"}}', new Map());

        // When - the merge is taken back
        const taken = unmerge('{"hooks":{"Stop":"his"}}', wrote);

        // Then - the value stays, said by its path
        expect(taken).toStrictEqual([
            '{\n  "hooks": {\n    "Stop": "his"\n  }\n}\n',
            ['hooks.Stop'],
        ]);
    });

    test("testAValueAnotherSettingHoldsIsNamedItsAndNeverTheOwners: a value another setting wrote is said to be that setting's", () => {
        // Given - a file another setting wrote a value in
        const [, theirs] = merge('', '{"hooks":{"Stop":"rtk"}}', new Map());
        const [file] = merge('', '{"hooks":{"Stop":"rtk"}}', new Map());

        // When - a fragment gives that key another value
        const { 2: kept } = merge(
            file,
            '{"hooks":{"Stop":"other"}}',
            new Map<string, readonly Entry[]>([['rtk-hook', theirs]]),
        );

        // Then - the value kept is that setting's
        expect(kept).toStrictEqual([{ path: 'hooks.Stop', whose: "rtk-hook's" }]);
    });

    test('testAFragmentThatChangesAKeysShapeLeavesWhatTheOwnerPutInIt: a key the fragment gives another shape keeps his value', () => {
        // Given - a file whose key holds a text
        const file = '{"hooks":"his"}';

        // When - a fragment makes that key an object
        const [merged, wrote, kept] = merge(file, '{"hooks":{"Stop":"rtk"}}', new Map());

        // Then - his text stays, nothing is written, and it is said kept
        expect([merged, wrote, kept.length]).toStrictEqual(['{\n  "hooks": "his"\n}\n', [], 1]);
    });

    test('testAFileThatHoldsNoObjectIsRefused: a file or a fragment that holds no object is refused for what it is', () => {
        // Given - a list, a broken file, and a fragment of a text
        const refused = [
            refusal(() => merge('[1]', '{}', new Map())),
            refusal(() => merge('{', '{}', new Map())),
            refusal(() => merge('', '"x"', new Map())),
        ];

        // Then - each is refused, saying what it holds
        expect(refused).toStrictEqual([
            'holds no object',
            'is no JSON: unexpected end of JSON input',
            'the fragment holds no object',
        ]);
    });

    test('testWhatAMergeWroteIsKeptAsJSON: what a merge wrote is a record written and read back as JSON', () => {
        // Given - what a merge wrote
        const [, wrote] = merge('', fragment, new Map());

        // When - it is written as JSON and read back
        const read: unknown = JSON.parse(marshal(wrote));

        // Then - it reads back the same
        expect(read).toStrictEqual(wrote);
    });
});
