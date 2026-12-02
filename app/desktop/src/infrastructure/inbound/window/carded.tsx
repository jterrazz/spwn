import type { Card, Preview } from '@spwn/core/extension/display';
import type { ReactElement } from 'react';

import {
    Badge,
    Glyphs,
    Sketch,
    Swatches,
    Well,
} from '../../../../../../ui/components/package/src/index.ts';
import type { Cards } from '../../../../../../ui/components/package/src/index.ts';
import { marked } from './cells.tsx';
import { opening, switched } from './drawn.tsx';
import type { Drawing } from './drawn.tsx';
import { barred, coloured, previewed, reading } from './formed.ts';
import type { Welled } from './formed.ts';
import { Icon } from './icons.tsx';

function welled(preview: Welled, at: string | undefined): ReactElement {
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

function sampled(preview: Exclude<Preview, Welled>): ReactElement {
    switch (preview.kind) {
        case 'colours': {
            return <Swatches colours={preview.colours} />;
        }
        case 'marks': {
            return (
                <Glyphs
                    marks={preview.marks.map((mark, at) => ({
                        key: `${at}:${mark}`,
                        mark: <Icon name={mark} />,
                    }))}
                />
            );
        }
        case 'sketch': {
            return <Sketch />;
        }
    }
}

// invariant: a card shows its thing in a well, or a glimpse of the page it opens over what is said of that page; a
// invariant: card that shows a glimpse and opens a page says the way it leads at the end of its head.
function shown(
    card: Card,
    at: string | undefined,
): Pick<Parameters<typeof Cards>[0]['cards'][number], 'preview' | 'way'> {
    const { preview } = card;
    if (preview === undefined) {
        return {};
    }
    if (preview.kind === 'rest' || preview.kind === 'screen' || preview.kind === 'series') {
        return { preview: welled(preview, at) };
    }
    return {
        preview: (
            <>
                {sampled(preview)}
                <span className="ui-quiet">{preview.says}</span>
            </>
        ),
        ...(card.opens === undefined ? {} : { way: <Icon name="forward" /> }),
    };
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
        ...shown(card, at),
        ...(card.switch === undefined
            ? {}
            : {
                  toggle: {
                      on: card.switch.on,
                      switch: switched(card.label, card.switch, hands),
                  },
              }),
        ...(card.trailing === undefined ? {} : { trailing: card.trailing }),
    };
}

function wide(card: Card): boolean {
    const welling = card.preview?.kind === 'rest' || card.preview?.kind === 'screen';
    return card.figures !== undefined || welling || card.preview?.kind === 'series';
}

// invariant: the window picks how many cards stand on a line from what they show: a card that says something at its
// invariant: end is one row, alone on its line; cards that show their thing in a well or figures stand two by two;
// invariant: the rest, a name over one line or a glimpse of the page it opens, three by three.
/** How many of these cards stand on a line. */
export function across(cards: readonly Card[]): 1 | 2 | 3 {
    if (cards.some((card) => card.trailing !== undefined)) {
        return 1;
    }
    return cards.some((card) => wide(card)) ? 2 : 3;
}
