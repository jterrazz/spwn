import type {
    Guest,
    Preview,
    Progress,
    Ran,
    SignIn,
} from '../../../../application/fleet/gateway.ts';
import { serviceOf } from '../../../../application/fleet/service.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// invariant: only exact, versioned user installs map to a named tool. A sentence alone, a
// invariant: dependency, an admin action, a script or a second use of a name needs review.
function installation(step: unknown) {
    if (
        !isObject(step) ||
        step.key !== 'plugins' ||
        step.root !== undefined ||
        step.removes !== undefined ||
        Object.keys(step).length !== 3
    ) {
        return;
    }
    return commandOf(textOf(step, 'does') ?? '', step.run);
}

function commandOf(sentence: string, run: unknown) {
    const match =
        /^install (?<pkg>[a-z0-9][a-z0-9._-]*) \((?<version>[0-9][a-zA-Z0-9.+_-]*)\) with (?<via>uv|bun) for @spwn\/(?:\k<pkg>)$/u.exec(
            sentence,
        );
    const { pkg, version, via } = match?.groups ?? {};
    if (pkg === undefined || version === undefined || via === undefined) {
        return;
    }
    const command =
        via === 'uv' ? `uv tool install ${pkg}==${version}` : `bun add -g ${pkg}@${version}`;
    return run === command ? { name: `@spwn/${pkg}`, version, via } : undefined;
}

export function installsOf(answer: unknown): Preview['installation'] {
    const file = textOf(answer, 'file');
    const machine = textOf(answer, 'machine');
    if (
        file === undefined ||
        machine === undefined ||
        !isObject(answer) ||
        answer.phase !== undefined ||
        answer.notices !== undefined ||
        !/^[a-f0-9]{16}$/u.test(textOf(answer, 'digest') ?? '')
    ) {
        return;
    }
    const tools = everyOf(answer.steps, installation);
    if (!tools || new Set(tools.map((one) => one.name)).size !== tools.length) {
        return;
    }
    return { file, machine, tools };
}

function guestOf(answer: unknown): Guest | undefined {
    const id = textOf(answer, 'id');
    const name = textOf(answer, 'name');
    const state = textOf(answer, 'state');
    return isObject(answer) &&
        answer.kind === undefined &&
        answer.ephemeral !== true &&
        id !== undefined &&
        name !== undefined &&
        state !== undefined
        ? { id, name, state }
        : undefined;
}

type Evidence = Pick<Extract<Ran, { kind: 'done' }>, 'applied' | 'checks' | 'guests'>;

function receipt(answer: unknown, machine: string): Evidence {
    const file = textOf(answer, 'file');
    const digest = textOf(answer, 'digest');
    const steps = everyOf(isObject(answer) ? answer.steps : undefined, (one) =>
        textOf(one, 'does'),
    );
    return file !== undefined && digest !== undefined && steps
        ? { applied: { file, digest, machine, steps } }
        : {};
}

export function evidence(
    call: string,
    answer: unknown,
    guests: Guest[],
    progress: Progress | undefined,
): Evidence {
    if (!progress) {
        return {};
    }
    if (call === 'machines.create' || call === 'machines.start') {
        const guest = guestOf(answer);
        if (guest) {
            guests.push(guest);
        }
        return guests.length > 0 ? { guests } : {};
    }
    const machine = textOf(answer, 'machine');
    if (!isObject(answer) || machine === undefined) {
        return {};
    }
    if (call === 'machinefile.apply') {
        return receipt(answer, machine);
    }
    return call === 'checks.run' ? checked(answer, machine) : {};
}

type Row = {
    readonly item: string;
    readonly state: string;
    readonly kind: string;
    readonly have: string | undefined;
    readonly want: string | undefined;
    readonly fix: string;
    readonly signin: string | undefined;
};

function rowOf(row: unknown): Row | undefined {
    const item = textOf(row, 'item');
    const state = textOf(row, 'state');
    const kind = textOf(row, 'kind');
    if (item === undefined || state === undefined || kind === undefined) {
        return;
    }
    const [have, want] = [textOf(row, 'have'), textOf(row, 'want')];
    return {
        item,
        state,
        kind,
        have,
        want,
        fix: textOf(row, 'fix') ?? '',
        signin: textOf(row, 'signin'),
    };
}

const inPlace = ({ kind, state }: Row): boolean =>
    kind === 'item' ? state === 'present' : kind === 'check' && state === 'as expected';

const COMMAND = /`(?<command>[a-z][a-z0-9-]*(?: [a-z][a-z0-9-]*)+)`/u;

const accountOf = (item: string): string => serviceOf(item.replace(/-auth$/u, ''));

// invariant: only a check that reads signed-out where the file wants signed-in waits for the owner. Any other
// invariant: difference, a broken sign-in included, is a fault.
function signInOf({ kind, item, have, want, fix, signin }: Row): SignIn | undefined {
    if (kind !== 'check' || have !== 'signed-out' || want !== 'signed-in') {
        return;
    }
    const command = COMMAND.exec(fix)?.groups?.command;
    return {
        name: accountOf(item),
        ...(command === undefined ? {} : { command }),
        ...(signin === undefined ? {} : { service: signin }),
    };
}

const unreadable = ({ kind, have, want }: Row): boolean =>
    kind === 'check' && have === undefined && want === 'signed-in';

const wrong = (one: Row): boolean =>
    !inPlace(one) && !unreadable(one) && signInOf(one) === undefined;

// invariant: an account nobody could read is not signed out. It is told apart only when nothing else is wrong.
function unreadOf(rows: readonly Row[], differ: unknown, unread: unknown): readonly string[] {
    const lost = rows.filter(unreadable);
    const rest = rows.filter((one) => !lost.includes(one) && !inPlace(one));
    return unread === lost.length &&
        differ === rest.length &&
        rest.every((one) => signInOf(one) !== undefined)
        ? lost.map(({ item }) => accountOf(item))
        : [];
}

function checked(answer: Readonly<Record<string, unknown>>, machine: string): Evidence {
    if (!isObject(answer.verdict)) {
        return {};
    }
    const rows = everyOf(answer.rows, rowOf);
    if (!rows) {
        return {};
    }
    const { differ, unread, says } = answer.verdict;
    const waits = rows.flatMap((one) => signInOf(one) ?? []);
    const ready =
        rows.length > 0 &&
        differ === waits.length &&
        unread === 0 &&
        (waits.length > 0 || says === 'In order') &&
        rows.every((one) => inPlace(one) || signInOf(one) !== undefined);
    const installed = rows
        .filter((one) => one.kind === 'item' && one.state === 'present')
        .map((one) => one.item);
    const lost = unreadOf(rows, differ, unread);
    const signed = rows.filter((one) => inPlace(one) && one.have === 'signed-in');
    return {
        checks: {
            machine,
            ready,
            installed,
            wrong: rows.filter(wrong).map(({ item }) => item),
            ...(waits.length > 0 ? { waits } : {}),
            ...(signed.length > 0 ? { signed: signed.map(({ item }) => accountOf(item)) } : {}),
            ...(lost.length > 0 ? { unread: lost } : {}),
        },
    };
}
