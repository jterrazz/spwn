package specs_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/image"
	"spwn.sh/core/machine/image/contract"
	"spwn.sh/core/machine/image/internal/application"
	"spwn.sh/core/machine/image/internal/domain"
	"spwn.sh/core/machine/image/internal/infrastructure/own"
)

const (
	pinned = "ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd"
	older  = "ghcr.io/cirruslabs/macos-tahoe-base@sha256:1111111111111111111111111111111111111111111111111111111111111111"
)

var fetched = time.Date(2026, 11, 30, 9, 0, 0, 0, time.UTC)

// value: the images of this build over a fake hypervisor whose registry holds the pinned macOS image and an older one,
// and a memory that keeps the records of the images fetched.
func images(technology *hypervisorfake.Technology, shelf *record.Process) application.Images {
	technology.Registry(pinned, guests.MacOS).Registry(older, guests.MacOS)
	opened := hypervisorfake.Hypervisor{Technology: technology}
	return application.Images{Known: domain.Fetched, Store: own.Images{
		Open:   func(context.Context) (guests.Hypervisor, error) { return opened, nil },
		Book:   record.Open(own.Store, own.Document, shelf),
		Clock:  func() time.Time { return fetched },
		Builds: own.Builds{Held: holding()},
	}}
}

func code(err error) failure.Code {
	var known *failure.Error
	if errors.As(err, &known) {
		return known.Mode.Code
	}
	return ""
}

func asked(t *testing.T, technology *hypervisorfake.Technology, want ...string) {
	t.Helper()
	if got := technology.Asked(); !slices.Equal(got, want) {
		t.Fatalf("asked the hypervisor %q;\nwant %q", got, want)
	}
}

func state(t *testing.T, i application.Images) string {
	t.Helper()
	shown, err := i.Show(context.Background(), contract.ImageInput{Image: "macos"})
	if err != nil {
		t.Fatal(err)
	}
	return shown.State
}

// invariant: an image absent is fetched by the digest this build pins, then listed here with when it was fetched; an
// update of an image held at that digest fetches nothing again.
func TestAnImageIsFetchedByItsPinnedDigestOnceAndListedHere(t *testing.T) {
	technology, ctx := hypervisorfake.New(), context.Background()
	i := images(technology, record.InProcess())
	listed, err := i.List(ctx, contract.NoInput{})
	if err != nil || !slices.Equal(listed.Images, []contract.Image{{Name: "macos", System: "macos", Source: pinned, State: contract.Absent}}) {
		t.Fatalf("List = %v, %v; want macos absent", listed, err)
	}
	updated, err := i.Update(ctx, contract.UpdateInput{Image: "macos"})
	if err != nil || !slices.Equal(updated.Fetched, []string{"macos"}) {
		t.Fatalf("Update = %v, %v; want macos fetched", updated, err)
	}
	shown, err := i.Show(ctx, contract.ImageInput{Image: "macos"})
	if err != nil || shown != (contract.Image{Name: "macos", System: "macos", Source: pinned, State: contract.Here, Fetched: "2026-11-30T09:00:00Z"}) {
		t.Fatalf("Show = %v, %v; want macos here", shown, err)
	}
	again, err := i.Update(ctx, contract.UpdateInput{})
	if err != nil || len(again.Fetched) != 0 || !slices.Equal(again.Current, []string{"macos"}) {
		t.Fatalf("Update again = %v, %v; want macos current and nothing fetched", again, err)
	}
	asked(t, technology, "fetch macos "+pinned)
}

// invariant: an image held at another digest is older, and an update replaces it, stopped, by the pinned one.
func TestAnImageHeldAtAnotherDigestIsOlderAndReplacedByThePinnedOne(t *testing.T) {
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	i := images(technology, shelf)
	if _, err := (hypervisorfake.Hypervisor{Technology: technology}).Fetch(ctx, "macos", older); err != nil {
		t.Fatal(err)
	}
	document, _ := own.Written(own.Record{Name: "macos", Source: older, Fetched: "2026-10-01T09:00:00Z"})
	shelf.Plant(own.Store.Name, "macos", document)
	if got := state(t, i); got != contract.Older {
		t.Fatalf("an image of another digest is %s; want %s", got, contract.Older)
	}
	if _, err := i.Update(ctx, contract.UpdateInput{}); err != nil {
		t.Fatal(err)
	}
	if got := state(t, i); got != contract.Here {
		t.Fatalf("after the update it is %s; want %s", got, contract.Here)
	}
	asked(t, technology, "fetch macos "+older, "delete macos", "fetch macos "+pinned)
}

