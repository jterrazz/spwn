import { settled } from '@spwn/test/double';

import { conformances } from '../../../../../engine/specs/extensiontest/host/__setup__/conforms.ts';
import type { Machine } from '../../../../../engine/specs/extensiontest/host/__setup__/machine.adapter.ts';
import { remember } from '../../../../../extension/bind.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { follows } from '../../../contract/documents.ts';
import type { Step as Shown } from '../../../contract/documents.ts';
import {
    admin,
    digest,
    greeting,
    Held,
    looping,
    machineOf,
    projectOf,
    rooted,
    tools,
} from '../__setup__/proofs.ts';

const files = {
    'admin.yaml': 'greeting: hello\nadmin: git\n',
    'refused.yaml': 'greeting: hello\nadmin: refuse\n',
    'kept.yaml': 'admin: keep\n',
    'loose.yaml': 'admin: loose\ngreeting: hello\n',
    Machinefile: 'greeting: hello\n',
    'quiet.yaml': "greeting: ''\n",
    'loud.yaml': 'greeting: shout\n',
    'broken.yaml': 'greeting: [\n',
    'stranger.yaml': 'greeting: hello\nmoat: deep\n',
    'wrong.yaml': 'greeting: [hello]\n',
    'loops.yaml': 'loop: [a]\nring: [b]\n',
    'left.yaml': 'greeting: left\n',
    'right.yaml': 'greeting: right\n',
    'split.yaml': 'extends: [left.yaml, right.yaml]\n',
    'child.yaml': 'extends: Machinefile\nadmin: git\n',
    'tools.yaml':
        "extends: Machinefile\ntools:\n  - git\n  - node: {version: '^22', global: [pnpm]}\n",
};

const split =
    'machinefile.bad-extends: left.yaml and right.yaml give greeting differently, and neither extends the other';
const loop = 'machinefile.waits-on-itself: loop -> ring -> loop';
const noFile = 'machinefile.no-file: absent.yaml';
const unknownKey = 'machinefile.unknown-key: moat';
const refusedKey = 'machinefile.key-refused: greeting: json: the document holds a list, not a text';
const badFile = 'machinefile.bad-file: broken.yaml: ';
const unreadable = 'machinefile.unreadable: system.outside: ../Machinefile';

function hello(machine: string): Shown {
    return { key: 'greeting', does: `say hello to ${machine}`, run: 'say hello' };
}

function moved(machine: string, file: string, word: string): string {
    return digest(machine, file, {
        key: 'greeting',
        does: `move ${word} on ${machine}`,
        run: `say ${word}`,
    });
}

type Outcome = readonly [
    call: string,
    outcome: string,
    args: readonly string[],
    exit: number,
    answered: string,
    refused: string,
];

