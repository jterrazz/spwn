import { marshal } from '../../../../../kernel/call/json.ts';
import { projectOf } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import { followsNone } from '../../../contract/modes.ts';
import { plan } from '../../../internal/infrastructure/page/plan.ts';

describe('page', () => {
    test('testThePageOfAMachinefileAppliesThePlanItShowsAndNoOther: its steps, its digest, and one Apply that hands back that digest', () => {
        // Given - a plan of two steps, one an admin step, and a plan with nothing to do
        const planned =
            '{"machine":"dev","file":"machines/dev.yaml","digest":"6f5fd6b874e3a3ad","steps":[{"key":"tools","does":"install git","run":"apt-get install -y git","root":true},{"key":"dotfiles","does":"write .gitconfig","run":"write ~/.gitconfig"}]}';
        const nothing =
            '{"machine":"dev","file":"machines/dev.yaml","digest":"e3b0c44298fc1c14","steps":[]}';

        // When - each is folded into the page
        const [page, empty] = [plan(planned), plan(nothing)];

        // Then - the page holds the plan exactly, and a plan with nothing to do offers no Apply
        expect(marshal(page)).toBe(
            '{"actions":[{"kind":"call","arguments":{"seen":"6f5fd6b874e3a3ad"},"asks":{"kind":"yes"},"call":"machinefile.apply","label":"Apply","target":"dev","weight":"primary"}],' +
                '"blocks":[{"kind":"facts","facts":[{"label":"File","value":{"kind":"text","quiet":false,"text":"machines/dev.yaml"}},{"label":"Digest","value":{"kind":"text","quiet":false,"text":"6f5fd6b874e3a3ad"}}],"title":"Plan"},' +
                '{"kind":"table","columns":["Key","Does","Runs","As"],"none":"Nothing to do: dev is what machines/dev.yaml declares.","rows":[' +
                '[{"kind":"text","quiet":false,"text":"tools"},{"kind":"text","quiet":false,"text":"install git"},{"kind":"text","quiet":true,"text":"apt-get install -y git"},{"kind":"badge","text":"Admin","tone":"warn"}],' +
                '[{"kind":"text","quiet":false,"text":"dotfiles"},{"kind":"text","quiet":false,"text":"write .gitconfig"},{"kind":"text","quiet":true,"text":"write ~/.gitconfig"},{"kind":"badge","text":"User","tone":"plain"}]],"title":"Steps"}],' +
                '"says":"machines/dev.yaml · 2 steps"}',
        );
        expect([empty.actions ?? [], empty.says]).toStrictEqual([
            [],
            'machines/dev.yaml · 0 steps',
        ]);
    });

    test('a machine that follows no Machinefile draws the page empty, never a plan that could not be read', async () => {
        // Given - the page the brick gives
        const project = await projectOf();

        // When - the refusals it names as a state of the machine are read
        const states = compose(project.files, [], undefined).pages?.[0]?.emptyWhen;

        // Then - a fresh machine that follows no file is one, and no other refusal is
        expect(states?.map((one) => one.code)).toStrictEqual([followsNone.code]);
    });
});
