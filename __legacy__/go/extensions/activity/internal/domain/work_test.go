package domain_test

import (
	"strings"
	"testing"

	"spwn.sh/extensions/activity/internal/domain"
	"spwn.sh/specs/systems"
)

// value: what a program prints on a fresh machine of the system, as its model answers it.
func said(t *testing.T, system systems.System, argv string) string {
	t.Helper()
	answer, err := system.Boot(nil).Run(strings.Fields(argv), "")
	if err != nil || answer.Exit != 0 {
		t.Fatalf("%s on %s: %+v, %v", argv, system.Name, answer, err)
	}
	return answer.Stdout
}

func TestTheLoadIsTheFirstAverageBareOrBetweenBraces(t *testing.T) {
	for _, c := range []struct {
		system systems.System
		argv   string
		load   float64
	}{
		{systems.Ubuntu(), "cat /proc/loadavg", 0.52},
		{systems.MacOS(), "sysctl -n vm.loadavg", 1.62},
	} {
		if load, err := domain.Load(said(t, c.system, c.argv)); err != nil || load != c.load {
			t.Errorf("%s: got %v, %v", c.argv, load, err)
		}
	}
	for _, refused := range []string{"", "busy", "-1.00 0.00 0.00", "{ }"} {
		if _, err := domain.Load(refused); err == nil {
			t.Errorf("%q was read as a load", refused)
		}
	}
}

func TestTheProcessorsAreOneWholeNumberOfAtLeastOne(t *testing.T) {
	if count, err := domain.Processors(said(t, systems.Ubuntu(), "nproc")); err != nil || count != 2 {
		t.Errorf("nproc: got %d, %v", count, err)
	}
	if count, err := domain.Processors(said(t, systems.MacOS(), "sysctl -n hw.ncpu")); err != nil || count != 8 {
		t.Errorf("hw.ncpu: got %d, %v", count, err)
	}
	for _, refused := range []string{"", "0", "two"} {
		if _, err := domain.Processors(refused); err == nil {
			t.Errorf("%q was read as processors", refused)
		}
	}
}

func TestBusyIsTheShareOfTheProcessorsTheLoadKeeps(t *testing.T) {
	for _, c := range []struct {
		load       float64
		processors int
		busy       int
	}{{1, 2, 50}, {6.01, 4, 150}, {0, 8, 0}, {0.52, 2, 26}} {
		if busy := domain.Busy(c.load, c.processors); busy != c.busy {
			t.Errorf("a load of %v on %d processors: got %d, want %d", c.load, c.processors, busy, c.busy)
		}
	}
}

func TestTheMemoryOfLinuxIsAllOfItLessWhatTheSystemCouldHand(t *testing.T) {
	size, err := domain.Meminfo(said(t, systems.Ubuntu(), "cat /proc/meminfo"))
	if want := (domain.Size{Used: (4021804 - 3145728) * 1024, Total: 4021804 * 1024}); err != nil || size != want {
		t.Errorf("got %+v, %v, want %+v", size, err, want)
	}
	for _, refused := range []string{"", "MemTotal: 0 kB\nMemAvailable: 0 kB\n", "MemTotal: 10 kB\n", "MemTotal: 10 kB\nMemAvailable: 20 kB\n"} {
		if _, err := domain.Meminfo(refused); err == nil {
			t.Errorf("%q was read as a memory", refused)
		}
	}
}

func TestTheMemoryOfAMacIsAllOfItLessThePagesItCouldHand(t *testing.T) {
	mac := systems.MacOS()
	size, err := domain.Paged(said(t, mac, "sysctl -n "+strings.Join(domain.MacMemory, " ")))
	memory := mac.Ground.Hardware.Memory
	if want := (domain.Size{Used: memory.Total - memory.Available, Total: memory.Total}); err != nil || size != want {
		t.Errorf("got %+v, %v, want %+v", size, err, want)
	}
	if size, err := domain.Paged("100\n10\n1\n2\n3\n4\n"); err != nil || size != (domain.Size{Used: 0, Total: 100}) {
		t.Errorf("every page it could hand, free, speculative, backed by a file and purgeable: got %+v, %v", size, err)
	}
	for _, refused := range []string{"", "100\n10\n1\n2\n3\n", "0\n10\n0\n0\n0\n0\n", "100\n0\n1\n0\n0\n0\n", "100\n10\n11\n0\n0\n0\n", "100\n10\n-1\n0\n0\n0\n"} {
		if _, err := domain.Paged(refused); err == nil {
			t.Errorf("%q was read as a memory", refused)
		}
	}
}

