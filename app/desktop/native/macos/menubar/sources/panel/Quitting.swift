import AppKit
import ObjectiveC

// invariant: every quit macOS asks of the app, Cmd-Q, the Dock's Quit and the app menu's Quit, asks first as the menu
// invariant: bar's Quit Spwn does (plan amendment 162; LA-L4 finding 4): the app's delegate answers each one Cancel and
// invariant: hands it to the process's own quit, which asks the engine what runs and quits only when nothing does or the
// invariant: owner said so. The process's own exit stops the run loop and is never asked here. `heard` is the Apple
// invariant: event the quit came with.
public enum Quitting {
    /// The four characters of an Apple event code, as the Apple Event Manager reads them.
    public static func code(_ four: String) -> FourCharCode {
        four.utf8.reduce(0) { ($0 << 8) | FourCharCode($1) }
    }

    @discardableResult
    public static func ask(
        on delegate: AnyClass,
        heard: @escaping () -> NSAppleEventDescriptor? = { NSAppleEventManager.shared().currentAppleEvent },
        _ asked: @escaping () -> Void
    ) -> Bool {
        let selector = #selector(NSApplicationDelegate.applicationShouldTerminate(_:))
        let answer: @convention(block) (AnyObject, NSApplication) -> UInt = { _, _ in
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
