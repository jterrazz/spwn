package domain

import (
	"bytes"
	"encoding/hex"
	"errors"
	"regexp"
	"strings"
)

// value: a paired Mac as the link knows it: its address on the local network, which its pre-boot sshd answers at,
// and its hardware address, which a Wake-on-LAN packet names; either empty when the link knows none.
type Paired struct {
	Address, Hardware string
}

// value: an address ssh dials as a host and never reads as an option: a name or an IPv4 address, of letters, digits,
// dots and dashes, that does not start with a dash; or an IPv6 address, of hexadecimal digits and colons.
var host = regexp.MustCompile(`^([A-Za-z0-9][A-Za-z0-9.-]*|[0-9A-Fa-f]*:[0-9A-Fa-f:]*)$`)

// value: whether ssh reads the address as a host to dial and nothing else.
func Addressed(address string) bool {
	return host.MatchString(address)
}

// invariant: a Wake-on-LAN packet is six bytes 0xFF, then the Mac's hardware address of six bytes sixteen times; a
// hardware address that is not six bytes, each two hexadecimal digits apart by colons or dashes, is refused before
// anything is sent.
func Packet(hardware string) ([]byte, error) {
	parts := strings.FieldsFunc(hardware, func(r rune) bool { return r == ':' || r == '-' })
	address := make([]byte, 0, 6)
	for _, part := range parts {
		b, err := hex.DecodeString(part)
		if err != nil || len(part) != 2 {
			return nil, errors.New("the hardware address is no address of six bytes")
		}
		address = append(address, b...)
	}
	if len(address) != 6 || len(hardware) != 17 {
		return nil, errors.New("the hardware address is no address of six bytes")
	}
	return append(bytes.Repeat([]byte{0xFF}, 6), bytes.Repeat(address, 16)...), nil
}
