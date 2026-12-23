import { endedWithin, unmade } from '../__setup__/homes.ts';
import { digestOf, doesOf, edited, openedOver, started } from './__setup__/fleet.ts';
import { asked, done, followed, refusal, replaced } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

const files = {
    'machinefiles/dev.yaml':
        "kind: machinefile\nsummary: 'A machine with two tools.'\nplugins:\n    - '@fleet/tool'\n    - '@fleet/word'\n",
    'plugins/tool.yaml':
        "kind: plugin\nsummary: 'A tool apt installs.'\napp:\n    install:\n        apt: tool\n",
    'plugins/word.yaml':
        "kind: plugin\nsummary: 'A word.'\napp:\n    install:\n        script:\n            - run: echo word\n              installed-if: { path: ~/.word }\n",
};
const on = ['--on', 'dev'];

describe('steps', () => {
    test('a step that fails is named, and the next plan holds what is left and applies once its cause is repaired', async () => {
        // Given - an Ubuntu that follows a file of two plugins, whose apt installs nothing
        const { engine, place } = await openedOver('linux');
        await started(place);
        followed(place, files);
        asked(place, 'machinefile', 'follow', '@fleet/dev', ...on);
        const plan = () => asked(place, 'machinefile', 'plan', ...on);
        const apply = (seen: string) =>
            asked(place, 'machinefile', 'apply', ...on, '--seen', seen, '--yes');
        const first = plan();
        const repair = replaced(
            place,
            'sudo',
            'echo "E: Could not get lock /var/lib/dpkg/lock-frontend" >&2\nexit 100\n',
        );

        // When - it is applied, apt is repaired, then what is left is planned and applied
        const refused = apply(digestOf(first.stdout));
        repair();
        const left = plan();
        const repaired = apply(digestOf(left.stdout));
        const after = plan();
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the step is refused by its code, the second apply ends well and nothing is left
        expect([first, refused, left, repaired, after].map((ran) => refusal(ran))).toStrictEqual([
            done,
            [1, 'machinefile.step-failed', ''],
            done,
            done,
            done,
        ]);
        expect([doesOf(left.stdout).length > 0, doesOf(after.stdout), ended]).toStrictEqual([
            true,
            [],
            0,
        ]);
    }, 240_000);

    test('a manager the plugin does not name moves nothing, and an update of a changed plugin waits for its install', async () => {
        // Given - an Ubuntu that holds two plugins of the fleet, one by apt and one by its own words
        const { engine, place } = await openedOver('linux');
        await started(place);
        const clone = followed(place, files);
        const installs = (name: string) =>
            asked(place, 'plugins', 'install', name, ...on, '--confirm', name);
        const held = ['@fleet/tool', '@fleet/word'].map((name) => installs(name));

        // When - one is moved to a manager it does not name, and updated after its file changed, before that change is taken, once it is, and after an install
        const moved = asked(place, 'plugins', 'move', '@fleet/tool', '--to', 'bun', ...on);
        edited(clone, 'tool', 'apt: [tool, more]', 'apt: tool');
        const update = () =>
            asked(place, 'plugins', 'update', '@fleet/tool', ...on, '--confirm', '@fleet/tool');
        const unread = update();
        asked(place, 'sources', 'update', 'fleet', '--yes');
        const changed = update();
        const again = installs('@fleet/tool');
        const updated = update();
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each is refused by its code, and what each refusal names lets the update through
        expect(
            [...held, moved, unread, changed, again, updated].map((ran) => refusal(ran)),
        ).toStrictEqual([
            done,
            done,
            [2, 'plugins.no-way', ''],
            [2, 'library.clone-moved', ''],
            [2, 'plugins.source-changed', ''],
            done,
            done,
        ]);
        expect(ended).toBe(0);
    }, 240_000);
});
