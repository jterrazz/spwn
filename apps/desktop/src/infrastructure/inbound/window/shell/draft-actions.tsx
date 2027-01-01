import { useOverlays } from '../overlays/context.ts';
import { AS_TYPED } from '../parts/typed.ts';
import { Computer } from '../ui/computer.tsx';
import { usePage } from './context.tsx';
import { Btn } from './controls.tsx';
import type { ComposerState } from './draft-session.ts';
import { useTitles } from './draft-window.tsx';
import { sized } from './drafts.ts';
import { countLabel, sizeLabel } from './selections.ts';

type Props = Pick<ComposerState, 'disabled' | 'editing' | 'model' | 'reason'>;
function Summary({ model }: Pick<Props, 'model'>) {
    const jobNames = useTitles();
    const { key, doc, name, rename } = model;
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
            <p>{sizeLabel(doc) || 'No size in this file'}</p>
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
    const { fleet } = usePage();
    const { changed, annotated, note, showReview, save, copy, copying } = model;
    const modified = changed || annotated;
    const canEstimate = sized(model.doc);
    return (
        <aside className="st-card">
            <Summary model={model} />
            <p className={reason ? 'st-warn' : 'note'} role="status">
                {note ||
                    reason ||
                    (editing
                        ? 'Return to Design to use your edits.'
                        : modified
                          ? 'Draft kept on this Mac. The original is unchanged.'
                          : 'Matches the source file.')}
            </p>
            {fleet.making !== undefined && (
                <Btn cls="st-dark" disabled={disabled} i="folder" onClick={model.open}>
                    Save to a folder
                </Btn>
            )}
            <div className="st-row">
                <Btn disabled={disabled} i="save" onClick={save}>
                    Save draft
                </Btn>
                <Btn disabled={disabled || copying} i="copy" onClick={copy}>
                    Copy YAML
                </Btn>
            </div>
            <Btn
                disabled={disabled || !canEstimate}
                i="eye"
                onClick={() => {
                    showReview(true);
                }}
            >
                Preview on a device
            </Btn>
            {!canEstimate && (
                <p className="note">
                    For a device estimate, specify an image, a positive core count, RAM and disk in
                    this file.
                </p>
            )}
            <details className="sp-notes">
                <summary>About this draft</summary>
                <p>
                    Basic format checks only. Verify plugin compatibility and the plan in Spwn
                    before applying. Use sample values only.
                </p>
            </details>
            <Onward editing={editing} model={model} />
        </aside>
    );
}
