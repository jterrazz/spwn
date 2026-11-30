package domain

import (
	"bytes"
	"errors"
	"net"
	"regexp"
)

// value: a paired Mac as the link knows it: its address on the local network, which its pre-boot sshd answers at,
// and its hardware address, which a Wake-on-LAN packet names; either empty when the link knows none.
type Paired struct {
	Address, Hardware string
}

// value: an address ssh dials as a host and never reads as an option: an IP, or a name of letters, digits, dots and
// dashes that does not start with a dash.
var host = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9.-]*$`)

// value: whether ssh reads the address as a host to dial and nothing else.
func Addressed(address string) bool {
	return net.ParseIP(address) != nil || host.MatchString(address)
}

// invariant: a Wake-on-LAN packet is six bytes 0xFF, then the Mac's hardware address of six bytes sixteen times; a
// hardware address that is not six bytes is refused before anything is sent.
func Packet(hardware string) ([]byte, error) {
	address, err := net.ParseMAC(hardware)
	if err != nil || len(address) != 6 {
		return nil, errors.New("the hardware address is no address of six bytes")
	}
	return append(bytes.Repeat([]byte{0xFF}, 6), bytes.Repeat(address, 16)...), nil
}
