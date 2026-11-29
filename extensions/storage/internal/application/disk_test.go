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

// invariant: the use case is proved with the fake in the place of the host: what the host keeps is counted in whole
// megabytes, and a place that cannot be read fails the reading in the extension's own words.
func TestUsageCountsWhatTheHostKeeps(t *testing.T) {
	dev := extensiontest.NewMachine("dev", extension.Extension{}).Answer(half, 0, "df", "-Pk", "/")
	usage, err := application.Disk{Images: fake.Images{Sizes: []int{3 * 1024 * 1024, 1}}}.Usage(context.Background(), dev, contract.NoInput{})
	if err != nil || usage != (contract.Usage{Machine: "dev", Used: 5120, Free: 5120, Images: 4}) {
		t.Errorf("got %+v, %v", usage, err)
	}
	_, err = application.Disk{Images: fake.Images{Broken: true}}.Usage(context.Background(), dev, contract.NoInput{})
	if err == nil || err.Error() != "storage.unreadable: the images: the folder of images is closed" {
		t.Errorf("a place that cannot be read: got %v", err)
	}
}
