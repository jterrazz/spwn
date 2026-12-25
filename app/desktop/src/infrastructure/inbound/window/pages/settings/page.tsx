import { Button, Dot, PageHead, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';
import { useId } from 'react';

import type { Hypervisor, Permission } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { engineName } from '../../../../../application/fleet/rules.ts';
import { stampOf } from '../../../../../application/fleet/said.ts';
import { named } from '../../../../../application/gateway/shell.ts';
import { Cut } from '../../parts/dated.tsx';
import { GENERAL, NOTICES, useSwitches } from '../../parts/switches.ts';
import type { Row, Switched, Switches } from '../../parts/switches.ts';
import { usePage, useRead } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { ReadNote } from '../journal/note.tsx';
import { FOUND, LABELS, LOCAL_NETWORK, PRESSES, useNetwork } from './network.ts';
import type { Asking } from './network.ts';
import { useNoSensor } from './sensor.ts';
import { TRUSTS } from './trusts.ts';
import type { Seen } from './trusts.ts';

import sheet from './settings.css?inline';

// value: a permission's state as the page says it: granted is Allowed, denied is Denied, and what is not asked or not
// value: needed says Not asked; any other word is capitalised and left off.
function seenOf(permission: Permission): Seen {
    switch (permission.state) {
        case 'granted': {
            return { tone: 'ok', word: 'Allowed' };
        }
        case 'denied': {
            return { tone: 'bad', word: 'Denied' };
        }
        case 'not-asked':
        case 'not-needed': {
            return { tone: 'off', word: 'Not asked' };
        }
        default: {
            const word = permission.state.replaceAll('-', ' ');
            return { tone: 'off', word: `${word.charAt(0).toUpperCase()}${word.slice(1)}` };
        }
    }
}

// value: Touch ID on a Mac macOS says has no sensor connected: nothing to ask, said as such rather than as missing.
const TOUCH_ID = 'Touch ID';
const NO_SENSOR: Seen = {
    does: 'No Touch ID sensor is connected to this Mac, so there is nothing to allow.',
    tone: 'off',
    word: 'No sensor',
};

// value: the trust of a hypervisor the engine could not read, or said in a word the page does not know.
const UNREAD: Seen = { tone: 'off', word: 'Not read' };

function Switch({
    detail,
    flip,
    id: which,
    on,
    title,
    unread,
}: {
    readonly detail?: string | undefined;
    readonly flip: () => void;
    readonly id: Switched;
    readonly on: boolean;
    readonly title: string;
    readonly unread: string | undefined;
}): ReactElement {
    const id = useId();
    const why = useId();
    const under = unread ?? detail;
    return (
        <div className="setrow">
            <div className="tx">
                <b id={id}>{title}</b>
                {under === undefined ? null : <span id={why}>{under}</span>}
            </div>
            <button
                aria-labelledby={id}
                className="swt"
                data-testid={`switch-${which}`}
                onClick={flip}
                role="switch"
                type="button"
                {...(unread === undefined
                    ? { 'aria-checked': on }
                    : {
                          'aria-checked': 'mixed',
                          'aria-describedby': why,
                          'aria-disabled': true,
                          'data-unmeasured': '',
                      })}
            />
        </div>
    );
}

function Rows({
    app,
    rows,
    switches,
}: {
    readonly app: string;
    readonly rows: readonly Row[];
    readonly switches: Switches;
}): ReactElement[] {
    const said = (text: string | undefined) => (text === undefined ? undefined : named(text, app));
    return rows.map(({ detail, id, title }) => (
        <Switch
            detail={said(detail)}
            flip={() => {
                if (switches.unread(id) === undefined) {
                    switches.flip(id);
                }
            }}
            id={id}
            key={id}
            on={switches.on(id)}
            title={title}
            unread={said(switches.unread(id))}
        />
    ));
}

// invariant: Local Network is said as the last ask of the app found it, which macOS says to no read: that macOS asks
// invariant: while one waits for the owner, what it found once it answered, and the engine's word before any.
function askedAs(permission: Permission, asking: Asking): Seen {
    if (asking.busy) {
        return { tone: 'busy', word: 'macOS is asking' };
    }
    if (asking.found === 'untried') {
        return seenOf(permission);
    }
    const [tone, word, does] = FOUND[asking.found];
    return { tone, word, ...(does === undefined ? {} : { does }) };
}

// invariant: the row offers the ask of Local Network wherever macOS has not let the app through, and System Settings
// invariant: beside it once an ask was held; nothing while one waits for the owner, nor once allowed.
function Asks({ asking }: { readonly asking: Asking }): null | ReactElement {
    if (asking.busy) {
        return null;
    }
    return (
        <>
            {PRESSES[asking.found].map((press, at) =>
                press === 'ask' ? (
                    <Button key={press} press={asking.ask} weight={at === 0 ? 'primary' : 'quiet'}>
                        {LABELS[asking.found]}
                    </Button>
                ) : (
                    <Button key={press} press={asking.open} weight={at === 0 ? 'primary' : 'quiet'}>
                        Open System Settings
                    </Button>
                ),
            )}
        </>
    );
}

function Permissions({
    app,
    permissions,
}: {
    readonly app: string;
    readonly permissions: Read<readonly Permission[]>;
}): null | ReactElement {
    const { begin, shell } = usePage();
    const network = useNetwork(shell?.network, begin);
    const noSensor = useNoSensor(shell, begin);
    if (permissions.kind === 'waiting') {
        return null;
    }
    return (
        <Section title="macOS permissions">
            <ReadNote read={permissions} />
            {(permissions.kind === 'read' ? permissions.value : []).map((permission) => {
                const asking =
                    permission.name.toLowerCase() === LOCAL_NETWORK &&
                    permission.state !== 'granted'
                        ? network
                        : undefined;
                const seen =
                    noSensor && permission.name === TOUCH_ID && permission.state !== 'granted'
                        ? NO_SENSOR
                        : asking === undefined
                          ? seenOf(permission)
                          : askedAs(permission, asking);
                return (
                    <div className="setrow" key={permission.name}>
                        <div className="tx">
                            <b>{permission.name}</b>
                            <span>{named(seen.does ?? permission.reason, app)}</span>
                        </div>
                        <span className="st">
                            <Dot tone={seen.tone} />
                            {seen.word}
                        </span>
                        {asking === undefined ? null : <Asks asking={asking} />}
                    </div>
                );
            })}
        </Section>
    );
}

// invariant: the version of the hypervisor is the one its copy says, only where the engine would run that copy.
function Hypervised({
    app,
    shown,
}: {
    readonly app: string;
    readonly shown: Hypervisor;
}): ReactElement {
    const seen = TRUSTS[shown.trust] ?? UNREAD;
    return (
        <div className="setrow">
            <div className="tx">
                <b>{shown.name}</b>
                {seen.does === undefined ? null : <span>{named(seen.does, app)}</span>}
            </div>
            {shown.version === undefined ? null : <span className="mono t2">{shown.version}</span>}
            <span className="st">
                <Dot tone={seen.tone} />
                {seen.word}
            </span>
        </div>
    );
}

// invariant: the version is the app's own, as its process says it, then the engine's with its own word; whether either
// invariant: is up to date is no read, so the row never claims it.
function Version({ app }: { readonly app: string }): ReactElement {
    const { fleet, shell } = usePage();
    const engine = useRead(fleet.engine);
    const hypervisor = useRead(fleet.hypervisor);
    const line = engine.kind === 'read' ? engine.value : undefined;
    const version = line?.state === 'running' ? line.version : undefined;
    const word =
        line === undefined
            ? undefined
            : engineName(line, 0).replace(version === undefined ? '' : ` · ${version}`, '');
    return (
        <Section title="Version">
            <div className="setrow">
                <div className="tx">
                    <b>{shell?.version === undefined ? app : `${app} ${shell.version}`}</b>
                    {word === undefined ? null : <span>{word}</span>}
                </div>
                {version === undefined ? null : <span className="mono t2">{version}</span>}
            </div>
            {hypervisor.kind === 'read' ? <Hypervised app={app} shown={hypervisor.value} /> : null}
        </Section>
    );
}

function Page(): ReactElement {
    const { announce, begin, clock, fleet, shell } = usePage();
    const permissions = useRead(fleet.permissions);
    const app = shell?.app ?? 'Spwn';
    const switches = useSwitches(shell, announce, begin, fleet.source === 'engine');
    return (
        <>
            <style href="window-settings" precedence="medium">
                {sheet}
            </style>
            <PageHead sub={<Cut date={stampOf(permissions, clock())} />} title="Settings" />
            <Section title={app}>
                <Rows app={app} rows={GENERAL} switches={switches} />
            </Section>

            <Section title="Notices">
                <Rows app={app} rows={NOTICES} switches={switches} />
            </Section>
            <Permissions app={app} permissions={permissions} />
            <Version app={app} />
        </>
    );
}

export const module: PageModule = { Page, routes: ['settings'] };
