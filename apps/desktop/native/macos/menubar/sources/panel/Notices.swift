import Foundation
@preconcurrency import UserNotifications

// value: who hears a click on a notice: its kind and the machine it speaks of, empty where it named none.
public typealias Opening = @convention(c) (UnsafePointer<CChar>, UnsafePointer<CChar>) -> Void

// value: what lets a notice be shown while the app is in front, as it is when it is not, and hears the click on one.
final class Presenter: NSObject, UNUserNotificationCenterDelegate, @unchecked Sendable {
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        [.banner, .list]
    }

    // invariant: a click opens what the notice speaks of; one swept away or cleared opens nothing.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        guard let about = Notices.about(
            action: response.actionIdentifier, response.notification.request.content.userInfo
        ) else { return }
        await MainActor.run {
            about.kind.withCString { kind in
                about.machine.withCString { Notices.opening?(kind, $0) }
            }
        }
    }
}

final class Request: @unchecked Sendable {
    private let lock = NSLock()
    private var waiting = false
    private var generation = 0

    func begin() -> Bool {
        lock.withLock {
            guard !waiting else { return false }
            waiting = true
            generation += 1
            return true
        }
    }

    func finish() {
        lock.withLock { waiting = false }
    }

    func settled() -> Int? {
        lock.withLock { waiting ? nil : generation }
    }
}

public enum Notices {
    static let request = Request()
    nonisolated(unsafe) static var presenter: Presenter?
    nonisolated(unsafe) static var opening: Opening?

    // value: what a click on a notice speaks of, none for any other end of it; a notice posted by an earlier build
    // value: carries neither word, and its click brings the window back alone.
    public static func about(action: String, _ held: [AnyHashable: Any]) -> (kind: String, machine: String)? {
        guard action == UNNotificationDefaultActionIdentifier else { return nil }
        return (held["kind"] as? String ?? "", held["machine"] as? String ?? "")
    }

    // invariant: the app hears its notices from its launch on, which asks macOS nothing and shows nothing.
    static func hear() {
        guard bundled(), presenter == nil else { return }
        presenter = Presenter()
        UNUserNotificationCenter.current().delegate = presenter
    }

    // invariant: macOS lets the app post when the owner allowed its notifications, or let them arrive quietly; any
    // invariant: other state, the one never asked included, posts nothing.
    static func allowed(_ status: UNAuthorizationStatus) -> Bool {
        status == .authorized || status == .provisional
    }

    static func bundled() -> Bool {
        Bundle.main.bundleIdentifier != nil && Bundle.main.bundleURL.pathExtension == "app"
    }

    // invariant: a notice is posted as the engine wrote it, only while macOS says the app may post, and only from the
    // invariant: app itself: a process that is no app bundle posts nothing. Posting never asks the permission.
    static func post(kind: String, title: String, body: String, machine: String) {
        guard bundled() else { return }
        hear()
        let center = UNUserNotificationCenter.current()
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.userInfo = ["kind": kind, "machine": machine]
        let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        Task {
            let settings = await center.notificationSettings()
            guard allowed(settings.authorizationStatus) else { return }
            try? await center.add(request)
        }
    }

    // invariant: the one place the app asks macOS to let it post, so macOS shows its prompt and lists the app under
    // invariant: Notifications. It runs only when the owner presses Allow for Notifications in the window, through
    // invariant: `notices_allow`; never at launch, never on its own (`footprint_test.rs`). The answer is the owner's.
    static func ask() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in
            request.finish()
        }
    }
}

@_cdecl("spwn_notices_ask")
public func spwnNoticesAsk() {
    guard Notices.bundled(), Notices.request.begin() else { return }
    DispatchQueue.main.async {
        Notices.ask()
    }
}

@_cdecl("spwn_notices_hear")
public func spwnNoticesHear(_ opened: Opening) {
    Notices.opening = opened
    Notices.hear()
}

// invariant: a kind of notice the owner turned off posts nothing, and the panel still reads what it told of.
@_cdecl("spwn_notices_post")
public func spwnNoticesPost(
    _ kind: UnsafePointer<CChar>, _ title: UnsafePointer<CChar>, _ body: UnsafePointer<CChar>,
    _ machine: UnsafePointer<CChar>
) {
    let kind = String(cString: kind)
    let title = String(cString: title)
    let body = String(cString: body)
    let machine = String(cString: machine)
    DispatchQueue.main.async {
        Host.shared?.refresh(owing: true)
        guard Chosen().on(kind) else { return }
        Notices.post(kind: kind, title: title, body: body, machine: machine)
    }
}
