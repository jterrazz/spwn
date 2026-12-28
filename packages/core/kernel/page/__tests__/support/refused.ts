import {
    browser,
    card,
    cards,
    choice,
    choosing,
    code,
    form,
    item,
    list,
    meter,
    quantity,
    setting,
    share,
    shares,
    sought,
    split,
    stage,
    steps,
    switcher,
    twig,
    words,
    written,
} from '../../page.ts';
import type { Block, Choosing } from '../../page.ts';
import { plain } from './blocks.ts';
import { off } from './wire.ts';

function picking(label: string): Choosing {
    return choosing({ action: plain('example.off', label) });
}

const pints = off(quantity({ unit: 'GB' }), { unit: 'pints' });
const current = stage({ current: true, label: 'A', opens: 'guide/a' });
const twoOptions = choice({ options: [picking('Off'), picking('1 h')] });
const crowded = form({
    rows: [setting({ control: twoOptions, label: 'Say it' })],
    title: 'Greeting',
});

// value: blocks that hold what their closed lists do not, each with the sentence it is refused by.
export const refusedBlocks: readonly (readonly [string, Block])[] = [
    [
        'block 1: a line of "File" is "removed", which is none of [added changed plain]',
        code({ lines: [off(written({ change: 'plain' }), { change: 'removed' })], title: 'File' }),
    ],
    [
        'block 1: the switch of the card "A" makes no press',
        cards({ cards: [card({ label: 'A', mark: 'a', switch: switcher() })], title: 'Cards' }),
    ],
    [
        'block 1: a share has no label',
        shares({ rest: share({ amount: quantity({ unit: 'GB' }) }) }),
    ],
    [
        'block 1: an amount is in the unit "pints", which is none of [B cores count days GB h KB MB MB/s min ms percent s TB]',
        shares({ rest: share({ amount: pints, label: 'Free' }) }),
    ],
    [
        'block 1: an aside is a meter: it is a badge or text',
        words({
            aside: meter({ amount: quantity({ unit: 'count' }) }),
            text: 'It.',
            title: 'About',
        }),
    ],
    [
        'block 1: a row of a tree has no id, no label, or is deeper than a file',
        browser({
            none: 'None.',
            rows: [twig({ deep: 3, id: 'a', label: 'A' })],
            sought: sought({ label: 'Search' }),
        }),
    ],
    ['block 1: a paragraph has no title or no words', split({ side: [words()] })],
    [
        'block 1: a walk has no title, no step, or not exactly one current step',
        steps({ steps: [stage({ label: 'A', opens: 'guide/a' })], title: 'Setup' }),
    ],
    [
        'block 1: a step has no label or opens no page',
        steps({ steps: [stage({ current: true, label: 'A' })], title: 'Setup' }),
    ],
    [
        'block 1: a step was left in the tone "loud", which is none of [bad busy new ok plain warn]',
        steps({ steps: [off(current, { tone: 'loud' })], title: 'Setup' }),
    ],
    ['block 1: a form has no title', form()],
    [
        'block 1: the choice of "Say it" has fewer than two options, or not exactly one picked',
        crowded,
    ],
    [
        'block 1: the switch of "Loud" makes no press',
        form({ rows: [setting({ control: switcher(), label: 'Loud' })], title: 'Greeting' }),
    ],
    [
        'block 1: the setting "Loud" is changed with nothing',
        form({ rows: [setting({ label: 'Loud' })], title: 'Greeting' }),
    ],
    ['block 1: a list has no title', list({ items: [item({ label: 'A', tone: 'ok' })] })],
    [
        'block 1: an item of "Steps" has no label, or the tone "loud", which is none of [bad busy new ok plain warn]',
        list({ items: [off(item({ label: 'A', tone: 'ok' }), { tone: 'loud' })], title: 'Steps' }),
    ],
];
