import AppKit
import ObjectiveC

// invariant: every quit macOS asks of the app, Cmd-Q, the Dock's Quit and the app menu's Quit, asks first as the menu
// invariant: bar's Quit Spwn does (plan amendment 162; LA-L4 finding 4): the app's delegate answers each one Cancel and
// invariant: hands it to the process's own quit, which asks the engine what runs and quits only when nothing does or the
// invariant: owner said so. The process's own exit stops the run loop and is never asked here. `heard` is the Apple
// invariant: event the quit came with: one macOS sends for a logout, a restart or a shutdown is answered Quit now and
// invariant: handed nothing, so Spwn never cancels one (LA-L4 read finding 2); the engine's operations end with the
// invariant: Mac and are told interrupted.
public enum Quitting {
    /// The four characters of an Apple event code, as the Apple Event Manager reads them.
    public static func code(_ four: String) -> FourCharCode {
        four.utf8.reduce(0) { ($0 << 8) | FourCharCode($1) }
    }

    // value: keyAEQuitReason, and the reasons macOS gives for a logout, a restart and a shutdown, asked and confirmed:
    // value: kAELogOut, kAEReallyLogOut, kAEShowRestartDialog, kAERestart, kAEShowShutdownDialog, kAEShutDown.
    static let reason = code("why?")
    static let system: Set<FourCharCode> = Set(["logo", "rlgo", "rrst", "rest", "rsdn", "shut"].map(code))

    /// Whether a quit came from macOS for a logout, a restart or a shutdown, by the reason its Apple event gives.
    public static func bySystem(_ event: NSAppleEventDescriptor?) -> Bool {
        guard let event else { return false }
        let given = event.attributeDescriptor(forKeyword: reason) ?? event.paramDescriptor(forKeyword: reason)
        guard let given else { return false }
        return system.contains(given.enumCodeValue) || system.contains(given.typeCodeValue)
    }

    @discardableResult
    public static func ask(
        on delegate: AnyClass,
        heard: @escaping () -> NSAppleEventDescriptor? = { NSAppleEventManager.shared().currentAppleEvent },
        _ asked: @escaping () -> Void
    ) -> Bool {
        let selector = #selector(NSApplicationDelegate.applicationShouldTerminate(_:))
        let answer: @convention(block) (AnyObject, NSApplication) -> UInt = { _, _ in
            if bySystem(heard()) {
                return NSApplication.TerminateReply.terminateNow.rawValue
            }
            asked()
            return NSApplication.TerminateReply.terminateCancel.rawValue
        }
        let implementation = imp_implementationWithBlock(answer)
        if class_addMethod(delegate, selector, implementation, "Q@:@") {
            return true
        }
        guard let method = class_getInstanceMethod(delegate, selector) else { return false }
        method_setImplementation(method, implementation)
        return true
    }
}
