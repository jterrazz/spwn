package netstat

import (
	"fmt"

	"spwn.sh/specs/systems/program"
)

// value: `netstat -ib`, a Mac's interfaces with the bytes each moved since the Mac started, as far as a case has said
// it: the loopback, then one interface whose bytes received are what the state reports received, each with its row of
// the link and its row of an address. Every other count is a constant the state does not hold. A kernel that is not a
// Mac's is unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "netstat",
		Claims:  []program.Claim{{Shape: "-ib", Answer: interfaces}},
	}
}

func interfaces(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Hardware.Kernel != "Darwin" {
		return program.Answer{Unproven: true}, state
	}
	received := state.Hardware.Received
	return program.Answer{Stdout: "Name       Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll\n" +
		"lo0        16384 <Link#1>                          4000     0     512000     4000     0     512000     0\n" +
		"lo0        16384 127           localhost           4000     -     512000     4000     -     512000     -\n" +
		fmt.Sprintf("en0        1500  <Link#11>   3c:22:fb:00:00:01   900000     0 %10d   300000     0   41943040     0\n", received) +
		fmt.Sprintf("en0        1500  192.168.1     192.168.1.20      900000     - %10d   300000     -   41943040     -\n", received)}, state
}
