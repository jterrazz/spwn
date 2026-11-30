package own

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
	hypervisor "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/image/contract"
	"spwn.sh/core/machine/image/internal/domain"
)

// value: what the engine keeps of an image it fetched, in its own memory: its name, the source it was fetched from,
// pinned by digest, and when.
type Record struct {
	Name    string `json:"name"`
	Source  string `json:"source"`
	Fetched string `json:"fetched"`
}

var Document = schema.Document[Record]{
	Kind:    "image-record",
	Address: "core/machine/image/README.md",
	Root: schema.Object("an image record", "One image the engine of this Mac fetched.", func(r *Record, f *schema.Fields) {
		schema.Required(f, "name", &r.Name, schema.String(schema.Pattern(`^[a-z0-9][a-z0-9-]{0,62}$`, "small letters, digits and dashes")), "the name of the image, the key of its record", schema.Label)
		schema.Required(f, "source", &r.Source, schema.String(schema.NonEmpty()), "where it was fetched from, pinned by its digest", schema.Label)
		schema.Required(f, "fetched", &r.Fetched, schema.String(), "when it was fetched, in UTC; empty while its fetch runs", schema.Label)
	}),
}

// value: a record as the memory keeps it: its kind, then its fields.
func Written(kept Record) ([]byte, error) {
	return json.Marshal(struct {
		Kind string `json:"kind"`
		Record
	}{Document.Kind, kept})
}

// value: the store of the images the engine fetched, kept: a reset never reaches it, since an image is known as the
// engine's only by its record.
var Store = record.Declare("machine.images", record.Kept, Document)

// value: the images the engine fetched on this Mac, held as guests of the hypervisor open answers, each known by its
// record in the engine's memory.
type Images struct {
	Open  func(ctx context.Context) (hypervisor.Hypervisor, error)
	Book  record.Book[Record]
	Clock func() time.Time
}

func (s Images) guest(ctx context.Context, name string) (hypervisor.Hypervisor, *hypervisor.Guest, error) {
	opened, err := s.Open(ctx)
	if err != nil {
		return nil, nil, err
	}
	guests, err := opened.Guests(ctx)
	if err != nil {
		return nil, nil, err
	}
	at := slices.IndexFunc(guests, func(g hypervisor.Guest) bool { return g.Name == name })
	if at < 0 {
		return opened, nil, nil
	}
	return opened, &guests[at], nil
}

func (s Images) Held(ctx context.Context, name string) (domain.Held, bool, error) {
	_, guest, err := s.guest(ctx, name)
	if err != nil {
		return domain.Held{}, false, err
	}
	kept, found, err := s.Book.Get(ctx, name)
	if err != nil || !found || guest == nil || kept.Fetched == "" {
		return domain.Held{}, false, err
	}
	return domain.Held{Source: kept.Source, Fetched: kept.Fetched}, true, nil
}

// invariant: the record is written before the guest is fetched, its time empty until the fetch ends, so no guest of
// the engine's fetching is ever left without one; a fetch that fails takes its guest back, then its record. An image
// held at another source is deleted first, only once its guest is stopped. A guest of that name made by hand, with no
// record, is never deleted for it: the fetch is refused as the name taken.
func (s Images) Fetch(ctx context.Context, image domain.Known) error {
	opened, guest, err := s.guest(ctx, image.Name)
	if err != nil {
		return err
	}
	_, found, err := s.Book.Get(ctx, image.Name)
	if err != nil {
		return err
	}
	if guest != nil {
		if !found {
			return hypervisor.Taken.Of(image.Name)
		}
		if guest.Running {
			return contract.Running.Of(image.Name)
		}
		if err := opened.Delete(ctx, image.Name); err != nil {
			return refused(image.Name, err)
		}
	}
	if err := s.Book.Amend(ctx, image.Name, func(Record, bool) ([]byte, error) {
		return Written(Record{Name: image.Name, Source: image.Source})
	}); err != nil {
		return err
	}
	if _, err := opened.Fetch(ctx, image.Name, image.Source); err != nil {
		ctx := context.WithoutCancel(ctx)
		var why error = err
		if !is(err, hypervisor.Taken) {
			if _, left, _ := s.guest(ctx, image.Name); left != nil {
				why = errors.Join(err, opened.Delete(ctx, image.Name))
			}
		}
		return errors.Join(why, s.Book.Delete(ctx, image.Name))
	}
	return s.Book.Amend(ctx, image.Name, func(kept Record, _ bool) ([]byte, error) {
		kept.Fetched = s.Clock().UTC().Format(time.RFC3339)
		return Written(kept)
	})
}

// invariant: an image deleted loses its record only once its guest is gone; a guest that runs is refused, never
// stopped for it.
func (s Images) Delete(ctx context.Context, name string) error {
	opened, guest, err := s.guest(ctx, name)
	if err != nil {
		return err
	}
	if guest != nil {
		if err := opened.Delete(ctx, name); err != nil {
			return refused(name, err)
		}
	}
	return s.Book.Delete(ctx, name)
}

func refused(name string, err error) error {
	if is(err, hypervisor.Running) {
		return contract.Running.Of(name)
	}
	return err
}

func is(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}

// value: the images of a Mac whose machines the released Spwn still runs: every act is refused, and nothing is read.
type Released struct{}

func (Released) Held(_ context.Context, name string) (domain.Held, bool, error) {
	return domain.Held{}, false, contract.Released.Of(name)
}

func (Released) Fetch(_ context.Context, image domain.Known) error {
	return contract.Released.Of(image.Name)
}

func (Released) Delete(_ context.Context, name string) error {
	return contract.Released.Of(name)
}