// invariant: an image deleted leaves no guest and no record: it is absent, and its name is free to fetch again.
func TestADeletedImageLeavesNoEntry(t *testing.T) {
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	i := images(technology, shelf)
	if _, err := i.Update(ctx, contract.UpdateInput{Image: "macos"}); err != nil {
		t.Fatal(err)
	}
	if deleted, err := i.Delete(ctx, contract.ImageInput{Image: "macos"}); err != nil || deleted.Name != "macos" {
		t.Fatalf("Delete = %v, %v", deleted, err)
	}
	if left, _ := technology.Guests(ctx); len(left) != 0 {
		t.Fatalf("the hypervisor still holds %v", left)
	}
	if _, found, err := record.Open(own.Store, own.Document, shelf).Get(ctx, "macos"); found || err != nil {
		t.Fatalf("the record of the deleted image stands (%v)", err)
	}
	if _, err := i.Delete(ctx, contract.ImageInput{Image: "macos"}); code(err) != contract.NoImage.Code {
		t.Fatalf("a delete of an image this Mac does not hold = %v; want %s", err, contract.NoImage.Code)
	}
}

// invariant: an image whose guest runs is neither deleted nor fetched over, and is left running.
func TestAnImageWhoseGuestRunsIsNeverDeletedNorReplaced(t *testing.T) {
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	i := images(technology, shelf)
	if _, err := (hypervisorfake.Hypervisor{Technology: technology}).Fetch(ctx, "macos", older); err != nil {
		t.Fatal(err)
	}
	document, _ := own.Written(own.Record{Name: "macos", Source: older, Fetched: "2026-10-01T09:00:00Z"})
	shelf.Plant(own.Store.Name, "macos", document)
	if err := (hypervisorfake.Hypervisor{Technology: technology}).Start(ctx, "macos", guests.Behind, nil, nil); err != nil {
		t.Fatal(err)
	}
	if _, err := i.Delete(ctx, contract.ImageInput{Image: "macos"}); code(err) != contract.Running.Code {
		t.Fatalf("Delete of a running image = %v; want %s", err, contract.Running.Code)
	}
	if _, err := i.Update(ctx, contract.UpdateInput{}); code(err) != contract.Running.Code {
		t.Fatalf("Update of a running image = %v; want %s", err, contract.Running.Code)
	}
	if technology.Where("macos") != "behind" {
		t.Fatal("the running image was stopped")
	}
}

// invariant: a guest of the image's name with no record of the engine's fetching was made by hand: an update is
// refused, and the guest is never deleted nor fetched over.
func TestAGuestMadeByHandUnderAnImagesNameIsNeverTaken(t *testing.T) {
	technology := hypervisorfake.New(guests.Guest{Name: "macos", Disk: 80})
	i := images(technology, record.InProcess())
	if got := state(t, i); got != contract.Absent {
		t.Fatalf("a guest made by hand reads %s; want %s", got, contract.Absent)
	}
	if _, err := i.Update(context.Background(), contract.UpdateInput{Image: "macos"}); code(err) != contract.HostFailed.Code {
		t.Fatalf("Update over a guest made by hand = %v; want %s", err, contract.HostFailed.Code)
	}
	if _, err := i.Delete(context.Background(), contract.ImageInput{Image: "macos"}); code(err) != contract.NoImage.Code {
		t.Fatalf("Delete of a guest made by hand = %v; want %s", err, contract.NoImage.Code)
	}
	asked(t, technology)
}

// invariant: an image this build does not know is refused before anything is fetched.
func TestAnImageThisBuildDoesNotKnowIsRefusedBeforeAnyFetch(t *testing.T) {
	technology := hypervisorfake.New()
	i := images(technology, record.InProcess())
	if _, err := i.Update(context.Background(), contract.UpdateInput{Image: "ubuntu"}); code(err) != contract.NoImage.Code {
		t.Fatalf("Update naming an unknown image = %v; want %s", err, contract.NoImage.Code)
	}
	asked(t, technology)
}

