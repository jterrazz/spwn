import { settled } from '@spwn/test/double';

import {
    asked,
    done,
    groundOf,
    hello,
    no,
    split,
    unprovenOf,
    unreadables,
} from '../../../__tests__/machinefile/outcomes.ts';
import type { Outcome } from '../../../__tests__/machinefile/outcomes.ts';
import { digest, named } from '../../../__tests__/machinefile/proofs.ts';

function was(file: string): string {
    return `{"machine":"fen","file":"Machinefile","was":"${file}"}`;
}

function following(): readonly Outcome[] {
    const fen = digest('fen', 'Machinefile', hello('fen'));
    return [
        ...unreadables('follow --on fen'),
        no('machinefile.bad-extends', 'follow --on fen split.yaml', split),
        no(
            'machinefile.follows-none, after every refused follow',
            'plan --on fen',
            'machinefile.follows-none: fen',
        ),
        done(
            'done',
            'follow --on fen quiet.yaml',
            '{"machine":"fen","file":"quiet.yaml","was":""}',
        ),
        done(
            'done',
            'list --on fen',
            '{"machine":"fen","files":[{"file":"quiet.yaml","source":"project","matches":true}]}',
        ),
        done(
            'done, a file the machine does not match',
            'list --on lab',
            '{"machine":"lab","files":[{"file":"Machinefile","source":"project","matches":false}]}',
        ),
        done('done, following none', 'list --on dev', '{"machine":"dev","files":[]}'),
        done('done, from another file', 'follow --on fen Machinefile', was('quiet.yaml')),
        done('done, the same file again', 'follow --on fen Machinefile', was('Machinefile')),
        done(
            'done, of the file followed',
            'plan --on fen',
            `{"machine":"fen","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to fen","run":"say hello"}],"digest":"${fen}"}`,
        ),
        no(
            'confirmation.needed',
            'unfollow --on fen',
            'confirmation.needed: the machine is no longer brought to what its file says; its scopes and its protection are withdrawn, nothing installed is removed, and a plan already running its steps finishes them',
        ),
        done('done', 'unfollow --on fen --yes', '{"machine":"fen","file":"","was":"Machinefile"}'),
        done(
            'done, following none',
            'unfollow --on fen --yes',
            '{"machine":"fen","file":"","was":""}',
        ),
        no(
            'machinefile.follows-none, once unfollowed',
            'plan --on fen',
            'machinefile.follows-none: fen',
        ),
    ];
}

function validations(): readonly Outcome[] {
    return [
        no(
            'machinefile.invalid',
            'validate --on fen Machinefile stranger.yaml wrong.yaml absent.yaml',
            'machinefile.invalid: stranger.yaml: moat: nothing in this build owns that key, so the whole file is refused and nothing was planned; ' +
                'wrong.yaml: greeting: json: the document holds a list, not a text; ' +
                'absent.yaml: the project holds no file of that name: absent.yaml',
        ),
        no(
            'machinefile.invalid, an unknown key near a key it owns',
            'validate --on fen near.yaml',
            'machinefile.invalid: near.yaml: greting: nothing in this build owns that key, so the whole file is refused and nothing was planned; the nearest key it owns is `greeting`',
        ),
        done(
            'done',
            'validate --on fen Machinefile admin.yaml',
            '{"valid":true,"files":[{"file":"Machinefile","refused":[]},{"file":"admin.yaml","refused":[]}]}',
        ),
    ];
}

// value: the outcomes no table of one machine and one caller reaches: `acting` proves the first, and the attacks on
// scopes the second.
const elsewhere = [
    'machinefile.unfollow machinefile.applying',
    'machinefile.unfollow machinefile.key-refused',
];

describe('following', () => {
    afterEach(settled);

    test('every declared outcome of the calls that set what a machine follows, list it and validate files', async () => {
        // Given - the machines of the outcome tables, `fen` following no file yet
        const ground = await groundOf();

        // When - each outcome is asked of its machine, in order, `fen` made to follow and to stop
        const [wrong, proven] = await asked(ground, [...following(), ...validations()]);

        // Then - each answered exactly, every declared outcome is proven, and nothing ran on `fen`
        const calls = [
            'machinefile.follow',
            'machinefile.list',
            'machinefile.unfollow',
            'machinefile.validate',
        ];
        expect([
            wrong,
            unprovenOf(ground, new Set([...proven, ...elsewhere]), calls),
        ]).toStrictEqual([[], []]);
        expect(named(ground.machines, 'fen').ran).toStrictEqual([]);
    });
});
