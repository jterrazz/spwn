import Foundation
import LocalAuthentication
import SystemConfiguration
@preconcurrency import UserNotifications

// value: what the read of the notifications heard, handed from the queue macOS answers on.
final class Settled: @unchecked Sendable {
    var status: UNAuthorizationStatus?
}

enum Permissions {
    // value: how long the read waits for macOS to say the state of the notifications.
    static let patience: DispatchTimeInterval = .seconds(2)

    // invariant: a permission is said in three words: granted, denied, and not asked; a permission not named in the
    // invariant: answer was not read, and the window says so.
    static func notifications(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .authorized, .provisional, .ephemeral: return "granted"
        case .denied: return "denied"
        default: return "not-asked"
        }
    }

    // invariant: the login item is said from `Login.status`'s code: enabled granted, held for approval denied, not
    // invariant: registered not asked; a process that is no app bundle has none to grant.
    static func login(_ status: Int32) -> String {
        switch status {
        case 0: return "granted"
        case 1: return "not-asked"
        case 2: return "denied"
        default: return "unavailable"
        }
    }

    // invariant: Touch ID is said by the code LocalAuthentication answers, 0 where it can confirm; the process says it
    // invariant: in a word (`window.rs`, `touch_id`).
    static func touchID() -> String {
        let context = LAContext()
        var error: NSError?
        if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) {
            return "0"
        }
        return String(error?.code ?? LAError.Code.biometryNotAvailable.rawValue)
    }

    // invariant: each read asks macOS nothing it would show: the settings of the notifications, the state of the login
    // invariant: item and whether Touch ID can confirm. macOS keeps each for the bundle id, so a grant given to an
    // invariant: earlier build counts. Local Network has no such read and is left out. A process that is no app
    // invariant: bundle reads no notifications.
    static func read() -> [String: String] {
        var read = ["login": login(Login.status()), "touch-id": touchID()]
        guard Notices.bundled(), let generation = Notices.request.settled() else { return read }
        let settled = Settled()
        let heard = DispatchSemaphore(value: 0)
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            settled.status = settings.authorizationStatus
            heard.signal()
        }
        if heard.wait(timeout: .now() + patience) == .success, Notices.request.settled() == generation, let status = settled.status {
            read["notifications"] = notifications(status)
        }
        return read
    }
}

@_cdecl("spwn_permissions_read")
public func spwnPermissionsRead() -> UnsafeMutablePointer<CChar>? {
    let data = (try? JSONSerialization.data(withJSONObject: Permissions.read(), options: [.sortedKeys])) ?? Data()
    return strdup(String(decoding: data, as: UTF8.self))
}

// invariant: the name the owner gave this Mac in System Settings, as macOS says it to any app; the Guide proposes it
// invariant: for the name step, and asks macOS nothing it would show. None where macOS says none. It is read from the
// invariant: system's configuration store, which asks no name server, never by NSHost, which can wait seconds on a
// invariant: reverse lookup (GUIDE-FIX finding 4).
@_cdecl("spwn_computer_name")
public func spwnComputerName() -> UnsafeMutablePointer<CChar>? {
    guard let name = SCDynamicStoreCopyComputerName(nil, nil) as String?, !name.isEmpty else { return nil }
    return strdup(name)
}

@_cdecl("spwn_permissions_free")
public func spwnPermissionsFree(_ text: UnsafeMutablePointer<CChar>?) {
    free(text)
}
