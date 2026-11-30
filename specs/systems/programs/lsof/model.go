package lsof

import (
	"fmt"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: `lsof -nP -iTCP -sTCP:LISTEN -Fn`, on the Mac, the TCP sockets that listen, in fields: a line of the process,
// a line of the descriptor, then a line of the name, the address and port it listens at, `*` for every interface and
// an IPv6 address in brackets; nothing, exiting 1, when nothing listens, which no case says, since a case says the words
// of every refusal. Each listener is a process of its own, whose number and descriptor are constants the state does not
// hold. That a Mac prints those lines, exits 1 silent, and lists the sockets of the machine's user alone, is a
// HYPOTHESIS of 2026-11-30, settled by the first real run with `SYSTEM=macos`. A case starts a listener by `listening`.
// A kernel that is not a Mac's is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "lsof",
		Claims:  []program.Claim{{Shape: "-nP -iTCP -sTCP:LISTEN -Fn", Answer: listeners}},
		Serves:  map[string]program.Process{"listening": program.Listen},
	}
}

func listeners(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Hardware.Kernel != "Darwin" {
		return program.Answer{Unproven: true}, state
	}
	listening := state.Listeners()
	if len(listening) == 0 {
		return program.Answer{Exit: 1}, state
	}
	said := ""
	for at, listener := range listening {
		address := listener.Address
		switch {
		case address == "0.0.0.0" || address == "::":
			address = "*"
		case strings.Contains(address, ":"):
			address = "[" + address + "]"
		}
		said += fmt.Sprintf("p%d\nf%d\nn%s:%d\n", 400+at, 5, address, listener.Port)
	}
	return program.Answer{Stdout: said}, state
}
