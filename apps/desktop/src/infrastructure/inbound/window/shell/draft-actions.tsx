import { useOverlays } from '../overlays/context.ts';
import { AS_TYPED } from '../parts/typed.ts';
import { Computer } from '../ui/computer.tsx';
import { Btn } from './controls.tsx';
import type { ComposerState } from './draft-session.ts';
import { useTitles } from './draft-window.tsx';
import { sized } from './drafts.ts';
import { countLabel } from './selections.ts';

type Props = Pick<ComposerState, 'disabled' | 'editing' | 'model' | 'reason'>;
function Summary({ model }: Pick<Props, 'model'>) {
    const jobNames = useTitles();
    const { key, doc, name, rename } = model;
    const { size } = doc;
    return (
        <>
            {' '}
            <div className="st-print">
                <div>
                    <div className="st-label">Starting point</div>
                    <h2>
                        {key === 'import'
                            ? (model.fileName ?? 'Imported file')
                            : (jobNames[key] ??
                              (typeof doc.image === 'string'
                                  ? doc.image.split('/').pop()
                                  : 'Custom'))}
                    </h2>
                </div>
                <Computer
                    active={true}
                    host={false}
                    mac={typeof doc.image === 'string' && doc.image.includes('macos')}
                />
            </div>
            <label>
                Draft name
                <input
                    {...AS_TYPED}
                    aria-label="Draft name"
                    maxLength={56}
                    onChange={(e) => {
                        rename(e.target.value);
                    }}
                    value={name}
                />
            </label>
            <p>
                {size
                    ? `${countLabel(size.cpus, 'core')} · ${size.memory} RAM · ${size.disk} disk`
                    : 'No size in this file'}
            </p>
            <p>
                {countLabel(doc.plugins?.length ?? 0, 'direct plugin')} ·{' '}
                {countLabel(Object.keys(doc.checks ?? {}).length, 'check')}
            </p>
        </>
    );
}
function Onward({ editing, model: { base, changed } }: Pick<Props, 'editing' | 'model'>) {
    const over = useOverlays();
    return base && !changed && !editing ? (
        <Btn
            cls="st-dark"
            i="plus"
            onClick={() => {
                over.spawn({ machinefile: base.id });
            }}
        >
            Create from original
        </Btn>
    ) : (
        <Btn i="draft" to="build">
            My Machinefiles
        </Btn>
    );
}
export function DraftActions({ model, disabled, editing, reason }: Props) {
    const { changed, annotated, note, showReview, save, download } = model;
    return (
        <aside className="st-card">
            <Summary model={model} />
            <p className={reason ? 'st-warn' : 'note'} role="status">
                {note ||
                    reason ||
                    (editing
                        ? 'Return to Design to use your edits.'
                        : changed || annotated
                          ? 'Local draft · the original is unchanged.'
                          : 'Matches the source file.')}
            </p>
            <div className="st-row">
                <Btn disabled={disabled} i="save" onClick={save}>
                    Save draft
                </Btn>
                <Btn
                    cls={changed || annotated ? 'st-dark' : ''}
                    disabled={disabled}
                    i="download"
                    onClick={download}
                >
                    Export YAML
                </Btn>
            </div>
            <Btn
                disabled={disabled || !sized(model.doc)}
                i="eye"
                onClick={() => {
                    showReview(true);
                }}
            >
                Preview on a device
            </Btn>
            {!sized(model.doc) && (
                <p className="note">Device estimates need an image and a size in this file.</p>
            )}
            <details className="sp-notes">
                <summary>About this draft</summary>
                <p>
                    Basic format checks only. Verify plugin compatibility and the plan in Spwn
                    before applying. Use sample values only.
                </p>
            </details>
            <Onward editing={editing} model={model} />
            {changed && <p>Export YAML to use this draft outside Spwn.</p>}
        </aside>
    );
}
