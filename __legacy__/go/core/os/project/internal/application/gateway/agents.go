package gateway

import (
	"context"

	"spwn.sh/core/os/project/contract"
)

// value: the Agent space as the program hands it to the project, which knows no file of an agent: the agents of the
// project in a folder, each with its prompt; its own creation of an agent in a new project's folder, in a harness; and
// the paths that creation writes, below the folder Spwn runs in. A folder is below the folder Spwn runs in, `.` for
// that folder itself.
type Agents interface {
	Agents(ctx context.Context, folder string) (contract.Kept, error)
	Start(ctx context.Context, folder, name, harness string) error
	Starting(folder, name string) []string
}
