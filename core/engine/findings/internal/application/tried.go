package application

import (
	"context"
	"encoding/json"
	"slices"
	"strconv"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/findings/internal/domain"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/record"
)

// value: the store of what each device tried, which the engine hands the memory with every store a brick declares.
var Store = record.Declare("findings.tried", record.Kept, contract.TriedDocument)

// value: the most frames one record counts; past it the count stays there.
const most = 999_999_999_999_999_999

func (f Findings) book() (record.Book[contract.Tried], bool) {
	if f.Shelf == nil {
		return record.Book[contract.Tried]{}, false
	}
	shelf := f.Shelf()
	if shelf == nil {
		return record.Book[contract.Tried]{}, false
	}
	return record.Open(Store, contract.TriedDocument, shelf), true
}

// invariant: what a device tried is kept in the memory under its key's fingerprint, never under a name: a restart
// keeps the count, a name the book gives another key later inherits none of it, and the same key paired again finds
// its own. A count that cannot be written is lost; the frame was refused all the same.
func (f Findings) Tried(ctx context.Context, device devices.Row) {
	book, kept := f.book()
	if !kept || device.Fingerprint == "" {
		return
	}
	_ = book.Amend(ctx, device.Fingerprint, func(current contract.Tried, found bool) ([]byte, error) {
		frames := uint64(0)
		if found {
			frames, _ = strconv.ParseUint(current.Frames, 10, 64)
		}
		return json.Marshal(map[string]string{"kind": contract.TriedDocument.Kind, "frames": strconv.FormatUint(min(frames+1, most), 10)})
	})
}

// invariant: each device the book still lets in that tried what is not its own is one need of this Mac, in the order
// the book lists them, said by the name the book gives its key now; a key the book no longer holds is not said, and
// keeps its count. It is answered at
// this Mac alone: a Mac that asks over the link is never told which devices this Mac lets in. A store or a book that
// cannot be read is a need, never a silence.
func (f Findings) intruded(ctx context.Context) []contract.Need {
	book, kept := f.book()
	if _, far := devices.AdmittedFor(ctx); far || !kept || f.Book == nil {
		return nil
	}
	entries, damaged, err := book.List(ctx)
	if err != nil {
		return []contract.Need{domain.Unread(extension.ThisMac, domain.Link, err)}
	}
	var needs []contract.Need
	for _, key := range damaged {
		needs = append(needs, domain.Unread(extension.ThisMac, domain.Link, record.Damaged.Of(Store.Name+"/"+key)))
	}
	if len(entries) == 0 {
		return needs
	}
	listed, err := f.Book.Devices(ctx)
	if err != nil {
		return append(needs, domain.Unread(extension.ThisMac, domain.Link, err))
	}
	for _, device := range listed {
		at := slices.IndexFunc(entries, func(entry record.Entry[contract.Tried]) bool { return entry.Key == device.Fingerprint })
		if at < 0 {
			continue
		}
		needs = append(needs, domain.Tried(device.Name, entries[at].Document.Frames))
	}
	return needs
}