// invariant: an image is never fetched again under a name the released Spwn runs a machine of: the update is refused,
// naming the released Spwn, before the image held at another digest is deleted, and it stays with its record.
func TestNoImageIsFetchedUnderANameTheReleasedSpwnRuns(t *testing.T) {
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	i := images(technology, shelf)
	store := i.Store.(own.Images)
	store.Builds.Held = func(_ context.Context, name string) (string, error) {
		if name == "macos" {
			return "the released Spwn runs a machine of that name on this Mac", nil
		}
		return "", nil
	}
	i.Store = store
	if _, err := (hypervisorfake.Hypervisor{Technology: technology}).Fetch(ctx, "macos", older); err != nil {
		t.Fatal(err)
	}
	document, _ := own.Written(own.Record{Name: "macos", Source: older, Fetched: "2026-10-01T09:00:00Z"})
	shelf.Plant(own.Store.Name, "macos", document)
	_, err := i.Update(ctx, contract.UpdateInput{Image: "macos"})
	if code(err) != contract.Released.Code || !strings.Contains(err.Error(), "the released Spwn runs a machine of that name") {
		t.Fatalf("Update while the released Spwn runs macos = %v; want %s naming it", err, contract.Released.Code)
	}
	asked(t, technology, "fetch macos "+older)
	if _, found, _ := record.Open(own.Store, own.Document, shelf).Get(ctx, "macos"); !found {
		t.Fatal("the image held before lost its record")
	}
}

// invariant: images handed no way to read what the released Spwn holds fetch and build nothing: every such act is
// refused, `image.host-failed`, before anything is deleted or fetched.
func TestImagesHandedNoHolderFetchNothing(t *testing.T) {
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	i := images(technology, shelf)
	store := i.Store.(own.Images)
	store.Builds.Held = nil
	i.Store = store
	if _, err := i.Update(ctx, contract.UpdateInput{Image: "macos"}); code(err) != contract.HostFailed.Code || !strings.Contains(err.Error(), "the released Spwn") {
		t.Fatalf("Update with no holder = %v; want %s naming the released Spwn", err, contract.HostFailed.Code)
	}
	asked(t, technology)
}

// invariant: a fetch that fails leaves neither a guest nor a record.
func TestAFetchThatFailsLeavesNoEntry(t *testing.T) {
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	opened := hypervisorfake.Hypervisor{Technology: technology}
	i := application.Images{Known: []domain.Known{{Name: "macos", System: "macos", Source: older[:len(older)-1] + "2"}}, Store: own.Images{
		Open:   func(context.Context) (guests.Hypervisor, error) { return opened, nil },
		Book:   record.Open(own.Store, own.Document, shelf),
		Clock:  func() time.Time { return fetched },
		Builds: own.Builds{Held: holding()},
	}}
	if _, err := i.Update(ctx, contract.UpdateInput{Image: "macos"}); code(err) != contract.HostFailed.Code {
		t.Fatalf("Update of an image no registry holds = %v; want %s", err, contract.HostFailed.Code)
	}
	if _, found, _ := record.Open(own.Store, own.Document, shelf).Get(ctx, "macos"); found {
		t.Fatal("a fetch that failed left its record")
	}
	if left, _ := technology.Guests(ctx); len(left) != 0 {
		t.Fatalf("a fetch that failed left %v", left)
	}
}

// invariant: while the released Spwn keeps the images of this Mac, every call is refused and nothing is read.
func TestTheReleasedImagesAreRefusedHere(t *testing.T) {
	i := application.Images{Known: domain.Fetched, Store: own.Released{}}
	ctx := context.Background()
	_, listed := i.List(ctx, contract.NoInput{})
	_, updated := i.Update(ctx, contract.UpdateInput{})
	_, deleted := i.Delete(ctx, contract.ImageInput{Image: "macos"})
	for call, err := range map[string]error{"list": listed, "update": updated, "delete": deleted} {
		if code(err) != contract.Released.Code {
			t.Errorf("%s = %v; want %s", call, err, contract.Released.Code)
		}
	}
}

// invariant: a machine made from the fetched macOS image is locked down before it reaches the network; an image
// this build does not know declares no lockdown.
func TestTheFetchedMacOSImageDeclaresItsLockdown(t *testing.T) {
	locks := image.Locks(record.InProcess())
	mac, macErr := locks(context.Background(), "macos")
	ubuntu, ubuntuErr := locks(context.Background(), "ubuntu")
	if !mac || ubuntu || macErr != nil || ubuntuErr != nil {
		t.Fatalf("Locks(macos) = %v, %v, Locks(ubuntu) = %v, %v; want true, false", mac, macErr, ubuntu, ubuntuErr)
	}
}