func TestTheDiskIsTheSizeAndTheUseOfTheLastLine(t *testing.T) {
	for _, system := range systems.All() {
		size, err := domain.Disk(said(t, system, "df -Pk /"))
		if want := (domain.Size{Used: 4862140 * 1024, Total: 30298176 * 1024}); err != nil || size != want {
			t.Errorf("%s: got %+v, %v, want %+v", system.Name, size, err, want)
		}
	}
	for _, refused := range []string{"", "/dev/root 10 5 5 50% /", "Filesystem\n/dev/root 0 0 0 0% /", "Filesystem\n/dev/root 10 20 0 100% /"} {
		if _, err := domain.Disk(refused); err == nil {
			t.Errorf("%q was read as a disk", refused)
		}
	}
}

func TestASampleIsDueOnceTheLastIsOldEnough(t *testing.T) {
	if domain.Due(100, 159, 60) || !domain.Due(100, 160, 60) || !domain.Due(0, 1000, 60) {
		t.Error("a sample is due from the sixtieth second after the last, and not before")
	}
}

func TestASpanCountsBackFromTheNewestSample(t *testing.T) {
	if !domain.Within(1000, 1000, 360) || !domain.Within(641, 1000, 360) || domain.Within(640, 1000, 360) {
		t.Error("six minutes back from the newest holds what is younger than six minutes, the newest included")
	}
}

func TestTheSummaryIsThePeakAndTheMeanAndNothingWithoutASample(t *testing.T) {
	if peak, mean, read := domain.Summary([]int{20, 90, 41}); !read || peak != 90 || mean != 50 {
		t.Errorf("got %d, %d, %v", peak, mean, read)
	}
	if _, _, read := domain.Summary(nil); read {
		t.Error("with no sample, a peak and a mean were said")
	}
}

func TestOverloadedIsThreeSamplesReadInARowOverTheLimit(t *testing.T) {
	at := func(percent int) *int { return &percent }
	for _, c := range []struct {
		busy       []*int
		overloaded bool
	}{
		{[]*int{at(95), at(96), at(97)}, true},
		{[]*int{at(10), at(95), at(96), at(97)}, true},
		{[]*int{at(95), at(96), at(90)}, false},
		{[]*int{at(95), at(20), at(97), at(98)}, false},
		{[]*int{at(95), at(96)}, false},
		{[]*int{at(95), nil, at(97), at(98)}, false},
		{[]*int{at(95), at(96), nil}, false},
	} {
		if domain.Overloaded(c.busy, 90) != c.overloaded {
			t.Errorf("%v over 90: want %v", c.busy, c.overloaded)
		}
	}
}

// invariant: a kernel is told by its name alone, and a name no meter reads is not read.
func TestAKernelIsToldByTheNameUnameSays(t *testing.T) {
	for said, want := range map[string]domain.System{"Linux\n": domain.Linux, "Darwin\n": domain.MacOS} {
		if got, err := domain.Kernel(said); err != nil || got != want {
			t.Errorf("%q: got %q, %v", said, got, err)
		}
	}
	if _, err := domain.Kernel("FreeBSD\n"); err == nil {
		t.Error("a kernel no meter reads was read")
	}
}

// invariant: what the disks wrote is the sum over the disks alone: a loop device, a device the mapper makes and a
// partition counted again in its disk are left out.
func TestWhatTheDisksOfLinuxWroteIsCountedOncePerDisk(t *testing.T) {
	said := "   7       0 loop0 1 0 1 1 1 0 999 1 0 1 1 0 0 0 0 0 0\n" +
		"   8       0 sda 1 0 1 1 1 0 4 1 0 1 1 0 0 0 0 0 0\n" +
		"   8       1 sda1 1 0 1 1 1 0 4 1 0 1 1 0 0 0 0 0 0\n" +
		" 259       0 nvme0n1 1 0 1 1 1 0 2 1 0 1 1 0 0 0 0 0 0\n" +
		" 259       1 nvme0n1p1 1 0 1 1 1 0 2 1 0 1 1 0 0 0 0 0 0\n" +
		" 252       0 dm-0 1 0 1 1 1 0 6 1 0 1 1 0 0 0 0 0 0\n"
	if got, err := domain.Diskstats(said); err != nil || got != 6*512 {
		t.Errorf("got %d, %v", got, err)
	}
	for _, torn := range []string{"", "   8       0 sda 1 0 1", "   8       0 sda 1 0 1 1 1 0 many 1 0 1 1"} {
		if _, err := domain.Diskstats(torn); err == nil {
			t.Errorf("%q was read", torn)
		}
	}
}

