import type { Action, NavigationEntry, PageDocument } from '@spwn/core/extension/display';
import type { ReactElement } from 'react';

import {
    Blank,
    Button,
    Loading,
    Notice,
} from '../../../../../../ui/components/package/src/index.ts';
import { UNMARKED } from '../../../application/gateway/engine.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import type { Shown } from '../../../application/page/state.ts';
import { Blocks } from './body.tsx';
import { Pressed } from './cells.tsx';
import type { Hands } from './cells.tsx';
import { Icon } from './icons.tsx';

// value: the language every sentence of the window is written in, so a date inside one is written in it too,
// value: whatever the language of the Mac: day, month, year, and a clock of 24 hours.
const LANGUAGE = 'en-GB';

// invariant: an instant is formed here, by the window, for who reads it: the day and the minute in the zone of this
// invariant: Mac, the zone named beside them, in the one language of the window. `zone` is this Mac's own when not
// invariant: given. An instant the engine wrote in no form a clock reads is said as it was written, and one it did
// invariant: not give is said not given.
export function dated(at: string | undefined, zone?: string): string {
    if (at === undefined) {
        return 'at a time the engine did not give';
    }
    const instant = new Date(at);
    if (Number.isNaN(instant.getTime())) {
        return `at ${at}`;
    }
    const clock = new Intl.DateTimeFormat(LANGUAGE, {
        day: 'numeric',
        hour: '2-digit',
        hourCycle: 'h23',
        minute: '2-digit',
        month: 'short',
        timeZone: zone,
        timeZoneName: 'short',
        year: 'numeric',
    });
    return `on ${clock.format(instant)}`;
}

// invariant: a refusal is said for what it is: "The engine said" only before the words of a refusal the engine sent,
// invariant: which carries its mark; a reason with no mark, the desktop's own when the engine was lost or answered
// invariant: what it cannot read, is said as a reason and given to nobody; the mark alone when that is all it sent;
// invariant: and never a cause the engine did not say.
function refused(why: string | undefined, marked: string | undefined): string {
    if (why !== undefined) {
        return marked === undefined ? `Not read: ${why}` : `The engine said: ${why}`;
    }
    return marked === undefined
        ? 'The engine refused it, and said no more.'
        : `The engine marked it ${marked}, and sent no cause.`;
}

function sentence(document: PageDocument | undefined, otherwise: string): string {
    return document === undefined || document.says === '' ? otherwise : document.says;
}

/**
 * What the head of a page says under its name: the document's own sentence once read, its state until then. A
 * document kept says first when it was read and that it was not read since, so its sentence is read as of then. A
 * page that holds nothing, and one the engine did not answer, keep the sentence of the document they have.
 */
export function saying(root: string, shown: Shown): string {
    switch (shown.state) {
        case 'drawn': {
            return sentence(shown.document, root);
        }
        case 'empty': {
            return sentence(shown.document, `${root} · nothing yet`);
        }
        case 'kept': {
            const then = `Read ${dated(shown.at)}, and not since`;
            return shown.document.says === '' ? `${then}.` : `${then}: ${shown.document.says}`;
        }
        case 'loading': {
            return `${root} · reading`;
        }
        case 'lost':
        case 'unread': {
            return `${root} · not read`;
        }
        case 'unanswered': {
            return sentence(shown.document, `${root} · not read`);
        }
        case 'unbuilt': {
            return `${root} · not built yet`;
        }
    }
}

/** What a page the tree does not list says: not read while no engine answers (N7), or that it went away. */
export function unlisted(shown: Shown): readonly [title: string, detail: string] {
    return shown.state === 'lost'
        ? ['No engine to read it', "This page is read once Spwn Next's engine answers."]
        : ['Nothing opens this page any more', 'What it showed is not listed by the engine now.'];
}

// value: the setup step of a page the engine refused for want of the marker of the account whose engine runs machines
// value: of its own: the Guide's step that makes it by the engine's own setup call (plan amendment 156, R7). It opens a
// value: page, and calls nothing.
const SETTING_UP: Action = {
    kind: 'open',
    label: 'Set up this Mac',
    page: `${AROUND.guide}/machines`,
    weight: 'primary',
};
const SETUP = 'Spwn sets this account up for its own machines in one step of its Guide.';

