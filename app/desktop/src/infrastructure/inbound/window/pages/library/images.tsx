import { Dot, Section } from '@spwn/components/graphite';
import { memo, useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { leftName } from '../../../../../application/fleet/erased.ts';
import type { Call, Image } from '../../../../../application/fleet/model.ts';
import { unreadAgain } from '../../../../../application/fleet/read.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import { alike } from '../../../../../application/fleet/same.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { lastReadAt, useNow } from '../../parts/aged.ts';
import { fresh } from '../../parts/fresh.ts';
import { Refusal } from '../../parts/refused.tsx';
import type { Refused } from '../../parts/refused.tsx';
import { useSteady } from '../../parts/steady.ts';
import { Head } from './head.tsx';
import { stateOf } from './state.ts';
import { Stated } from './stated.tsx';
import { meant, systemOf } from './systems.ts';
import { isSized, Sized, UsedBy } from './used.tsx';

// value: what a row acts through: the act it asks, the list read once more, and the page's own list asked again.
type Acting = {
    readonly act: (call: Call) => void;
    readonly follow: Follow<readonly Image[]>;
    readonly renew: () => void;
};

// value: a row also says on the page why its press asked nothing.
type Pressed = Acting & { readonly say: (refused?: Refused) => void };

type WayOut = { readonly call: Call; readonly verb: string; readonly words?: string };

// value: an act on the image of a row, which says when the engine cannot tell who made it.
const on = (name: string, image: Image): Call => ({
    inputs: { image: image.name },
    name,
    ...(image.unproved && { unproved: true }),
});

const CUT = 'It was cut short. Start over removes it and makes it again.';

// value: the two updates that end what was left.
const ENDS = {
    again: { verb: 'Start over…', words: CUT },
    finish: { verb: 'Finish…', words: 'The new copy is whole. Finish puts it in place.' },
} as const;

// invariant: what an interrupted build or update left has the button its own `way` names: the deletion of that name
// invariant: alone, or the update that finishes its whole copy, which is never deleted. A row with no way, or one on
// invariant: another name, has none: what is there is not Spwn's to delete.
export function wayOutOf(image: Image): undefined | WayOut {
    if (image.state === 'older') {
        return { call: on('images.update', image), verb: 'Update…' };
    }
    const { way } = image;
    if (way !== undefined && way.act !== 'delete' && way.image === meant(image.name)) {
        return { ...ENDS[way.act], call: { inputs: { image: way.image }, name: 'images.update' } };
    }
    return way?.act === 'delete' && way.image === image.name
        ? {
              call: on('images.delete', image),
              verb: 'Delete…',
              words: 'Check that nothing of yours is in it, then delete it. Your images and machines stay.',
          }
        : undefined;
}

// value: what is said under a row, if anything: that its maker is unknown, before any press; and the way out of what was
// value: left, in words with the button beside them, its command under details, or the engine's own sentence when no
// value: button of the window does it.
function Under({
    image: { repair, unproved },
    words,
}: {
    readonly image: Image;
    readonly words: string | undefined;
}): null | ReactElement {
    const said = [
        ...(unproved ? ['Spwn cannot be sure it made this one.'] : []),
        ...(repair === undefined ? [] : [words ?? repair.replaceAll('`', '')]),
    ];
    const command = words === undefined ? undefined : repair?.split('`')[1];
    return said.length === 0 ? null : (
        <tr>
            <td className="t3 way" colSpan={6}>
                <div className="note">
                    {said.join(' ')}
                    {command === undefined ? null : (
                        <details>
                            <summary>Details</summary>
                            <span className="mono">{command}</span>
                        </details>
                    )}
                </div>
            </td>
        </tr>
    );
}

const UNREAD = unreadAgain('images', 'was deleted');

// value: why the press asked nothing: the row is gone, or is not what it was; and what is left to do.
const becameOf = ({ name }: Image, now: Image | undefined): Refused =>
    now === undefined
        ? {
              again: undefined,
              idle: true,
              said: `${leftName(name)} is already gone. Nothing was deleted, and nothing is left to do.`,
          }
        : {
              again: undefined,
              said: `${leftName(name)} changed since it was listed. Nothing was deleted. Its row now shows what it is.`,
          };

// invariant: a row that offers a deletion is read again at the press, for a copy can be whole since: the question opens
// invariant: only on the row as it was drawn. The page draws the list just read, and one that could not be read as old.
function useDeletion(
    { act, follow, renew, say }: Pressed,
    image: Image,
): readonly [checking: boolean, press: (call: Call) => void] {
    const [checking, check] = useState(false);
    const stop = useRef<() => void>(undefined);
    useEffect(
        () => () => {
            stop.current?.();
        },
        [],
    );
    return [
        checking,
        (call) => {
            stop.current?.();
            check(true);
            say();
            stop.current = fresh(follow, (read) => {
                check(false);
                const now =
                    read.kind === 'read'
                        ? read.value.find((one) => one.name === image.name)
                        : undefined;
                if (JSON.stringify(now) === JSON.stringify(image)) {
                    act(call);
                    return;
                }
                say(read.kind === 'read' ? becameOf(image, now) : { again: renew, said: UNREAD });
            });
        },
    ];
}

function ImageOf({
    acting,
    image,
    sized,
    system,
}: {
    readonly acting: Pressed;
    readonly image: Image;
    readonly sized: boolean;
    readonly system: ReturnType<typeof systemOf>;
}): ReactElement {
    const [checking, press] = useDeletion(acting, image);
    const [tone, word] = stateOf(image);
    const way = wayOutOf(image);
    return (
        <>
            <tr>
                {image.state === 'interrupted' && image.name !== leftName(image.name) ? (
                    <td className="way name">{leftName(image.name)}</td>
                ) : (
                    <td className="mono name">{image.name}</td>
                )}
                <td data-none={system.said === '' || undefined}>
                    {system.known ? system.said : <span className="t3">{system.said}</span>}
                </td>
                <td>
                    <span className="st">
                        <Dot tone={tone} />
                        {word}
                    </span>
                </td>
                <UsedBy image={image} />
                {sized ? <Sized image={image} /> : null}
                <td className="n1 act">
                    {way === undefined ? null : (
                        <button
                            aria-busy={checking}
                            className="btn sm"
                            disabled={checking}
                            onClick={() => {
                                (way.call.name === 'images.delete' ? press : acting.act)(way.call);
                            }}
                            type="button"
                        >
                            {way.verb}
                        </button>
                    )}
                </td>
            </tr>
            <Under image={image} words={way?.words} />
        </>
    );
}

// invariant: an image is drawn again only when what it says changed, whatever became of the others.
const ImageRow = memo(ImageOf, alike);

function Listed({
    acting,
    dated,
    images,
    kept,
}: {
    readonly acting: Pressed;
    readonly dated: string | undefined;
    readonly images: readonly Image[];
    readonly kept: boolean;
}): ReactElement {
    return (
        <Section
            action={dated === undefined ? undefined : <span className="mono t3">{dated}</span>}
            title="System images"
        >
            {images.length === 0 ? (
                <div className="empty">No system image is here yet.</div>
            ) : (
                <div className={kept ? 'tscroll noted kept' : 'tscroll noted'}>
                    <table className="tbl imgs">
                        <thead>
                            <tr>
                                <th>Image</th>
                                <th>System</th>
                                <th>State</th>
                                <th>Used by</th>
                                {isSized(images) ? <th>Size</th> : null}
                                <th className="n1" />
                            </tr>
                        </thead>
                        <tbody>
                            {images.map((image) => (
                                <ImageRow
                                    acting={acting}
                                    image={image}
                                    key={image.name}
                                    sized={isSized(images)}
                                    system={systemOf(image, images)}
                                />
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Section>
    );
}

export function Images({
    act,
    images,
    now,
    open,
    ...reads
}: Acting & {
    readonly images: Read<readonly Image[]>;
    readonly now: number;
    readonly open: (route: Route) => void;
}): ReactElement {
    const live = useNow();
    const [told, say] = useState<Refused>();
    const renew = useSteady(() => {
        say(undefined);
        reads.renew();
    });
    const asks = useSteady((call: Call) => {
        say(undefined);
        act(call);
    });
    const acting: Pressed = { act: asks, follow: reads.follow, renew, say };
    return (
        <>
            <Head open={open} tab="images" />
            <Refusal refused={told} />
            {images.kind === 'read' ? (
                <Listed
                    acting={acting}
                    dated={lastReadAt(images, live)}
                    images={images.value}
                    kept={images.kept}
                />
            ) : (
                <Stated label="Reading the System images" now={now} read={images}>
                    {() => null}
                </Stated>
            )}
        </>
    );
}
