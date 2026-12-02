package ss

import (
	"fmt"
	"strconv"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: `ss -Hltn`, on Ubuntu, the TCP sockets of the machine that listen, one line each and no head: its state, its
// two queues, the address and port it listens at, an IPv6 address in brackets, and the peer it waits for, any port of
// its family. The queues are constants the state does not hold, and the padding of the columns is a HYPOTHESIS of
// 2026-11-30, settled by the first real run that starts a listener: a reader splits a line on its blanks. A case
// starts a listener by `listening`. A kernel that is not Linux is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "ss",
		Claims:  []program.Claim{{Shape: "-Hltn", Answer: listeners}},
		Serves:  map[string]program.Process{"listening": program.Listen},
	}
}

func listeners(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Hardware.Kernel != "Linux" {
		return program.Answer{Unproven: true}, state
	}
	said := ""
	for _, listener := range state.Listeners() {
		local, peer := listener.Address+":"+strconv.Itoa(int(listener.Port)), "0.0.0.0:*"
		if strings.Contains(listener.Address, ":") {
			local, peer = "["+listener.Address+"]:"+strconv.Itoa(int(listener.Port)), "[::]:*"
		}
		said += fmt.Sprintf("LISTEN 0      4096   %-27s %s\n", local, peer)
	}
	return program.Answer{Stdout: said}, state
}
