package domain_test

import (
	"testing"

	"spwn.sh/extensions/storage/internal/domain"
)

const printed = "Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 9728000   757760      93% /\n"

func TestADiskIsReadFromWhatDfPrints(t *testing.T) {
	disk, err := domain.Read(printed)
	if err != nil || disk != (domain.Disk{Used: 9500, Free: 740}) {
		t.Errorf("got %+v, %v", disk, err)
	}
	if _, err := domain.Read("df: not found\n"); err == nil {
		t.Error("a disk that says nothing was read")
	}
}

func TestADiskIsNearlyFullUnderThePercentageFree(t *testing.T) {
	if !(domain.Disk{Used: 9500, Free: 740}).NearlyFull(10) {
		t.Error("740 free of 10240 is not nearly full at 10")
	}
	if (domain.Disk{Used: 9500, Free: 740}).NearlyFull(5) {
		t.Error("740 free of 10240 is nearly full at 5")
	}
	if (domain.Disk{Used: 5000, Free: 5000}).NearlyFull(10) {
		t.Error("half free is nearly full")
	}
}

func TestAFileThatTakesAnySpaceCountsForAMegabyte(t *testing.T) {
	for bytes, want := range map[int64]int{0: 0, 1: 1, 1024 * 1024: 1, 1024*1024 + 1: 2} {
		if got := domain.Megabytes(bytes); got != want {
			t.Errorf("%d bytes: got %d, want %d", bytes, got, want)
		}
	}
}
