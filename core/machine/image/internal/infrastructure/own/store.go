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

// value: what the engine keeps of an image it fetched or built, in its own memory: its name, the source it was fetched
// from, or the base it was built from, pinned by digest, and when; for an image built here, the Machinefile it was
// built from, the digest of that file as it was read, and the system its guest runs.
type Record struct {
	Name        string `json:"name"`
	Source      string `json:"source"`
	Fetched     string `json:"fetched"`
	Machinefile string `json:"machinefile,omitempty"`
	Recipe      string `json:"recipe,omitempty"`
	System      string `json:"system,omitempty"`
}

var Document = schema.Document[Record]{
	Kind:    "image-record",
	Address: "core/machine/image/README.md",
	Root: schema.Object("an image record", "One image the engine of this Mac fetched or built.", func(r *Record, f *schema.Fields) {
		schema.Required(f, "name", &r.Name, schema.String(schema.Pattern(`^[a-z0-9][a-z0-9-]{0,62}$`, "small letters, digits and dashes")), "the name of the image, the key of its record", schema.Label)
		schema.Required(f, "source", &r.Source, schema.String(schema.NonEmpty()), "where it was fetched from, or the base it was built from, pinned by its digest", schema.Label)
		schema.Required(f, "fetched", &r.Fetched, schema.String(), "when it was fetched or built, in UTC; empty while its fetch or its build runs", schema.Label)
		schema.Optional(f, "machinefile", &r.Machinefile, schema.String(schema.NonEmpty()), "the Machinefile it was built from, by its Library name or its path in the project; none for an image fetched", schema.Label)
		schema.Optional(f, "recipe", &r.Recipe, schema.String(schema.Pattern(`^sha256:[0-9a-f]{64}$`, "sha256: then sixty-four small hex")), "the digest of that Machinefile, its chain resolved, as the build read it", schema.Label)
		schema.Optional(f, "system", &r.System, schema.Enum(schema.Word[string]{Value: "macos", Says: "macOS"}, schema.Word[string]{Value: "linux", Says: "Linux"}), "the system its guest runs, as the hypervisor wrote it; none for an image fetched, whose system this build names", schema.Label)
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
	Open   func(ctx context.Context) (hypervisor.Hypervisor, error)
	Book   record.Book[Record]
	Clock  func() time.Time
	Builds Builds
}

// value: what a build needs beyond the hypervisor, handed by the one file that names the bricks: the record that
// says Spwn made a guest, written on this Mac before the build guest is made and taken back once it is gone, which
// makes the build guest a machine of the engine's making whose admin steps go through the port of root as any
// guest's do; the image phase of a Machinefile, carried out on that guest by the Machinefile's own apply; and the
// login the base gave the guest's user, locked as its system asks before the image is made from it.
type Builds struct {
	Mark   func(ctx context.Context, guest, base string) error
	Unmark func(ctx context.Context, guest string) error
	Bake   func(ctx context.Context, guest, machinefile string) error
	Seal   func(ctx context.Context, guest string, system hypervisor.System) error
	// value: why the released Spwn holds a name on this Mac, empty when it holds none, asked of every image and build
	// guest before anything is deleted or made for it; with none, nothing is fetched or built.
	Held func(ctx context.Context, name string) (string, error)
}

// invariant: no image is fetched or built, and none held before is deleted for it, under a name the released Spwn holds
// on this Mac, nor through a build guest of such a name: the act is refused `image.released`, saying why, before
// anything is deleted, fetched or marked; a holder that cannot be read, or none handed, refuses it `image.host-failed`.
func (s Images) free(ctx context.Context, names ...string) error {
	for _, name := range names {
		if s.Builds.Held == nil {
			return contract.HostFailed.Because(name, errors.New("the images were handed no way to read what the released Spwn holds on this Mac"))
		}
		why, err := s.Builds.Held(ctx, name)
		switch {
		case err != nil:
			return contract.HostFailed.Because(name, err)
		case why != "":
			return contract.Released.Because(name, errors.New(why))
		}
	}
	return nil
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
	return domain.Held{Source: kept.Source, Fetched: kept.Fetched, Machinefile: kept.Machinefile, Recipe: kept.Recipe, System: kept.System}, true, nil
}

// invariant: an image built here is one whose record names the Machinefile it was built from, whether its guest is
// there or not; a record whose build still runs, or a damaged one, is none.
func (s Images) Built(ctx context.Context) (map[string]domain.Held, error) {
	entries, _, err := s.Book.List(ctx)
	if err != nil {
		return nil, err
	}
	built := map[string]domain.Held{}
	for _, entry := range entries {
		kept := entry.Document
		if kept.Machinefile != "" && kept.Fetched != "" {
			built[entry.Key] = domain.Held{Source: kept.Source, Fetched: kept.Fetched, Machinefile: kept.Machinefile, Recipe: kept.Recipe, System: kept.System}
		}
	}
	return built, nil
}

func (s Images) Recorded(ctx context.Context, name string) (domain.Held, bool, error) {
	kept, found, err := s.Book.Get(ctx, name)
	if err != nil || !found {
		return domain.Held{}, false, err
	}
	return domain.Held{Source: kept.Source, Fetched: kept.Fetched, Machinefile: kept.Machinefile, Recipe: kept.Recipe, System: kept.System}, true, nil
}

// invariant: a build runs in a guest of its own, a machine of the engine's making by its record, written before the
// guest is fetched from the base by its digest. The guest boots behind the Mac, never onto the network; the image phase
// of the Machinefile runs there through the Machinefile's own apply; the login its base gave is locked as its system
// asks, so no image keeps a login Spwn did not lock; the guest is stopped, and only then is the image
// made from it, its record written before its guest with no time, and given its time once the build guest and that
// guest's record are gone. A build that fails at any step leaves no image of its making, no build guest and no record of
// either: a guest is deleted before its record, so a guest that could not be deleted keeps its record and stays a
// machine the owner can delete. A guest of the image's or the build's name made by hand is never deleted for it, and
// an image held before is replaced only once it is stopped.
func (s Images) Build(ctx context.Context, recipe domain.Recipe) error {
	if s.Builds.Mark == nil || s.Builds.Unmark == nil || s.Builds.Bake == nil || s.Builds.Seal == nil {
		return contract.BuildFailed.Of(recipe.Name + ": this engine is handed no way to build an image")
	}
	guest := recipe.Guest()
	if err := s.free(ctx, recipe.Name, guest); err != nil {
		return err
	}
	opened, image, err := s.guest(ctx, recipe.Name)
	if err != nil {
		return err
	}
	_, kept, err := s.Book.Get(ctx, recipe.Name)
	if err != nil {
		return err
	}
	if image != nil && !kept {
		return hypervisor.Taken.Of(recipe.Name)
	}
	if image != nil && image.Running {
		return contract.Running.Of(recipe.Name)
	}
	if _, there, err := s.guest(ctx, guest); err != nil || there != nil {
		if err != nil {
			return err
		}
		return hypervisor.Taken.Of(guest)
	}
	if err := s.Builds.Mark(ctx, guest, recipe.Base); err != nil {
		return err
	}
	failed := func(step string, cause error, imaged bool) error {
		ctx := context.WithoutCancel(ctx)
		why := error(contract.BuildFailed.Because(recipe.Name+": "+step, cause))
		if is(cause, hypervisor.Unpinned) {
			why = contract.Unpinned.Because(recipe.Machinefile+": "+recipe.Base, cause)
		}
		if imaged {
			if _, left, _ := s.guest(ctx, recipe.Name); left != nil {
				if err := opened.Delete(ctx, recipe.Name); err != nil {
					why = errors.Join(why, err)
				}
			}
			why = errors.Join(why, s.Book.Delete(ctx, recipe.Name))
		}
		if !is(cause, hypervisor.Taken) || failure.From(cause).Subject != guest {
			if _, left, _ := s.guest(ctx, guest); left != nil {
				_ = opened.Stop(ctx, guest)
				if err := opened.Delete(ctx, guest); err != nil {
					return errors.Join(why, err)
				}
			}
		}
		return errors.Join(why, s.Builds.Unmark(ctx, guest))
	}
	fetched, err := opened.Fetch(ctx, guest, recipe.Base)
	if err != nil {
		return failed("fetching the base "+recipe.Base, err, false)
	}
	if err := opened.Start(ctx, guest, hypervisor.Behind, nil, nil); err != nil {
		return failed("starting the build guest", err, false)
	}
	if err := s.Builds.Bake(ctx, guest, recipe.Machinefile); err != nil {
		return failed("the image phase of "+recipe.Machinefile, err, false)
	}
	if err := s.Builds.Seal(ctx, guest, fetched.System); err != nil {
		return failed("locking the login its base gave the build guest", err, false)
	}
	if err := opened.Stop(ctx, guest); err != nil {
		return failed("stopping the build guest", err, false)
	}
	if image != nil {
		if err := opened.Delete(ctx, recipe.Name); err != nil {
			return failed("deleting the image held before", refused(recipe.Name, err), false)
		}
	}
	if err := s.Book.Amend(ctx, recipe.Name, func(Record, bool) ([]byte, error) {
		return Written(Record{Name: recipe.Name, Source: recipe.Base, Machinefile: recipe.Machinefile, Recipe: recipe.Digest})
	}); err != nil {
		return failed("writing the record of the image", err, false)
	}
	made, err := opened.Create(ctx, recipe.Name, guest)
	if err != nil {
		return failed("making the image from the build guest", err, true)
	}
	if err := opened.Delete(ctx, guest); err != nil {
		return failed("deleting the build guest", err, true)
	}
	if err := s.Builds.Unmark(ctx, guest); err != nil {
		return failed("taking back the record of the build guest", err, true)
	}
	return s.Book.Amend(ctx, recipe.Name, func(kept Record, _ bool) ([]byte, error) {
		kept.Fetched, kept.System = s.Clock().UTC().Format(time.RFC3339), string(made.System)
		return Written(kept)
	})
}

// invariant: the record is written before the guest is fetched, its time empty until the fetch ends, so no guest of
// the engine's fetching is ever left without one; a fetch that fails takes its guest back, then its record. An image
// held at another source is deleted first, only once its guest is stopped. A guest of that name made by hand, with no
// record, is never deleted for it: the fetch is refused as the name taken.
func (s Images) Fetch(ctx context.Context, image domain.Known) error {
	if err := s.free(ctx, image.Name); err != nil {
		return err
	}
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

func (Released) Built(context.Context) (map[string]domain.Held, error) {
	return nil, contract.Released.Of("the images of this Mac")
}

func (Released) Recorded(_ context.Context, name string) (domain.Held, bool, error) {
	return domain.Held{}, false, contract.Released.Of(name)
}

func (Released) Build(_ context.Context, recipe domain.Recipe) error {
	return contract.Released.Of(recipe.Name)
}
