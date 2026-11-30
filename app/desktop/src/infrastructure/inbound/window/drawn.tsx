import type { Aside, Card, Part, Preview, Tile, Twig } from '@spwn/extension';
import type { ReactElement, ReactNode } from 'react';

import { Badge, Chip, Well } from '../../../../../../ui/components/package/src/index.ts';
import type { Cards, Files, Tiles } from '../../../../../../ui/components/package/src/index.ts';
import { marked } from './cells.tsx';
import type { Hands } from './cells.tsx';
import { amounted, barred, coloured, figured, previewed, reading, united } from './formed.ts';
import { Icon } from './icons.tsx';

/** What a body is drawn with: the hands of its page, and the instant it was read at, which every age is counted from. */
export type Drawing = { readonly hands: Hands; readonly read: string | undefined };

// invariant: a tile is formed here from what it reads: a number becomes its figure and what is said beside it, or
// invariant: the number in one piece when a line is said under it; what the engine said in its own words is passed
// invariant: as it was said. Its series becomes bars in its measure's colour.
/** A tile, as its component takes it. */
export function tiled(tile: Tile): Parameters<typeof Tiles>[0]['tiles'][number] {
    const said =
        tile.reads.kind === 'amount'
            ? { figure: figured(tile.reads.amount), unit: united(tile.reads.amount) }
            : { figure: tile.reads.figure, unit: tile.reads.words };
    const whole =
        tile.reads.kind === 'amount' && tile.line !== ''
            ? { figure: amounted(tile.reads.amount), unit: '' }
            : said;
    return {
        ...whole,
        line: tile.line,
        series: tile.series === undefined ? undefined : barred(tile.series),
        title: tile.title,
        ...(tile.series === undefined ? {} : { colour: coloured(tile.series.measure) }),
    };
}

/** What is said at the end of a title, drawn. */
export function beside(aside: Aside | undefined): ReactNode {
    if (aside === undefined) {
        return undefined;
    }
    return aside.kind === 'badge' ? (
        <Badge text={aside.text} tone={aside.tone} />
    ) : (
        <span className="ui-dim">{aside.text}</span>
    );
}

function opening(page: string | undefined, hands: Hands): { readonly press?: () => void } {
    return page === undefined
        ? {}
        : {
              press: () => {
                  hands.act({ kind: 'open', label: '', page, weight: 'plain' });
              },
          };
}

function welled(preview: Preview, at: string | undefined): ReactElement {
    const says = previewed(preview, at);
    return preview.kind === 'series' ? (
        <Well
            colour={coloured(preview.series.measure)}
            points={barred(preview.series)}
            says={says}
            screen={false}
        />
    ) : (
        <Well says={says} screen={preview.kind === 'screen'} />
    );
}

// invariant: the window picks how many cards stand on a line from what they show: a card that says something at its
// invariant: end is one row, alone on its line; cards that show a preview or figures stand two by two; the rest,
// invariant: a name over one line, three by three.
export function across(cards: readonly Card[]): 1 | 2 | 3 {
    if (cards.some((card) => card.trailing !== undefined)) {
        return 1;
    }
    return cards.some((card) => card.preview !== undefined || card.figures !== undefined) ? 2 : 3;
}

/** A card, as its component takes it. */
export function carded(
    card: Card,
    { hands, read: at }: Drawing,
): Parameters<typeof Cards>[0]['cards'][number] {
    return {
        bare: card.nested,
        key: card.label,
        label: card.label,
        line: card.line,
        mark: card.nested ? marked(card) : <Icon name={card.mark} />,
        ...opening(card.opens, hands),
        ...(card.badge === undefined
            ? {}
            : { badge: <Badge text={card.badge.text} tone={card.badge.tone} /> }),
        ...(card.figures === undefined
            ? {}
            : {
                  figures: card.figures.map((figure) => ({
                      text: reading(figure.reads),
                      title: figure.title,
                  })),
              }),
        ...(card.preview === undefined ? {} : { preview: welled(card.preview, at) }),
        ...(card.trailing === undefined ? {} : { trailing: card.trailing }),
    };
}

/** One part of a line of what a thing holds, drawn. */
export function parted(part: Part, at: number, hands: Hands): ReactElement {
    return part.kind === 'word' ? (
        <span className="ui-dim" key={`${at}:${part.text}`}>
            {part.text}
        </span>
    ) : (
        <Chip
            key={`${at}:${part.label}`}
            label={part.label}
            quiet={part.quiet}
            {...opening(part.opens, hands)}
            {...(part.quiet ? {} : { mark: <Icon name={part.mark} /> })}
        />
    );
}

// invariant: a row of a tree of files is pressed for what it is: a folder folds or unfolds, which is asked of the
// invariant: page; a source or a file opens its own page.
/** A row of a tree of files, as its component takes it. */
export function twigged(twig: Twig, hands: Hands): Parameters<typeof Files>[0]['rows'][number] {
    const folder = twig.deep === 1;
    const names = [undefined, twig.unfolded === true ? 'down' : 'forward', undefined] as const;
    const name = twig.deep === 0 ? 'folder' : names[twig.deep];
    return {
        current: twig.current,
        deep: twig.deep,
        key: twig.id,
        label: twig.label,
        press: () => {
            if (folder) {
                hands.pick('unfolded', twig.unfolded === true ? '' : twig.id);
            } else if (twig.page !== undefined) {
                hands.act({ kind: 'open', label: '', page: twig.page, weight: 'plain' });
            }
        },
        ...(name === undefined ? {} : { mark: <Icon name={name} /> }),
        ...(twig.small === undefined ? {} : { small: twig.small }),
        ...(twig.note === undefined
            ? {}
            : { note: { text: amounted(twig.note.amount), urgent: twig.note.urgent } }),
    };
}
