import { Brand, Keycap, Mascot } from '@spwn/components/graphite';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

import '@spwn/components/graphite.css';
import '@spwn/components/float.css';
import '@parts/parts.css';
import '@window/machine.css';
import './review.css';
import { index } from './catalogue';
import { Flow } from './review-flow';
import { destination, url } from './review-location';
import { Overview, Tokens } from './review-overview';
import { Story } from './review-story';

function useReview() {
    const [hash, setHash] = useState(location.hash);
    const [q, setQ] = useState('');
    const [drawer, setDrawer] = useState(false);
    const params = new URLSearchParams(hash.slice(1));
    const entry = index.find((x) => x.id === params.get('id')) ?? index[0];
    if (entry === undefined) {
        throw new Error('The review requires at least one story or scenario.');
    }
    const state = params.get('state') ?? 'Default';
    const [dark, setDark] = useState(params.get('theme') !== 'light');
    function choose(next: string) {
        const u = url();
        u.set('state', next);
        setHash(`#${u.toString()}`);
    }
    useEffect(() => {
        if (location.hash === hash) {
            return;
        }
        const before = location.hash;
        const timer = setTimeout(() => {
            if (location.hash === before) {
                history.replaceState(null, '', hash);
            }
        }, 240);
        return () => {
            clearTimeout(timer);
        };
    }, [hash]);
    const field = useRef<HTMLInputElement>(null);
    const main = useRef<HTMLElement>(null);
    useShortcuts({ main, field, setHash, setDrawer, setQ });
    useEffect(() => {
        document.documentElement.dataset.appearance = dark ? 'night' : 'day';
        document.documentElement.dataset.jdTheme = 'graphite';
        document.documentElement.dataset.jdMode = dark ? 'dark' : 'light';
    }, [dark]);
    const shown = index.filter((x) =>
        `${x.name} ${x.group} ${x.level}`.toLowerCase().includes(q.toLowerCase()),
    );
    return { entry, shown, field, drawer, setDrawer, q, setQ, dark, setDark, state, choose, main };
}
type Model = ReturnType<typeof useReview>;
function useShortcuts({
    main,
    field,
    setHash,
    setDrawer,
    setQ,
}: {
    main: React.RefObject<HTMLElement | null>;
    field: React.RefObject<HTMLInputElement | null>;
    setHash: (s: string) => void;
    setDrawer: (v: boolean) => void;
    setQ: (s: string) => void;
}) {
    useEffect(() => {
        const move = () => {
            setHash(location.hash);
            setDrawer(false);
            main.current?.scrollTo(0, 0);
        };
        const key = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                setDrawer(true);
                requestAnimationFrame(() => field.current?.focus());
            }
            if (e.key === 'Escape') {
                setQ('');
                setDrawer(false);
            }
        };
        addEventListener('hashchange', move);
        addEventListener('keydown', key);
        return () => {
            removeEventListener('hashchange', move);
            removeEventListener('keydown', key);
        };
    }, [main, field, setHash, setDrawer, setQ]);
}
function Sidebar({ model: { shown, entry, field, setDrawer, q, setQ } }: { model: Model }) {
    return (
        <aside>
            <button
                className="ds-brand"
                onClick={() => {
                    destination('overview');
                }}
                type="button"
            >
                <Brand mark={<Mascot />}>design</Brand>
            </button>
            <label className="ds-find">
                <input
                    aria-label="Find a component"
                    onChange={(e) => {
                        setQ(e.target.value);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && shown[0]) {
                            destination(shown[0].id);
                        }
                    }}
                    placeholder="Find a component…"
                    ref={field}
                    type="search"
                    value={q}
                />
                <Keycap>⌘K</Keycap>
            </label>
            <nav>
                {[...new Set(shown.map((x) => x.group))].map((group) => (
                    <section key={group}>
                        <small>{group}</small>
                        {shown
                            .filter((x) => x.group === group)
                            .map((x) => (
                                <button
                                    aria-current={x.id === entry.id ? 'page' : undefined}
                                    key={x.id}
                                    onClick={() => {
                                        setDrawer(false);
                                        destination(x.id);
                                    }}
                                    type="button"
                                >
                                    {x.name}
                                </button>
                            ))}
                    </section>
                ))}
                {!shown.length && <p>No results</p>}
            </nav>
        </aside>
    );
}
function Review() {
    const model = useReview();
    const { drawer, setDrawer, entry, dark, setDark, main, state, choose } = model;
    return (
        <div className="ds" data-drawer={drawer}>
            <Sidebar model={model} />{' '}
            <div className="ds-stage">
                <header>
                    <button
                        aria-label="Menu"
                        className="ds-menu"
                        onClick={() => {
                            setDrawer(!drawer);
                        }}
                        type="button"
                    >
                        ☰
                    </button>
                    <span>{entry.group}</span> / <b>{entry.name}</b>
                    <button
                        className="ds-theme"
                        onClick={() => {
                            document.documentElement.removeAttribute('style');
                            setDark(!dark);
                        }}
                        type="button"
                    >
                        {dark ? '☼ Light' : '◐ Dark'}
                    </button>
                </header>
                <main className={entry.flow ? 'full' : ''} key={entry.id} ref={main}>
                    <div>
                        {entry.id === 'overview' ? (
                            <Overview />
                        ) : entry.id === 'tokens' ? (
                            <Tokens dark={dark} key={String(dark)} />
                        ) : entry.flow ? (
                            <Flow dark={dark} item={entry.flow} />
                        ) : (
                            <Story
                                choose={choose}
                                entry={entry}
                                key={entry.id + state}
                                state={state}
                            />
                        )}
                    </div>
                </main>
            </div>
        </div>
    );
}
const root = document.querySelector('#root');
if (root) {
    createRoot(root).render(<Review />);
}
