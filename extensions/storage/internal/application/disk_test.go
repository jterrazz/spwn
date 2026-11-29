package application_test

import (
	"context"
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/extensiontest"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/extensions/storage/internal/application"
	"spwn.sh/extensions/storage/internal/infrastructure/fake"
)

const half = "Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n"

var configured = extension.Extension{Name: "storage", Configuration: extension.Configured[contract.Configuration]("How storage runs on this host.")}

// invariant: the use case is proved with the fake in the place of the host: it asks for the folder its configuration
// names, counts what is kept in whole megabytes, and fails the reading in its own words when the place is closed.
func TestUsageCountsWhatTheConfiguredFolderKeeps(t *testing.T) {
	ctx := context.Background()
	images := fake.Images{Folders: map[string][]int{".spwn/images": {3 * 1024 * 1024, 1}, "/elsewhere": {1}}}
	dev := extensiontest.NewMachine("dev", configured).Answer(half, 0, "df", "-Pk", "/")
	usage, err := application.Disk{Images: images}.Usage(ctx, dev, contract.NoInput{})
	if err != nil || usage != (contract.Usage{Machine: "dev", Used: 5120, Free: 5120, Images: 4}) {
		t.Errorf("the default folder: got %+v, %v", usage, err)
	}
	usage, err = application.Disk{Images: images}.Usage(ctx, dev.Configure("images", "/elsewhere"), contract.NoInput{})
	if err != nil || usage.Images != 1 {
		t.Errorf("a configured folder: got %+v, %v", usage, err)
	}
	_, err = application.Disk{Images: fake.Images{Broken: true}}.Usage(ctx, dev, contract.NoInput{})
	if err == nil || err.Error() != "storage.unreadable: the images: the folder of images is closed" {
		t.Errorf("a place that cannot be read: got %v", err)
	}
}
