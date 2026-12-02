package specs_test

import (
	"context"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/extensions/storage/internal/application"
	"spwn.sh/extensions/storage/specs/fake"
	"spwn.sh/specs/systems"
)

var configured = extension.Extension{Name: "storage", Configuration: extension.Configured[contract.Configuration]("How storage runs on this host.")}

// invariant: the use case is proved with the fake in the place of the host: it asks for the folder its configuration
// names, counts what is kept in whole megabytes, and fails the reading in its own words when the place is closed.
func TestUsageCountsWhatTheConfiguredFolderKeeps(t *testing.T) {
	ctx := context.Background()
	images := fake.Images{Folders: map[string][]int{".spwn/images": {3 * 1024 * 1024, 1}, "/elsewhere": {1}}}
	dev := extensiontest.NewMachine("dev", configured).On(systems.Ubuntu())
	usage, err := application.Disk{Images: images, Bound: time.Minute}.Usage(ctx, dev, contract.NoInput{})
	if err != nil || usage.Machine != "dev" || usage.Used != 4748 || usage.Free != 24839 || usage.Images != 4 {
		t.Errorf("the default folder: got %+v, %v", usage, err)
	}
	usage, err = application.Disk{Images: images, Bound: time.Minute}.Usage(ctx, dev.Configure("images", "/elsewhere"), contract.NoInput{})
	if err != nil || usage.Images != 1 {
		t.Errorf("a configured folder: got %+v, %v", usage, err)
	}
	_, err = application.Disk{Images: fake.Images{Broken: true}, Bound: time.Minute}.Usage(ctx, dev, contract.NoInput{})
	if err == nil || err.Error() != "storage.unreadable: the images: the folder of images is closed" {
		t.Errorf("a place that cannot be read: got %v", err)
	}
}