// invariant: what the network of Linux received is the sum over its interfaces but the loopback.
func TestWhatTheNetworkOfLinuxReceivedLeavesTheLoopbackOut(t *testing.T) {
	said := "Inter-|   Receive\n face |bytes    packets\n    lo:  9999 1 0\n  eth0:100 1 0\n  wlan0: 23 1 0\n"
	if got, err := domain.NetDev(said); err != nil || got != 123 {
		t.Errorf("got %d, %v", got, err)
	}
	for _, torn := range []string{"Inter-|\n face |\n", "  eth0: many 1 0\n"} {
		if _, err := domain.NetDev(torn); err == nil {
			t.Errorf("%q was read", torn)
		}
	}
}

// invariant: what the network of a Mac received is the sum of the rows of its links but the loopback's: the rows of
// an address repeat it and are not counted, and a link with no address is read by the same column from the end.
func TestWhatTheNetworkOfAMacReceivedIsReadFromItsLinks(t *testing.T) {
	said := "Name  Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll\n" +
		"lo0   16384 <Link#1>                          4000     0     512000     4000     0     512000     0\n" +
		"en0   1500  <Link#11>   3c:22:fb:00:00:01   900000     0        100   300000     0   41943040     0\n" +
		"en0   1500  192.168.1     192.168.1.20      900000     -        100   300000     -   41943040     -\n" +
		"utun0 1380  <Link#20>                            5     0         23        5     0         10     0\n"
	if got, err := domain.Netstat(said); err != nil || got != 123 {
		t.Errorf("got %d, %v", got, err)
	}
	if _, err := domain.Netstat("Name  Mtu   Network\n"); err == nil {
		t.Error("a table with no link was read")
	}
}

// invariant: what the disks of a Mac wrote is the sum of the bytes each driver wrote.
func TestWhatTheDisksOfAMacWroteIsTheSumOfItsDrivers(t *testing.T) {
	said := `"Statistics" = {"Bytes (Write)"=100,"Bytes (Read)"=7}` + "\n" + `"Statistics" = {"Bytes (Read)"=7,"Bytes (Write)"=23}`
	if got, err := domain.Ioreg(said); err != nil || got != 123 {
		t.Errorf("got %d, %v", got, err)
	}
	for _, torn := range []string{"", `"Bytes (Write)"=`, `"Bytes (Write)"=x`} {
		if _, err := domain.Ioreg(torn); err == nil {
			t.Errorf("%q was read", torn)
		}
	}
}

// invariant: a rate is the count's move per second in megabytes to a tenth; no time between the two readings, or a
// count that went back after a restart, gives no rate, never a zero nor a negative one.
func TestARateIsTheMovePerSecondAndNoneWhenTheCountWentBack(t *testing.T) {
	if rate, moved := domain.Rate(0, 126_000_000, 60); !moved || rate != 2.1 {
		t.Errorf("got %v, %v", rate, moved)
	}
	if rate, moved := domain.Rate(5, 5, 60); !moved || rate != 0 {
		t.Errorf("a count that did not move: got %v, %v", rate, moved)
	}
	for _, c := range [][3]int64{{0, 100, 0}, {900, 100, 60}} {
		if rate, moved := domain.Rate(c[0], c[1], c[2]); moved {
			t.Errorf("%v: got the rate %v", c, rate)
		}
	}
}

// invariant: what each system's programs print of its kernel, its disks and its network reads back as its ground
// reports it.
func TestEachSystemSaysItsKernelAndWhatItMoved(t *testing.T) {
	for _, c := range []struct {
		system                    systems.System
		written, received         string
		readWritten, readReceived func(string) (int64, error)
	}{
		{systems.Ubuntu(), "cat /proc/diskstats", "cat /proc/net/dev", domain.Diskstats, domain.NetDev},
		{systems.MacOS(), "ioreg -r -c IOBlockStorageDriver -k Statistics", "netstat -ib", domain.Ioreg, domain.Netstat},
	} {
		h := c.system.Ground.Hardware
		if got, err := domain.Kernel(said(t, c.system, "uname -s")); err != nil || got != domain.Kernels[h.Kernel] {
			t.Errorf("%s: the kernel %q, %v", c.system.Name, got, err)
		}
		if got, err := c.readWritten(said(t, c.system, c.written)); err != nil || got != h.Written {
			t.Errorf("%s: wrote %d, %v, want %d", c.system.Name, got, err, h.Written)
		}
		if got, err := c.readReceived(said(t, c.system, c.received)); err != nil || got != h.Received {
			t.Errorf("%s: received %d, %v, want %d", c.system.Name, got, err, h.Received)
		}
	}
}
