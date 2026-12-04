import type { Extension } from '../../extension/extension.ts';
import type { Page } from '../../extension/page.ts';
import type { Missed } from '../../extension/scoped.ts';
import { marshal, quote } from '../../kernel/call/json.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { held } from '../../kernel/failure/failure.ts';
import { document as drawn, fits, sound } from '../../kernel/page/document.ts';
import type { Document } from '../../kernel/page/document.ts';
import { calls } from './calls.ts';
import type { Open } from './calls.ts';
import { noMachine, unreachable } from './modes.ts';

// value: the input of a call a page passes on when the face picked it and the call declares it: the span its document
// offers.
const spanInput = 'span';

function wordsOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: one page of an extension, and how the core opens the machine its call is asked of.
type Read = { readonly e: Extension; readonly open: Open; readonly shown: Page };

async function answered(
    context: Context,
    { e, open, shown }: Read,
    machine: string,
    span: string,
): Promise<string> {
    const handler = calls(e, open, undefined).find((one) => one.meta().name === shown.answers);
    if (handler === undefined) {
        throw new Error(
            `the page ${shown.id} is answered by ${shown.answers}, which no call of ${e.name} is`,
        );
    }
    const spanned = span !== '' && handler.meta().inputs.some((one) => one.name === spanInput);
    const answer = await handler.invoke(
        context,
        marshal(spanned ? { machine, [spanInput]: span } : { machine }),
    );
    return marshal(answer);
}

// value: the name of every call a button of a document makes, read from the document as a face is sent it: a button
// is the one value of a document that names a call.
function asked(tree: unknown): readonly string[] {
    if (Array.isArray(tree)) {
        return tree.flatMap((one: unknown) => asked(one));
    }
    if (typeof tree !== 'object' || tree === null) {
        return [];
    }
    const values = Object.values(tree);
    const named: unknown = 'call' in tree ? tree.call : undefined;
    return [
        ...(typeof named === 'string' ? [named] : []),
        ...values.flatMap((one: unknown) => asked(one)),
    ];
}

// invariant: a document reaches a face only if every call its buttons make is one of the acts its page declares; a
// page that declares none, a list of a space among them, offers no button that makes a call.
export function offers(id: string, acts: readonly string[], document: Document): Error | undefined {
    const tree: unknown = JSON.parse(marshal(document));
    const act = asked(tree).find((one) => !acts.includes(one));
    return act === undefined
        ? undefined
        : new Error(
              `the page ${id} offers the call ${quote(act)}, which is none of the acts it declares`,
          );
}

// value: every place a document opens: the page an entry, a chip, a card or a step opens, and every text a value of
// it names as its `page`, a button's and a row of a tree's alike.
function places(tree: unknown): readonly string[] {
    if (Array.isArray(tree)) {
        return tree.flatMap((one: unknown) => places(one));
    }
    if (typeof tree !== 'object' || tree === null) {
        return [];
    }
    const opens: unknown = 'opens' in tree ? tree.opens : undefined;
    const page: unknown = 'page' in tree ? tree.page : undefined;
    return [
        ...[opens, page].filter((one) => typeof one === 'string'),
        ...Object.values(tree).flatMap((one: unknown) => places(one)),
    ];
}

const first = /^[a-z][a-z0-9-]*$/u;

