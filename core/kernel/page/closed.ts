import type { Closed } from '../schema/closed.ts';
import { variantsOf, wordsOf } from '../schema/schema.ts';
import { split } from './block.ts';
import { briefs, notice, table, tiles } from './blocks.ts';
import { ask, open } from './button.ts';
import { cards, glyphs, rest, screen, sketch, swatches, trend } from './cards.ts';
import { amount, badge, duration, instant, meter, named, pressed, spark, text } from './cells.ts';
import { facts, list, share, shares } from './facts.ts';
import { chip, code, whatHolds, word, words } from './files.ts';
import { choice, form, switcher } from './form.ts';
import { icons } from './icon.ts';
import { patterns } from './pattern.ts';
import { quantity } from './quantity.ts';
import { absent, answered, done, loading, refusal, refused, unanswered } from './read.ts';
import { measured, said } from './tile.ts';
import { browser } from './tree.ts';
import { steps } from './walk.ts';
import { tones, units } from './words.ts';

const counted = quantity({ unit: 'count' });

// invariant: every closed list a page puts on the wire is declared here, whole: the words of each named text and the
// variants of each union, so that a word or a variant added moves the mark of every channel that carries a page.
export const closed: readonly Closed[] = [
    wordsOf('Tone', ...tones),
    wordsOf('Unit', ...units),
    wordsOf('Icon', ...icons),
    wordsOf('Pattern', ...patterns),
    variantsOf(
        'Block',
        'kind',
        notice({ tone: 'plain' }),
        tiles(),
        briefs(),
        table(),
        cards(),
        code(),
        whatHolds(),
        words(),
        browser(),
        facts(),
        split(),
        steps(),
        form(),
        shares({ rest: share({ amount: counted }) }),
        list(),
    ),
    variantsOf('Preview', 'kind', rest(), screen(), trend(), swatches(), glyphs(), sketch()),
    variantsOf('Control', 'kind', choice(), switcher()),
    variantsOf('Part', 'kind', chip(), word()),
    variantsOf('Button', 'kind', ask(), open()),
    variantsOf(
        'Cell',
        'kind',
        pressed(),
        amount({ amount: counted }),
        meter({ amount: counted }),
        spark({ amount: counted }),
        instant(),
        badge({ tone: 'plain' }),
        duration(),
        named(),
        text(),
    ),
    variantsOf('Reading', 'kind', measured({ amount: counted }), said()),
    variantsOf('Read', 'state', unanswered(), answered(), refusal(), absent(), loading()),
    variantsOf('Outcome', 'state', done(), refused()),
];
