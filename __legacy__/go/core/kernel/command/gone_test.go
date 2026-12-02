package command_test

import (
	"bufio"
	"context"
	"testing"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
)

// invariant: a watch ends when the one who asked it goes: its connection closed, the context it answers in ends, and
// the engine holds nothing for a reader that is no longer there.
func TestAWatchEndsWhenItsReaderGoes(t *testing.T) {
	ended := make(chan struct{})
	watch := call.BindWatch(call.Declaration[struct{}, greeting]{Name: "specimen.listen", Summary: "Listen until asked to stop.", Example: "specimen listen"}, func(ctx context.Context, _ struct{}, each func(greeting)) error {
		each(greeting{Text: "listening"})
		<-ctx.Done()
		close(ended)
		return nil
	})
	here, there := pipe()
	served := make(chan error, 1)
	go func() {
		served <- command.Serve(context.Background(), there, []call.Handler{watch})
		_ = there.Close()
	}()
	if _, err := here.Write([]byte(`{"call":"specimen.listen"}` + "\n")); err != nil {
		t.Fatal(err)
	}
	if line, err := bufio.NewReader(here).ReadString('\n'); err != nil || line != `{"each":{"text":"listening","heard":null}}`+"\n" {
		t.Fatalf("read %q, %v, want the first document", line, err)
	}
	_ = here.Close()
	<-ended
	<-served
}