// value: a name of a place below the first, any text a machine or a page may be named by, spaces included, but for a
// separator (`/`, `\`), a colon a scheme would end in, an escape (`%`), a query (`?`), a fragment (`#`), and a
// character that cannot be seen; `.` and `..` are refused apart, by `placed`.
const below = /^[^/\\:%?#\p{Cc}\p{Cf}]+$/u;

// value: whether a text is a place of the tree: its first name a word of the tree, each name after it a name of a
// place; never a route, a path of a computer or an address of another scheme.
function placed(place: string): boolean {
    const [head = '', ...rest] = place.split('/');
    return first.test(head) && rest.every((one) => below.test(one) && one !== '.' && one !== '..');
}

// invariant: a document reaches a face only if every page it opens is a place of the tree, so a text a part read from
// a machine never becomes a script, a file, or a path of this Mac a face would open.
function opensPlaces(id: string, document: Document): Error | undefined {
    const tree: unknown = JSON.parse(marshal(document));
    const stray = places(tree).find((one) => !placed(one));
    return stray === undefined
        ? undefined
        : new Error(`the page ${id} opens ${quote(stray)}, which is no place of the tree`);
}

function presented(
    shown: Page,
    presenter: (answer: string) => Document,
    written: string,
): Document {
    let document: Document;
    try {
        document = presenter(written);
    } catch (error) {
        throw new Error(`the presenter of the page ${shown.id}: ${wordsOf(error)}`, {
            cause: error,
        });
    }
    const wrong = sound(document) || fits(document, shown.pattern);
    if (wrong !== '') {
        throw new Error(`the page ${shown.id}: ${wrong}`);
    }
    const refusal = offers(shown.id, shown.acts ?? [], document) ?? opensPlaces(shown.id, document);
    if (refusal !== undefined) {
        throw refusal;
    }
    return document;
}

// value: what reads a page of blocks for a machine, under the span picked; none for a page whose body is code, which
// has no document.
// invariant: a page is read as any caller reads its part: the call the page names is asked through the handle of the
// part, its answer is written as the wire writes it, and the presenter is handed those bytes and nothing else. A
// document that is not sound, or that the pattern of the page does not hold, is refused here and reaches no face.
export function reads(
    e: Extension,
    shown: Page,
    open: Open,
): ((context: Context, machine: string, span: string) => Promise<Document>) | undefined {
    const { blocks } = shown;
    if (blocks === undefined) {
        return undefined;
    }
    return async (context, machine, span) => {
        let written: string;
        try {
            written = await answered(context, { e, open, shown }, machine, span);
        } catch (error) {
            const rest = restOf({ e, open, shown }, error, machine);
            if (rest === undefined) {
                throw error;
            }
            return rest;
        }
        return presented(shown, blocks, written);
    };
}

function capital(words: string): string {
    return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

// value: the codes of the refusals the call of a page declares among its own errors, the core's of every call on a
// machine left out.
function declaredBy({ e, open, shown }: Read): readonly string[] {
    const core = new Set<string>([noMachine.code, unreachable.code]);
    const handler = calls(e, open, undefined).find((one) => one.meta().name === shown.answers);
    return (handler?.meta().errors ?? [])
        .map((mode) => mode.code)
        .filter((code) => !core.has(code));
}

// invariant: a refusal the page names as a state of the machine, and that its call declares among its errors, is read
// as the page empty, its head the page's title and the machine, its words for none the sentence and the repair of the
// refusal that came, never the page's own; any other refusal stays one, a core one the page names included.
function restOf(read: Read, error: unknown, machine: string): Document | undefined {
    const refused = held(error);
    if (refused === undefined) {
        return undefined;
    }
    const { code, repair, when } = refused.mode;
    const named = read.shown.emptyWhen?.some((one) => one.code === code) ?? false;
    if (!named || !declaredBy(read).includes(code)) {
        return undefined;
    }
    return drawn({
        none: `${capital(when)}. To change it: ${repair}.`,
        says: `${read.shown.title} of ${machine}`,
    });
}

// value: one row of a scope as Go writes its `Row`: the machine, then what it answered or why it answered nothing.
async function row(context: Context, read: Read, machine: string, span: string): Promise<string> {
    let said: string;
    try {
        said = `"answer":${await answered(context, read, machine, span)}`;
    } catch (error) {
        const refused = held(error);
        const missed: Missed =
            refused === undefined
                ? { why: wordsOf(error) }
                : { code: refused.mode.code, why: refused.mode.when };
        said = `"missed":${marshal(missed)}`;
    }
    return `{"target":${quote(machine)},${said}}`;
}

// value: what reads a page over every machine of a scope, under the span picked; none for a page read one machine at a
// time.
// invariant: the read written for one machine is asked of each machine of the scope at once, and a read never waits on
// another: each answer is a row, in the order the machines are given, and a machine whose part refused, or that could
// not be reached, is a row that says why. Only a presenter or a document that fails fails the page.
export function every(
    e: Extension,
    shown: Page,
    open: Open,
):
    | ((
          context: Context,
          machines: readonly string[],
          scope: string,
          span: string,
      ) => Promise<Document>)
    | undefined {
    const { blocks, every: presenter } = shown;
    if (presenter === undefined || blocks === undefined) {
        return undefined;
    }
    return async (context, machines, scope, span) => {
        const rows = await Promise.all(
            machines.map(async (machine) => await row(context, { e, open, shown }, machine, span)),
        );
        return presented(
            shown,
            presenter,
            `{"scope":${quote(scope)},"span":${quote(span)},"rows":[${rows.join(',')}]}`,
        );
    };
}
