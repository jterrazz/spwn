import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Ran, Runner } from '../../../../system/contract/local.ts';
import { absent, accepted, declined } from '../../application/gateway/gateway.ts';
import type { Answer, Presence } from '../../application/gateway/gateway.ts';

// value: the one `osascript` of macOS, by its absolute path, never one found on a PATH.
const osascript = '/usr/bin/osascript';

// value: what the sheet says, and only says, when the owner was recognised; osascript writes what `run` returns.
const recognised = 'recognised';

// value: the exits of the sheet that are an answer: the owner cancelled or failed (`userCancel` -2,
// `authenticationFailed` -1), or no owner can be asked here. osascript ends 1 on a script it could not run, which is
// neither.
const cancelled = 3;

// value: the sheet of this Mac, asked through LocalAuthentication with the policy of the device's owner (2): Touch ID,
// or the account's password where there is none. The reason is its first argument, never a word of the script.
const sheet = `ObjC.import('LocalAuthentication');
ObjC.import('Foundation');
ObjC.import('stdlib');
function run(argv) {
	var context = $.LAContext.alloc.init;
	if (!context.canEvaluatePolicyError(2, null)) { $.exit(4); }
	var answered = false, code = 4;
	context.evaluatePolicyLocalizedReasonReply(2, argv[0], function (accepted, error) {
		if (accepted) { code = 0; } else if (error && (error.code == -2 || error.code == -1)) { code = 3; }
		answered = true;
	});
	while (!answered) { $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.1)); }
	if (code != 0) { $.exit(code); }
	return '${recognised}';
}`;

function answerOf(ran: Ran): Answer {
    if (ran.exit === 0 && ran.output.replace(/\n$/u, '') === recognised) {
        return accepted;
    }
    return ran.exit === cancelled ? declined : absent;
}

// invariant: the owner is asked every time, and only the sheet that recognised him accepts, by its exit and its one
// word together: his refusal is declined, and a sheet that could not run, could not be shown or ended in any other way
// is no owner here.
export function sheetOf(runner: Runner): Presence {
    return {
        ask: async (context: Context, reason: string): Promise<Answer> => {
            try {
                return answerOf(
                    await runner.run(context, {
                        args: ['-l', 'JavaScript', '-e', sheet, reason],
                        env: [],
                        most: 64 * 1024,
                        program: osascript,
                    }),
                );
            } catch {
                return absent;
            }
        },
    };
}