// value: the one button the window offers of its own: the way to what explains an empty page. It opens a page, and
// value: calls nothing.
const EXPLAINED: Action = {
    kind: 'open',
    label: 'Read how it fills',
    page: AROUND.guide,
    weight: 'plain',
};

// invariant: a page the engine did not answer says so above, with the way to read it again, then that there is
// invariant: nothing to show and what would change that: the remedy the answer names, when it names one, and never
// invariant: a call the window would invent. What was seen last is said kept only when something was.
function Unanswered({
    hands,
    shown,
}: {
    readonly hands: Hands;
    readonly shown: Extract<Shown, { readonly state: 'unanswered' }>;
}): ReactElement {
    const kept = shown.document === undefined ? '' : ' What you saw last is kept.';
    return (
        <>
            <Notice
                action={<Button label="Try again" press={hands.again} small weight="plain" />}
                detail={`This page could not be read: no answer in ${String(shown.after)} s.${kept}`}
                title="The engine did not answer"
                tone="bad"
            />
            <Blank
                action={
                    shown.remedy === undefined ? undefined : (
                        <Pressed action={shown.remedy} hands={hands} small={false} />
                    )
                }
                detail={
                    shown.remedy === undefined
                        ? 'It is drawn as soon as the engine answers.'
                        : 'The engine runs on this Mac. Start it, then try again.'
                }
                mark={<Icon name="bad" />}
                title="Nothing to show"
            />
        </>
    );
}

// invariant: a page the engine refused says why in its words; a refusal whose code is the marker's, never its words,
// invariant: offers the setup step that makes it, the page read again by itself once it is made (R7).
function Unread({
    hands,
    label,
    mark,
    shown,
}: {
    readonly hands: Hands;
    readonly label: string;
    readonly mark: ReactElement;
    readonly shown: Extract<Shown, { readonly state: 'unread' }>;
}): ReactElement {
    const said = refused(shown.why, shown.marked);
    const step = shown.marked === UNMARKED;
    return (
        <Blank
            action={step ? <Pressed action={SETTING_UP} hands={hands} small={false} /> : undefined}
            detail={step ? `${said} ${SETUP}` : said}
            mark={mark}
            title={`${label} could not be read`}
        />
    );
}

/**
 * The body of a page the engine gives a document for, in the state it is shown in: its blocks, or one true sentence
 * in their place when the engine refused it, when it holds nothing, when the engine did not answer and when no
 * engine answers; and, while it is read, the shapes of the whole page, its head with them.
 */
export function Read({
    entry,
    hands,
    shown,
}: {
    readonly entry: NavigationEntry;
    readonly hands: Hands;
    readonly shown: Exclude<Shown, { readonly state: 'unbuilt' }>;
}): ReactElement {
    const mark = <Icon name={entry.mark} />;
    switch (shown.state) {
        case 'drawn':
        case 'kept': {
            return <Blocks blocks={shown.document.blocks} drawing={{ hands, read: shown.at }} />;
        }
        case 'empty': {
            return (
                <Blank
                    action={<Pressed action={EXPLAINED} hands={hands} small={false} />}
                    detail={
                        shown.document.none ??
                        (shown.kept
                            ? 'Nothing was listed when the engine last read it.'
                            : 'The engine read it, and lists nothing.')
                    }
                    mark={mark}
                    title={`Nothing in ${entry.label} yet`}
                />
            );
        }
        case 'loading': {
            return <Loading label={`Reading ${entry.label}`} />;
        }
        case 'lost': {
            return (
                <Blank
                    detail={`${entry.label} is read from the engine. It is drawn as soon as the engine can be read.`}
                    mark={mark}
                    title="Nothing to show"
                />
            );
        }
        case 'unanswered': {
            return <Unanswered hands={hands} shown={shown} />;
        }
        case 'unread': {
            return <Unread hands={hands} label={entry.label} mark={mark} shown={shown} />;
        }
    }
}