function outcomes(): readonly Outcome[] {
    const git = [...rooted('git'), hello('dev')];
    const seen = digest('dev', 'Machinefile', hello('dev'));
    const loud = digest('dev', 'loud.yaml', {
        key: 'greeting',
        does: 'say shout to dev',
        run: 'say shout',
    });
    const move = moved('dev', 'Machinefile', 'hello');
    const louder = moved('dev', 'loud.yaml', 'shout');
    const lab = digest('lab', 'Machinefile', hello('lab'));
    const loose = [...rooted('loose'), hello('moss')];
    return [
        [
            'machinefile.plan',
            'done',
            ['plan', '--on', 'lab'],
            0,
            `{"machine":"lab","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to lab","run":"say hello"}],"digest":"${lab}"}\n`,
            '',
        ],
        [
            'machinefile.plan',
            'done, with nothing to do',
            ['plan', '--on', 'dev', 'quiet.yaml'],
            0,
            `{"machine":"dev","file":"quiet.yaml","steps":[],"digest":"${digest('dev', 'quiet.yaml')}"}\n`,
            '',
        ],
        [
            'machinefile.plan',
            'machinefile.follows-none',
            ['plan', '--on', 'dev'],
            2,
            '',
            'machinefile.follows-none: dev',
        ],
        [
            'machinefile.plan',
            'machinefile.no-file',
            ['plan', '--on', 'dev', 'absent.yaml'],
            2,
            '',
            noFile,
        ],
        [
            'machinefile.plan',
            'machinefile.bad-file',
            ['plan', '--on', 'dev', 'broken.yaml'],
            2,
            '',
            badFile,
        ],
        [
            'machinefile.plan',
            'machinefile.unreadable',
            ['plan', '--on', 'dev', '../Machinefile'],
            2,
            '',
            unreadable,
        ],
        [
            'machinefile.plan',
            'machinefile.unknown-key',
            ['plan', '--on', 'dev', 'stranger.yaml'],
            2,
            '',
            unknownKey,
        ],
        [
            'machinefile.plan',
            'machinefile.key-refused',
            ['plan', '--on', 'dev', 'wrong.yaml'],
            2,
            '',
            refusedKey,
        ],
        [
            'machinefile.plan',
            'machinefile.bad-phase',
            ['plan', '--on', 'dev', 'Machinefile', '--phase', 'dusk'],
            2,
            '',
            'machinefile.bad-phase: dusk',
        ],
        [
            'machinefile.apply',
            'machinefile.bad-phase',
            ['apply', '--on', 'dev', 'Machinefile', '--phase', 'dusk', '--yes'],
            2,
            '',
            'machinefile.bad-phase: dusk',
        ],
        [
            'machinefile.plan',
            'machinefile.waits-on-itself',
            ['plan', '--on', 'dev', 'loops.yaml'],
            1,
            '',
            loop,
        ],
        [
            'machinefile.apply',
            'machinefile.waits-on-itself',
            ['apply', '--on', 'dev', 'loops.yaml', '--yes'],
            1,
            '',
            loop,
        ],
        [
            'machinefile.diff',
            'machinefile.waits-on-itself',
            ['diff', '--on', 'dev', 'loops.yaml'],
            1,
            '',
            loop,
        ],
        [
            'machinefile.plan',
            'machinefile.bad-extends',
            ['plan', '--on', 'dev', 'split.yaml'],
            2,
            '',
            split,
        ],
        [
            'machinefile.apply',
            'machinefile.bad-extends',
            ['apply', '--on', 'dev', 'split.yaml', '--yes'],
            2,
            '',
            split,
        ],
        [
            'machinefile.diff',
            'machinefile.bad-extends',
            ['diff', '--on', 'dev', 'split.yaml'],
            2,
            '',
            split,
        ],
        [
            'machinefile.follow',
            'machinefile.bad-extends',
            ['follow', '--on', 'fen', 'split.yaml'],
            2,
            '',
            split,
        ],

        [
            'machinefile.explain',
            'done',
            ['explain', '--on', 'dev', '--file', 'child.yaml'],
            0,
            '{"machine":"dev","file":"child.yaml","values":[{"key":"admin","value":"git","from":"child.yaml"},{"key":"greeting","value":"hello","from":"Machinefile"}]}\n',
            '',
        ],
        [
            'machinefile.explain',
            'done, one key of the file followed',
            ['explain', '--on', 'lab', 'greeting'],
            0,
            '{"machine":"lab","file":"Machinefile","values":[{"key":"greeting","value":"hello","from":"Machinefile"}]}\n',
            '',
        ],
        [
            'machinefile.explain',
            'machinefile.no-key',
            ['explain', '--on', 'lab', 'moat'],
            2,
            '',
            'machinefile.no-key: moat',
        ],
        [
            'machinefile.explain',
            'done, a name of a list below a key',
            ['explain', '--on', 'dev', 'tools.git', '--file', 'tools.yaml'],
            0,
            '{"machine":"dev","file":"tools.yaml","values":[{"key":"tools.git","value":"git","from":"tools.yaml"}]}\n',
            '',
        ],
        [
            'machinefile.explain',
            'done, a name and everything under it',
            ['explain', '--on', 'dev', 'tools.node', '--file', 'tools.yaml'],
            0,
            '{"machine":"dev","file":"tools.yaml","values":[{"key":"tools.node","value":{"global":["pnpm"],"version":"^22"},"from":"tools.yaml"}]}\n',
            '',
        ],
        [
            'machinefile.explain',
            'done, a path through a mapping',
            ['explain', '--on', 'dev', 'tools.node.version', '--file', 'tools.yaml'],
            0,
            '{"machine":"dev","file":"tools.yaml","values":[{"key":"tools.node.version","value":"^22","from":"tools.yaml"}]}\n',
            '',
        ],
        [
            'machinefile.explain',
            'machinefile.no-key, a path the key does not hold',
            ['explain', '--on', 'dev', 'tools.rust', '--file', 'tools.yaml'],
            2,
            '',
            'machinefile.no-key: tools.rust',
        ],
        [
            'machinefile.explain',
            'machinefile.no-key, a path below a text',
            ['explain', '--on', 'dev', 'greeting.hello', '--file', 'tools.yaml'],
            2,
            '',
            'machinefile.no-key: greeting.hello',
        ],
        [
            'machinefile.explain',
            'machinefile.follows-none',
            ['explain', '--on', 'dev'],
            2,
            '',
            'machinefile.follows-none: dev',
        ],
        [
            'machinefile.explain',
            'machinefile.no-file',
            ['explain', '--on', 'dev', '--file', 'absent.yaml'],
            2,
            '',
            noFile,
        ],
        [
            'machinefile.explain',
            'machinefile.bad-file',
            ['explain', '--on', 'dev', '--file', 'broken.yaml'],
            2,
            '',
            badFile,
        ],
        [
            'machinefile.explain',
            'machinefile.unreadable',
            ['explain', '--on', 'dev', '--file', '../Machinefile'],
            2,
            '',
            unreadable,
        ],
        [
            'machinefile.explain',
            'machinefile.bad-extends',
            ['explain', '--on', 'dev', '--file', 'split.yaml'],
            2,
            '',
            split,
        ],

        [
            'machinefile.apply',
            'confirmation.needed',
            ['apply', '--on', 'dev', 'Machinefile', '--seen', seen],
            2,
            '',
            `confirmation.needed: the machine is changed by the plan ${seen} of Machinefile, and by nothing else`,
        ],
        [
            'machinefile.apply',
            'confirmation.needed, no plan named',
            ['apply', '--on', 'dev', 'Machinefile'],
            2,
            '',
            'confirmation.needed: nothing yet: the plan of Machinefile is shown first, with its digest, and only that plan runs, given back with --seen',
        ],
        [
            'machinefile.apply',
            'machinefile.unseen',
            ['apply', '--on', 'dev', 'Machinefile', '--yes'],
            2,
            '',
            `machinefile.unseen: ${seen}, the plan of Machinefile on dev: greeting: say hello to dev (say hello)`,
        ],
        [
            'machinefile.apply',
            'done',
            ['apply', '--on', 'dev', 'Machinefile', '--seen', seen, '--yes'],
            0,
            `{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to dev","output":"hello"}],"digest":"${seen}"}\n`,
            '',
        ],
        [
            'machinefile.apply',
            'machinefile.plan-changed',
            ['apply', '--on', 'dev', 'loud.yaml', '--seen', seen, '--yes'],
            2,
            '',
            `machinefile.plan-changed: ${seen}`,
        ],
        [
            'machinefile.apply',
            'machinefile.follows-none',
            ['apply', '--on', 'dev', '--yes'],
            2,
            '',
            'machinefile.follows-none: dev',
        ],
        [
            'machinefile.apply',
            'machinefile.no-file',
            ['apply', '--on', 'dev', 'absent.yaml', '--yes'],
            2,
            '',
            noFile,
        ],
        [
            'machinefile.apply',
            'machinefile.bad-file',
            ['apply', '--on', 'dev', 'broken.yaml', '--yes'],
            2,
            '',
            badFile,
        ],
        [
            'machinefile.apply',
            'machinefile.unreadable',
            ['apply', '--on', 'dev', '../Machinefile', '--yes'],
            2,
            '',
            unreadable,
        ],
        [
            'machinefile.apply',
            'machinefile.unknown-key',
            ['apply', '--on', 'dev', 'stranger.yaml', '--yes'],
            2,
            '',
            unknownKey,
        ],
        [
            'machinefile.apply',
            'machinefile.key-refused',
            ['apply', '--on', 'dev', 'wrong.yaml', '--yes'],
            2,
            '',
            refusedKey,
        ],
        [
            'machinefile.apply',
            'machinefile.step-failed',
            ['apply', '--on', 'dev', 'loud.yaml', '--seen', loud, '--yes'],
            1,
            '',
            'machinefile.step-failed: greeting: say shout to dev (exit 1)',
        ],
        [
            'machinefile.apply',
            'machinefile.follows-another',
            ['apply', '--on', 'lab', 'quiet.yaml', '--yes'],
            2,
            '',
            'machinefile.follows-another: Machinefile',
        ],
        [
            'machinefile.apply',
            'done, on a machine that follows the file it is given',
            ['apply', '--on', 'lab', '--seen', lab, '--yes'],
            0,
            `{"machine":"lab","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to lab","output":"hello"}],"digest":"${lab}"}\n`,
            '',
        ],

        [
            'machinefile.plan',
            'done, its admin steps named',
            ['plan', '--on', 'dev', 'admin.yaml'],
            0,
            `{"machine":"dev","file":"admin.yaml","steps":[{"key":"admin","does":"install git as root","run":"apt-get install git","root":true},{"key":"admin","does":"hold git as root","run":"apt-mark hold git","root":true},{"key":"greeting","does":"say hello to dev","run":"say hello"}],"digest":"${digest('dev', 'admin.yaml', ...git)}"}\n`,
            '',
        ],
        [
            'machinefile.apply',
            'done, its two admin steps asked for once',
            [
                'apply',
                '--on',
                'dev',
                'admin.yaml',
                '--seen',
                digest('dev', 'admin.yaml', ...git),
                '--yes',
            ],
            0,
            `{"machine":"dev","file":"admin.yaml","steps":[{"key":"admin","does":"install git as root","output":"as root"},{"key":"admin","does":"hold git as root","output":"as root"},{"key":"greeting","does":"say hello to dev","output":"hello"}],"digest":"${digest('dev', 'admin.yaml', ...git)}"}\n`,
            '',
        ],
        [
            'machinefile.apply',
            'machinefile.root-refused',
            [
                'apply',
                '--on',
                'dev',
                'refused.yaml',
                '--seen',
                digest('dev', 'refused.yaml', ...rooted('refuse'), hello('dev')),
                '--yes',
            ],
            2,
            '',
            'machinefile.root-refused: dev: system.root-refused: the owner',
        ],
        [
            'machinefile.apply',
            'machinefile.root-kept',
            [
                'apply',
                '--on',
                'dev',
                'kept.yaml',
                '--seen',
                digest('dev', 'kept.yaml', ...rooted('keep')),
                '--yes',
            ],
            1,
            '',
            'machinefile.root-kept: dev: system.root-kept: /usr/bin/sudo',
        ],
        [
            'machinefile.apply',
            'machinefile.root-unsupervised',
            [
                'apply',
                '--on',
                'moss',
                'loose.yaml',
                '--seen',
                digest('moss', 'loose.yaml', ...loose),
                '--yes',
            ],
            1,
            '',
            'machinefile.root-unsupervised: moss: system.root-unsupervised: apt-get',
        ],

        [
            'machinefile.diff',
            'done',
            ['diff', '--on', 'lab'],
            0,
            '{"machine":"lab","file":"Machinefile","rows":[{"key":"greeting","state":"changed","steps":[{"key":"greeting","does":"say hello to lab","run":"say hello"}]}]}\n',
            '',
        ],
        [
            'machinefile.diff',
            'done, a key present',
            ['diff', '--on', 'dev', 'quiet.yaml'],
            0,
            '{"machine":"dev","file":"quiet.yaml","rows":[{"key":"greeting","state":"present"}]}\n',
            '',
        ],
        [
            'machinefile.diff',
            'done, with the files',
            ['diff', '--on', 'dev', 'admin.yaml', '--files'],
            0,
            '{"machine":"dev","file":"admin.yaml","rows":[{"key":"admin","state":"changed","steps":[{"key":"admin","does":"install git as root","run":"apt-get install git","root":true},{"key":"admin","does":"hold git as root","run":"apt-mark hold git","root":true}],"writes":[{"does":"install git as root","files":["/usr/bin/git"]},{"does":"hold git as root","unknown":"apt says no file"}]},{"key":"greeting","state":"changed","steps":[{"key":"greeting","does":"say hello to dev","run":"say hello"}],"writes":[{"does":"say hello to dev"}]}]}\n',
            '',
        ],
        [
            'machinefile.diff',
            'machinefile.follows-none',
            ['diff', '--on', 'dev'],
            2,
            '',
            'machinefile.follows-none: dev',
        ],
        [
            'machinefile.diff',
            'machinefile.no-file',
            ['diff', '--on', 'dev', 'absent.yaml'],
            2,
            '',
            noFile,
        ],
        [
            'machinefile.diff',
            'machinefile.bad-file',
            ['diff', '--on', 'dev', 'broken.yaml'],
            2,
            '',
            badFile,
        ],
        [
            'machinefile.diff',
            'machinefile.unreadable',
            ['diff', '--on', 'dev', '../Machinefile'],
            2,
            '',
            unreadable,
        ],
        [
            'machinefile.diff',
            'machinefile.unknown-key',
            ['diff', '--on', 'dev', 'stranger.yaml'],
            2,
            '',
            unknownKey,
        ],
        [
            'machinefile.diff',
            'machinefile.key-refused',
            ['diff', '--on', 'dev', 'wrong.yaml'],
            2,
            '',
            refusedKey,
        ],

        [
            'machinefile.follow',
            'machinefile.no-file',
            ['follow', '--on', 'fen', 'absent.yaml'],
            2,
            '',
            noFile,
        ],
        [
            'machinefile.follow',
            'machinefile.bad-file',
            ['follow', '--on', 'fen', 'broken.yaml'],
            2,
            '',
            badFile,
        ],
        [
            'machinefile.follow',
            'machinefile.unreadable',
            ['follow', '--on', 'fen', '../Machinefile'],
            2,
            '',
            unreadable,
        ],
        [
            'machinefile.follow',
            'machinefile.unknown-key',
            ['follow', '--on', 'fen', 'stranger.yaml'],
            2,
            '',
            unknownKey,
        ],
        [
            'machinefile.plan',
            'machinefile.follows-none, after every refused follow',
            ['plan', '--on', 'fen'],
            2,
            '',
            'machinefile.follows-none: fen',
        ],
        [
            'machinefile.follow',
            'done',
            ['follow', '--on', 'fen', 'quiet.yaml'],
            0,
            '{"machine":"fen","file":"quiet.yaml","was":""}\n',
            '',
        ],
        [
            'machinefile.list',
            'done',
            ['list', '--on', 'fen'],
            0,
            '{"machine":"fen","files":[{"file":"quiet.yaml","source":"project","matches":true}]}\n',
            '',
        ],
        [
            'machinefile.list',
            'done, a file the machine does not match',
            ['list', '--on', 'lab'],
            0,
            '{"machine":"lab","files":[{"file":"Machinefile","source":"project","matches":false}]}\n',
            '',
        ],
        [
            'machinefile.list',
            'done, following none',
            ['list', '--on', 'dev'],
            0,
            '{"machine":"dev","files":[]}\n',
            '',
        ],
        [
            'machinefile.follow',
            'done, from another file',
            ['follow', '--on', 'fen', 'Machinefile'],
            0,
            '{"machine":"fen","file":"Machinefile","was":"quiet.yaml"}\n',
            '',
        ],
        [
            'machinefile.follow',
            'machinefile.bad-nightly',
            ['follow', '--on', 'fen', 'Machinefile', '--nightly', '25:00'],
            2,
            '',
            'machinefile.bad-nightly: 25:00',
        ],
        [
            'machinefile.follow',
            'machinefile.bad-nightly, both',
            ['follow', '--on', 'fen', 'Machinefile', '--nightly', '03:00', '--no-nightly'],
            2,
            '',
            'machinefile.bad-nightly: --nightly 03:00 --no-nightly',
        ],
        [
            'machinefile.follow',
            'done, nightly',
            ['follow', '--on', 'fen', 'Machinefile', '--nightly', '03:00'],
            0,
            '{"machine":"fen","file":"Machinefile","was":"Machinefile","nightly":"03:00"}\n',
            '',
        ],
        [
            'machinefile.follow',
            'done, the hour unchanged',
            ['follow', '--on', 'fen', 'Machinefile'],
            0,
            '{"machine":"fen","file":"Machinefile","was":"Machinefile","nightly":"03:00"}\n',
            '',
        ],
        [
            'machinefile.follow',
            'done, no nightly',
            ['follow', '--on', 'fen', 'Machinefile', '--no-nightly'],
            0,
            '{"machine":"fen","file":"Machinefile","was":"Machinefile"}\n',
            '',
        ],
        [
            'machinefile.plan',
            'done, of the file followed',
            ['plan', '--on', 'fen'],
            0,
            `{"machine":"fen","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to fen","run":"say hello"}],"digest":"${digest('fen', 'Machinefile', hello('fen'))}"}\n`,
            '',
        ],
        [
            'machinefile.unfollow',
            'confirmation.needed',
            ['unfollow', '--on', 'fen'],
            2,
            '',
            'confirmation.needed: the machine is no longer brought to what its file says; nothing installed is removed',
        ],
        [
            'machinefile.unfollow',
            'done',
            ['unfollow', '--on', 'fen', '--yes'],
            0,
            '{"machine":"fen","file":"","was":"Machinefile"}\n',
            '',
        ],
        [
            'machinefile.unfollow',
            'done, following none',
            ['unfollow', '--on', 'fen', '--yes'],
            0,
            '{"machine":"fen","file":"","was":""}\n',
            '',
        ],
        [
            'machinefile.plan',
            'machinefile.follows-none, once unfollowed',
            ['plan', '--on', 'fen'],
            2,
            '',
            'machinefile.follows-none: fen',
        ],

        [
            'machinefile.validate',
            'done',
            [
                'validate',
                '--on',
                'fen',
                'Machinefile',
                'stranger.yaml',
                'wrong.yaml',
                'absent.yaml',
            ],
            0,
            '{"valid":false,"files":[{"file":"Machinefile","refused":[]},' +
                '{"file":"stranger.yaml","refused":[{"place":"moat","says":"nothing in this build owns that key, so the whole file is refused and nothing was planned","write":"run `extensions list` to read the keys this build holds, then remove the key or use a build that holds its owner"}]},' +
                '{"file":"wrong.yaml","refused":[{"place":"greeting","says":"json: the document holds a list, not a text","write":"write under the key the document its owner reads"}]},' +
                '{"file":"absent.yaml","refused":[{"place":"","says":"machinefile.no-file: absent.yaml","write":"write the file, or name another"}]}]}\n',
            '',
        ],
        [
            'machinefile.validate',
            'done, every file valid',
            ['validate', '--on', 'fen', 'Machinefile', 'admin.yaml'],
            0,
            '{"valid":true,"files":[{"file":"Machinefile","refused":[]},{"file":"admin.yaml","refused":[]}]}\n',
            '',
        ],

        [
            'machinefile.update',
            'confirmation.needed',
            ['update', '--on', 'dev', 'Machinefile', '--seen', move],
            2,
            '',
            `confirmation.needed: the machine is changed by the update ${move} of Machinefile, and by nothing else; the file is not written`,
        ],
        [
            'machinefile.update',
            'machinefile.unseen',
            ['update', '--on', 'dev', 'Machinefile', '--yes'],
            2,
            '',
            `machinefile.unseen: ${move}, the update of Machinefile on dev: greeting: move hello on dev (say hello)`,
        ],
        [
            'machinefile.update',
            'done',
            ['update', '--on', 'dev', 'Machinefile', '--seen', move, '--yes'],
            0,
            `{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"move hello on dev","output":"hello"}],"digest":"${move}"}\n`,
            '',
        ],
        [
            'machinefile.update',
            'done, with nothing that moves',
            ['update', '--on', 'dev', 'quiet.yaml', '--seen', digest('dev', 'quiet.yaml'), '--yes'],
            0,
            `{"machine":"dev","file":"quiet.yaml","steps":[],"digest":"${digest('dev', 'quiet.yaml')}"}\n`,
            '',
        ],
        [
            'machinefile.update',
            'machinefile.plan-changed',
            ['update', '--on', 'dev', 'loud.yaml', '--seen', move, '--yes'],
            2,
            '',
            `machinefile.plan-changed: ${move}`,
        ],
        [
            'machinefile.update',
            'machinefile.step-failed',
            ['update', '--on', 'dev', 'loud.yaml', '--seen', louder, '--yes'],
            1,
            '',
            'machinefile.step-failed: greeting: move shout on dev (exit 1)',
        ],
        [
            'machinefile.update',
            'machinefile.follows-none',
            ['update', '--on', 'dev', '--yes'],
            2,
            '',
            'machinefile.follows-none: dev',
        ],
        [
            'machinefile.update',
            'machinefile.follows-another',
            ['update', '--on', 'lab', 'quiet.yaml', '--yes'],
            2,
            '',
            'machinefile.follows-another: Machinefile',
        ],
        [
            'machinefile.update',
            'machinefile.no-file',
            ['update', '--on', 'dev', 'absent.yaml', '--yes'],
            2,
            '',
            noFile,
        ],
        [
            'machinefile.update',
            'machinefile.bad-file',
            ['update', '--on', 'dev', 'broken.yaml', '--yes'],
            2,
            '',
            badFile,
        ],
        [
            'machinefile.update',
            'machinefile.unreadable',
            ['update', '--on', 'dev', '../Machinefile', '--yes'],
            2,
            '',
            unreadable,
        ],
        [
            'machinefile.update',
            'machinefile.unknown-key',
            ['update', '--on', 'dev', 'stranger.yaml', '--yes'],
            2,
            '',
            unknownKey,
        ],
        [
            'machinefile.update',
            'machinefile.key-refused',
            ['update', '--on', 'dev', 'wrong.yaml', '--yes'],
            2,
            '',
            refusedKey,
        ],
        [
            'machinefile.update',
            'machinefile.waits-on-itself',
            ['update', '--on', 'dev', 'loops.yaml', '--yes'],
            1,
            '',
            loop,
        ],
        [
            'machinefile.update',
            'machinefile.bad-extends',
            ['update', '--on', 'dev', 'split.yaml', '--yes'],
            2,
            '',
            split,
        ],
        [
            'machinefile.update',
            'machinefile.root-refused',
            [
                'update',
                '--on',
                'dev',
                'refused.yaml',
                '--seen',
                digest('dev', 'refused.yaml', ...rooted('refuse'), {
                    key: 'greeting',
                    does: 'move hello on dev',
                    run: 'say hello',
                }),
                '--yes',
            ],
            2,
            '',
            'machinefile.root-refused: dev: system.root-refused: the owner',
        ],
        [
            'machinefile.update',
            'machinefile.root-kept',
            [
                'update',
                '--on',
                'dev',
                'kept.yaml',
                '--seen',
                digest('dev', 'kept.yaml', ...rooted('keep')),
                '--yes',
            ],
            1,
            '',
            'machinefile.root-kept: dev: system.root-kept: /usr/bin/sudo',
        ],
        [
            'machinefile.update',
            'machinefile.root-unsupervised',
            [
                'update',
                '--on',
                'moss',
                'loose.yaml',
                '--seen',
                digest('moss', 'loose.yaml', ...rooted('loose'), {
                    key: 'greeting',
                    does: 'move hello on moss',
                    run: 'say hello',
                }),
                '--yes',
            ],
            1,
            '',
            'machinefile.root-unsupervised: moss: system.root-unsupervised: apt-get',
        ],
    ];
}

