package contract

import "context"

type presented struct{}

type admitted struct{}

// invariant: the key a far call is asked with is set by the transport that read it, never by a document the caller
// sent: the link proves the peer holds the key, then hands the call this context.
func Presenting(ctx context.Context, line string) context.Context {
	return context.WithValue(ctx, presented{}, line)
}

func PresentedBy(ctx context.Context) (string, bool) {
	line, ok := ctx.Value(presented{}).(string)
	return line, ok
}

// value: the device a far call was admitted for, by the name this Mac gave it, as the call that answers reads it.
func Admitting(ctx context.Context, device Row) context.Context {
	return context.WithValue(ctx, admitted{}, device)
}

func AdmittedFor(ctx context.Context) (Row, bool) {
	device, ok := ctx.Value(admitted{}).(Row)
	return device, ok
}
