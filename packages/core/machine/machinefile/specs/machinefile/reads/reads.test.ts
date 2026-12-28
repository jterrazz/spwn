import { settled } from '@spwn/test/double';

import {
    asked,
    done,
    groundOf,
    hello,
    loop,
    no,
    refusedKey,
    split,
    unprovenOf,
    unreadables,
} from '../../../__tests__/machinefile/outcomes.ts';
import type { Outcome } from '../../../__tests__/machinefile/outcomes.ts';
import { digest, named } from '../../../__tests__/machinefile/proofs.ts';

function toolsAt(path: string, value: string): string {
    return `{"machine":"dev","file":"tools.yaml","values":[{"key":"${path}","value":${value},"from":"tools.yaml"}]}`;
}

function plans(): readonly Outcome[] {
    const lab = digest('lab', 'Machinefile', hello('lab'));
    const quiet = digest('dev', 'quiet.yaml');
    return [
        done(
            'done',
            'plan --on lab',
            `{"machine":"lab","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to lab","run":"say hello"}],"digest":"${lab}"}`,
        ),
        done(
            'done, with nothing to do',
            'plan --on dev quiet.yaml',
            `{"machine":"dev","file":"quiet.yaml","steps":[],"digest":"${quiet}"}`,
        ),
        no('machinefile.no-row', 'plan --on lab --only absent', 'machinefile.no-row: absent'),
        no('machinefile.follows-none', 'plan --on dev', 'machinefile.follows-none: dev'),
        ...unreadables('plan --on dev'),
        no('machinefile.key-refused', 'plan --on dev wrong.yaml', refusedKey),
        no(
            'machinefile.bad-phase',
            'plan --on dev Machinefile --phase dusk',
            'machinefile.bad-phase: dusk',
        ),
        no('machinefile.waits-on-itself', 'plan --on dev loops.yaml', loop, 1),
        no('machinefile.bad-extends', 'plan --on dev split.yaml', split),
    ];
}

function explains(): readonly Outcome[] {
    return [
        done(
            'done',
            'explain --on dev --file child.yaml',
            '{"machine":"dev","file":"child.yaml","values":[{"key":"admin","value":"git","from":"child.yaml"},{"key":"greeting","value":"hello","from":"Machinefile"}]}',
        ),
        done(
            'done, one key of the file followed',
            'explain --on lab greeting',
            '{"machine":"lab","file":"Machinefile","values":[{"key":"greeting","value":"hello","from":"Machinefile"}]}',
        ),
        no('machinefile.no-key', 'explain --on lab moat', 'machinefile.no-key: moat'),
        done(
            'done, a name of a list below a key',
            'explain --on dev tools.git --file tools.yaml',
            toolsAt('tools.git', '"git"'),
        ),
        done(
            'done, a name and everything under it',
            'explain --on dev tools.node --file tools.yaml',
            toolsAt('tools.node', '{"global":["pnpm"],"version":"^22"}'),
        ),
        done(
            'done, a path through a mapping',
            'explain --on dev tools.node.version --file tools.yaml',
            toolsAt('tools.node.version', '"^22"'),
        ),
        no(
            'machinefile.no-key, a path the key does not hold',
            'explain --on dev tools.rust --file tools.yaml',
            'machinefile.no-key: tools.rust',
        ),
        no(
            'machinefile.no-key, a path below a text',
            'explain --on dev greeting.hello --file tools.yaml',
            'machinefile.no-key: greeting.hello',
        ),
        no('machinefile.follows-none', 'explain --on dev', 'machinefile.follows-none: dev'),
        ...unreadables('explain --on dev --file').slice(0, 3),
        no('machinefile.bad-extends', 'explain --on dev --file split.yaml', split),
    ];
}

function diffs(): readonly Outcome[] {
    return [
        done(
            'done',
            'diff --on lab',
            '{"machine":"lab","file":"Machinefile","rows":[{"key":"greeting","state":"changed","steps":[{"key":"greeting","does":"say hello to lab","run":"say hello"}]}]}',
        ),
        done(
            'done, a key present',
            'diff --on dev quiet.yaml',
            '{"machine":"dev","file":"quiet.yaml","rows":[{"key":"greeting","state":"present"}]}',
        ),
        done(
            'done, with the files',
            'diff --on dev admin.yaml --files',
            '{"machine":"dev","file":"admin.yaml","rows":[{"key":"admin","state":"changed","steps":[{"key":"admin","does":"install git as root","run":"apt-get install git","root":true},{"key":"admin","does":"hold git as root","run":"apt-mark hold git","root":true}],"writes":[{"does":"install git as root","files":["/usr/bin/git"]},{"does":"hold git as root","unknown":"apt says no file"}]},{"key":"greeting","state":"changed","steps":[{"key":"greeting","does":"say hello to dev","run":"say hello"}],"writes":[{"does":"say hello to dev"}]}]}',
        ),
        no('machinefile.follows-none', 'diff --on dev', 'machinefile.follows-none: dev'),
        ...unreadables('diff --on dev'),
        no('machinefile.key-refused', 'diff --on dev wrong.yaml', refusedKey),
        no('machinefile.waits-on-itself', 'diff --on dev loops.yaml', loop, 1),
        no('machinefile.bad-extends', 'diff --on dev split.yaml', split),
    ];
}

describe('reads', () => {
    afterEach(settled);

    test('every declared outcome of the calls that read a file and never act: plan, explain and diff', async () => {
        // Given - the machines of the outcome tables
        const ground = await groundOf();

        // When - each outcome is asked of its machine
        const [wrong, proven] = await asked(ground, [...plans(), ...explains(), ...diffs()]);

        // Then - each answered exactly, every declared outcome is proven, nothing ran and no right was asked
        const calls = ['machinefile.plan', 'machinefile.explain', 'machinefile.diff'];
        expect([wrong, unprovenOf(ground, proven, calls)]).toStrictEqual([[], []]);
        expect([named(ground.machines, 'dev').ran, ground.root.asked]).toStrictEqual([[], []]);
    });
});
