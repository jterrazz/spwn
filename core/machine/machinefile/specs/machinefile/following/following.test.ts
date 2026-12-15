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
} from '../__setup__/outcomes.ts';
import type { Outcome } from '../__setup__/outcomes.ts';
import { digest, named } from '../__setup__/proofs.ts';

function was(file: string, nightly: string): string {
    return `{"machine":"fen","file":"Machinefile","was":"${file}"${nightly}}`;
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
        done('done, from another file', 'follow --on fen Machinefile', was('quiet.yaml', '')),
        no(
            'machinefile.bad-nightly',
            'follow --on fen Machinefile --nightly 25:00',
            'machinefile.bad-nightly: 25:00 is no time of day as HH:MM',
        ),
        no(
            'machinefile.bad-nightly, both',
            'follow --on fen Machinefile --nightly 03:00 --no-nightly',
            'machinefile.bad-nightly: --nightly 03:00 and --no-nightly were both given',
        ),
        done(
            'done, nightly',
            'follow --on fen Machinefile --nightly 03:00',
            was('Machinefile', ',"nightly":"03:00"'),
        ),
        done(
            'done, the hour unchanged',
            'follow --on fen Machinefile',
            was('Machinefile', ',"nightly":"03:00"'),
        ),
        done(
            'done, no nightly',
            'follow --on fen Machinefile --no-nightly',
            was('Machinefile', ''),
        ),
        done(
            'done, of the file followed',
            'plan --on fen',
            `{"machine":"fen","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to fen","run":"say hello"}],"digest":"${fen}"}`,
        ),
        no(
            'confirmation.needed',
            'unfollow --on fen',
            'confirmation.needed: the machine is no longer brought to what its file says; nothing installed is removed',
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
        done(
            'done',
            'validate --on fen Machinefile stranger.yaml wrong.yaml absent.yaml',
            '{"valid":false,"files":[{"file":"Machinefile","refused":[]},' +
                '{"file":"stranger.yaml","refused":[{"place":"moat","says":"nothing in this build owns that key, so the whole file is refused and nothing was planned","write":"a plugin goes under `plugins:`, by a name `library list` shows; any other key is one `extensions list` names: remove the key, or use a build that holds its owner"}]},' +
                '{"file":"wrong.yaml","refused":[{"place":"greeting","says":"json: the document holds a list, not a text","write":"read why above, then write under the key what its owner reads: a plugin by a name `library list` shows, a setting by a value it declares"}]},' +
                '{"file":"absent.yaml","refused":[{"place":"","says":"the project holds no file of that name: absent.yaml","write":"write the file, or name another"}]}]}',
        ),
        done(
            'done, an unknown key near a key it owns',
            'validate --on fen near.yaml',
            '{"valid":false,"files":[{"file":"near.yaml","refused":[{"place":"greting","says":"nothing in this build owns that key, so the whole file is refused and nothing was planned; the nearest key it owns is `greeting`","write":"a plugin goes under `plugins:`, by a name `library list` shows; any other key is one `extensions list` names: remove the key, or use a build that holds its owner"}]}]}',
        ),
        done(
            'done, every file valid',
            'validate --on fen Machinefile admin.yaml',
            '{"valid":true,"files":[{"file":"Machinefile","refused":[]},{"file":"admin.yaml","refused":[]}]}',
        ),
    ];
}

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
        expect([wrong, unprovenOf(ground, proven, calls)]).toStrictEqual([[], []]);
        expect(named(ground.machines, 'fen').ran).toStrictEqual([]);
    });
});