describe('outcomes', () => {
    afterEach(settled);

    test('testEveryDeclaredOutcomeOfMachinefile: every declared outcome of the calls, once, through the command derived from their declaration', async () => {
        // Given - machines held in memory over the files of a project behind the door: `dev` follows no file, `lab`
        // follows `Machinefile`, `fen` is made to follow one and to stop, and `moss` has a port whose guard of `apt-get
        // install loose` is killed
        const project = await projectOf(files);
        const root = new Held();
        const loosened = new Held();
        loosened.unsupervised = 'apt-get install loose';
        const keys = [greeting, admin, tools, ...looping];
        const part = compose(project.files, keys, root.port);
        const machines = new Map<string, Machine>(
            ['dev', 'lab', 'fen'].map((name) => [name, machineOf(name, part)]),
        );
        machines.set('moss', machineOf('moss', compose(project.files, keys, loosened.port)));
        await remember(background(), machines.get('lab') as Machine, follows, {
            file: 'Machinefile',
        });

        // When - each outcome is asked of its machine
        const proven = new Set<string>();
        const wrong: string[] = [];
        for (const [call, outcome, args, exit, answered, refused] of outcomes()) {
            const machine = machines.get(args[2] ?? '') as Machine;
            const [told, said, failed] = await machine.command('machinefile', ...args);
            const tail = outcome === 'machinefile.bad-file' && failed.startsWith(badFile);
            if (told !== exit || said !== answered || (failed !== refused && !tail)) {
                wrong.push(
                    `${call}, ${outcome}: exit ${String(told)}, answered ${said}, refused ${failed}`,
                );
            }
            proven.add(`${call} ${outcome}`);
        }

        // Then - each answered exactly, nothing ran but the steps of the applies and updates, the rights were asked once
        // per apply or update with admin steps, naming them all, and every declared outcome of every call is proven
        const dev = machines.get('dev') as Machine;
        const unproven = (part.calls ?? []).flatMap((bound) => {
            const meta = bound(dev).meta();
            return [
                ...(proven.has(`${meta.name} done`) ? [] : [`${meta.name} done`]),
                ...(meta.confirms && !proven.has(`${meta.name} confirmation.needed`)
                    ? [`${meta.name} confirmation.needed`]
                    : []),
                ...meta.errors
                    .filter((mode) => !proven.has(`${meta.name} ${mode.code}`))
                    .map((mode) => `${meta.name} ${mode.code}`),
            ];
        });
        expect(wrong).toStrictEqual([]);
        expect(unproven).toStrictEqual([]);
        expect(dev.ran).toStrictEqual([
            'say hello',
            'say shout',
            'say hello',
            'say hello',
            'say shout',
        ]);
        expect(machines.get('fen')?.ran).toStrictEqual([]);
        expect(root.asked).toStrictEqual([
            [
                'admin: install git as root (apt-get install git)',
                'admin: hold git as root (apt-mark hold git)',
            ],
            [
                'admin: install refuse as root (apt-get install refuse)',
                'admin: hold refuse as root (apt-mark hold refuse)',
            ],
            [
                'admin: install keep as root (apt-get install keep)',
                'admin: hold keep as root (apt-mark hold keep)',
            ],
            [
                'admin: install refuse as root (apt-get install refuse)',
                'admin: hold refuse as root (apt-mark hold refuse)',
            ],
            [
                'admin: install keep as root (apt-get install keep)',
                'admin: hold keep as root (apt-mark hold keep)',
            ],
        ]);
        expect([root.ran, root.ended]).toStrictEqual([
            [
                'apt-get install git',
                'apt-mark hold git',
                'apt-get install keep',
                'apt-mark hold keep',
                'apt-get install keep',
                'apt-mark hold keep',
            ],
            3,
        ]);
        expect([loosened.ran, loosened.ended, machines.get('moss')?.ran]).toStrictEqual([
            ['apt-get install loose', 'apt-get install loose'],
            2,
            [],
        ]);
    });

    test('testAnApplyRunsThePlanItShowedOrNothing: with no digest it shows the plan, a plan changed since is refused, the plan shown again runs', async () => {
        // Given - a machine over a project whose file says hello
        const project = await projectOf({ Machinefile: 'greeting: hello\n' });
        const dev = machineOf('dev', compose(project.files, [greeting], undefined));
        const shown = digest('dev', 'Machinefile', hello('dev'));

        // When - an apply with no digest, then the file changes and the digest shown is given, then the new plan's
        const first = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--yes',
        );
        project.lay('Machinefile', 'greeting: there\n');
        const changed = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--seen',
            shown,
            '--yes',
        );
        const ranBefore = [...dev.ran];
        const again = digest('dev', 'Machinefile', {
            key: 'greeting',
            does: 'say there to dev',
            run: 'say there',
        });
        const last = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--seen',
            again,
            '--yes',
        );

        // Then - the first runs nothing and shows the plan, the second is refused, the third runs that plan alone
        expect([first, changed, ranBefore]).toStrictEqual([
            [
                2,
                '',
                `machinefile.unseen: ${shown}, the plan of Machinefile on dev: greeting: say hello to dev (say hello)`,
            ],
            [2, '', `machinefile.plan-changed: ${shown}`],
            [],
        ]);
        expect([last, dev.ran]).toStrictEqual([
            [
                0,
                `{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say there to dev","output":"there"}],"digest":"${again}"}\n`,
                '',
            ],
            ['say there'],
        ]);
    });

    test('testTheBrickConformsToTheAPI: every concept of the API says nothing against the brick', async () => {
        // Given - the brick composed over an empty project, with no key and no port
        const project = await projectOf();
        const part = compose(project.files, [], undefined);

        // When - each concept of the API is run on it
        const said: string[] = [];
        for (const [name, refusals] of conformances(part)) {
            said.push(...(await refusals()).map((one) => `${name}: ${one}`));
        }

        // Then - none says anything against it
        expect(said).toStrictEqual([]);
    });
});
