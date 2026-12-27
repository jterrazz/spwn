import { Dot, Section } from '@spwn/components/graphite';
import { useContext, useId, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import { lineAt } from '../../../../../application/fleet/commands.ts';
import type { Serving } from '../../../../../application/fleet/exposed.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { capital, hm } from '../../../../../application/fleet/said.ts';
import { InTerminal } from '../../parts/line.tsx';
import { useSwitches } from '../../parts/switches.ts';
import { Worded } from '../../parts/worded.tsx';
import { usePage } from '../../shell/context.tsx';
import { Exposed } from './exposed.tsx';
import { isLocal, notRead, runsOf } from './here.tsx';
import type { Here } from './here.tsx';
import { Offer } from './offer.tsx';
import { ByFile } from './turned.tsx';

function NoServer({ here }: { readonly here: Here }): ReactElement {
    const { id, name } = here.spot;
    return (
        <Section pad title="Server">
            <div className="fig" style={{ font: 'var(--f-verdict)' }}>
                {`${name} is not a server`}
            </div>
            <p className="t2">Make it one to have Spwn start it again when it stops by itself.</p>
            <Offer call={{ inputs: { machine: id }, name: 'servers.enable' }} here={here}>
                Make it a server…
            </Offer>
            <InTerminal line={lineAt('servers enable --on {place} --confirm {place}', id)} />
        </Section>
    );
}

// invariant: a server comes back only while Spwn is open, so where macOS does not open it at login the page says so,
// invariant: with the switch right there, for a server of this device alone, whose login item it is; it stays once
// invariant: pressed, and is not drawn while what macOS holds is not read.
function AtLogin(): null | ReactElement {
    const { announce, begin, fleet, shell } = usePage();
    const login = useSwitches(shell, announce, begin, fleet.source === 'engine');
    const [pressed, press] = useState(false);
    const id = useId();
    const on = login.on('login');
    if (shell?.login === undefined || login.unread('login') !== undefined || (on && !pressed)) {
        return null;
    }
    return (
        <div className="row">
            <div className="tx">
                <span className="val" id={id}>
                    Open at login
                </span>
                <span className="t3">
                    {on
                        ? 'Servers come back after this Mac restarts, once you log in.'
                        : 'Servers come back only while Spwn is open, and it does not open by itself.'}
                </span>
            </div>
            <button
                aria-checked={on}
                aria-labelledby={id}
                className="swt"
                data-testid="open-at-login"
                onClick={() => {
                    press(true);
                    login.flip('login');
                }}
                role="switch"
                type="button"
            />
        </div>
    );
}

type Way = { readonly act: 'servers.disable' | 'servers.enable'; readonly line: string };

// invariant: the yes that keeps a server running is given and taken back here. One its Machinefile marks has no switch
// invariant: beside it, so its yes is taken back by itself, and the file stays as it is.
function wayOf(keeps: NonNullable<ReturnType<typeof keepsIn>>, byFile: boolean): undefined | Way {
    if (keeps.waits === true) {
        return { act: 'servers.enable', line: 'servers enable --on {place} --confirm {place}' };
    }
    return keeps.given === true && byFile
        ? { act: 'servers.disable', line: 'servers disable --on {place} --by-file --yes' }
        : undefined;
}

function Kept({
    here,
    keeps,
}: {
    readonly here: Here;
    readonly keeps: NonNullable<ReturnType<typeof keepsIn>>;
}): ReactElement {
    const { id } = here.spot;
    const way = wayOf(keeps, useContext(ByFile));
    const back = way?.act === 'servers.disable';
    return (
        <>
            <div className="row">
                <Dot tone={keeps.tone} />
                <div className="tx">
                    <span className="val">
                        <Worded said={keeps.says} />
                    </span>
                    {back ? (
                        <span className="t3">
                            Its Machinefile makes it a server. Keeping it running was your yes.
                        </span>
                    ) : null}
                </div>
                {way === undefined ? null : (
                    <Offer call={{ inputs: { machine: id }, name: way.act }} here={here} row>
                        {back ? 'Stop keeping it running…' : 'Keep it running…'}
                    </Offer>
                )}
            </div>
            {way === undefined ? null : (
                <div className="row">
                    <InTerminal line={lineAt(way.line, id)} />
                </div>
            )}
        </>
    );
}

const keepsIn = (serving: Serving) => servedOf(serving.keeps);

type Behind = {
    readonly behind: boolean;
    readonly opening: boolean;
    readonly runs: boolean | undefined;
};

const isSame = (one: Behind, other: Behind): boolean =>
    one.behind === other.behind && one.opening === other.opening && one.runs === other.runs;

// value: whether what was read of the server is older than the row of its machine: as the page opens, and once the row
// value: changed, until both say the same. When the server is then the first to say otherwise, the row is the older one,
// value: as it is where a server just read as the page opens says it stopped: only one `kept` from before is then older.
function useBehind(serving: Serving, runs: boolean | undefined, kept: boolean): boolean {
    const [last, setLast] = useState<Behind>({ behind: true, opening: true, runs });
    const turned = last.runs !== undefined && runs !== last.runs;
    const opening = last.opening && !turned && kept;
    const doubted = last.behind && (!last.opening || kept || serving.runs === true);
    const behind = serving.runs !== runs && (turned || doubted);
    const now = { behind, opening, runs };
    if (runs !== undefined && !isSame(now, last)) {
        setLast(now);
    }
    return behind;
}

// invariant: what was read of a server before the row of its machine changed is never drawn as if it still held: nothing
// invariant: green, and no hour, until the server is read again.
function sinceIt(serving: Serving, runs: boolean | undefined): Serving {
    if (serving.runs === undefined || runs === undefined || runs === serving.runs) {
        return serving;
    }
    const keeps = keepsIn(serving);
    const says = runs ? 'It is running again.' : 'It is stopped. Spwn is reading what comes next.';
    return {
        ...serving,
        health: `not checked since it ${runs ? 'came back' : 'stopped'}`,
        keeps:
            keeps === undefined || keeps.either === true
                ? serving.keeps
                : { ...keeps, says, tone: 'off' },
        tone: 'off',
    };
}

// invariant: the hour is said only of a check that was asked.
function Server({
    here,
    kept,
    read,
    runs,
}: {
    readonly here: Here;
    readonly kept: boolean;
    readonly read: Serving;
    readonly runs: boolean | undefined;
}): ReactElement {
    const serving = useBehind(read, runs, kept) ? sinceIt(read, runs) : read;
    const keeps = keepsIn(serving);
    return (
        <Section title="Server">
            {keeps === undefined ? null : <Kept here={here} keeps={keeps} />}
            <div className="row">
                <Dot tone={serving.tone} />
                <div className="tx">
                    <span className="val">{capital(serving.health)}</span>
                    {serving.tone === 'off' ? null : (
                        <span className="t3">{`Checked at ${hm(serving.checked)}`}</span>
                    )}
                </div>
            </div>
            {keeps !== undefined && isLocal(here) ? <AtLogin /> : null}
        </Section>
    );
}

// value: how many times the machine stopped or came back while its page is open: its server is read again once for each.
function useTurns(runs: boolean | undefined): number {
    const [last, setLast] = useState({ runs, turns: 0 });
    if (runs !== undefined && runs !== last.runs) {
        setLast({ runs, turns: last.runs === undefined ? last.turns : last.turns + 1 });
    }
    return last.turns;
}

export function Servers({ here }: { readonly here: Here }): ReactElement {
    const { fleet } = here.held;
    const follow = useMemo(() => fleet.servers(here.spot.id), [fleet, here.spot.id]);
    const runs = runsOf(here);
    const asked = useTurns(runs);
    return (
        <Exposed asked={asked} follow={follow} unserved={notRead(here, 'what it serves')}>
            {(serving, _again, kept) =>
                serving.server ? (
                    <Server here={here} kept={kept} read={serving} runs={runs} />
                ) : (
                    <NoServer here={here} />
                )
            }
        </Exposed>
    );
}
