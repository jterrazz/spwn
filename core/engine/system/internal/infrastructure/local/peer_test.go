package local

import (
	"os"
	"syscall"
	"testing"
)

func TestThePeerOfALocalSocketIsTheUserItRunsAs(t *testing.T) {
	pair, err := syscall.Socketpair(syscall.AF_UNIX, syscall.SOCK_STREAM, 0)
	if err != nil {
		t.Fatal(err)
	}
	one, other := os.NewFile(uintptr(pair[0]), "one"), os.NewFile(uintptr(pair[1]), "other")
	defer one.Close()
	defer other.Close()
	raw, err := one.SyscallConn()
	if err != nil {
		t.Fatal(err)
	}
	uid, err := Peer(raw)
	if err != nil || uid != os.Getuid() {
		t.Fatalf("the peer runs as %d (%v); want %d", uid, err, os.Getuid())
	}
}
