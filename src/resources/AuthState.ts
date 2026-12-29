//
//  AuthState.ts
//
//  Single source of truth for the persisted auth artifacts:
//
//    • AUTH_STATE_FILE      — Playwright storageState written by tests/auth.setup.ts
//                             and consumed by any spec via `test.use({ storageState })`.
//    • AUT_BLOCKED_FLAG_FILE — sentinel written when the AUT's anti-bot challenge
//                             blocks setup on this CI runner IP (see auth.setup.ts).
//                             UITestBase's beforeEach reads this and skips (not
//                             fails) downstream tests, so CI shows a clear
//                             "AUT unavailable" signal rather than a cascade of
//                             red "did not run" errors.
//

import * as fs from 'fs';
import * as path from 'path';

export const AUTH_STATE_FILE       = path.resolve('.auth/user.json');
export const AUT_BLOCKED_FLAG_FILE = path.resolve('.auth/aut-blocked.flag.json');

/** Minimal valid Playwright storageState — no cookies, no origin data. */
const EMPTY_STORAGE_STATE = { cookies: [], origins: [] } as const;

export interface AutBlockedFlag {
    at: string;        // ISO timestamp
    reason: string;    // human-readable explanation
}

/**
 * Write the AUT-blocked sentinel and, so dependent projects don't crash trying
 * to load a missing storageState, an empty (but syntactically valid) one.
 */
export function markAutBlocked(reason: string): void {
    fs.mkdirSync(path.dirname(AUT_BLOCKED_FLAG_FILE), { recursive: true });

    const payload: AutBlockedFlag = { at: new Date().toISOString(), reason };
    fs.writeFileSync(AUT_BLOCKED_FLAG_FILE, JSON.stringify(payload, null, 2));

    if (!fs.existsSync(AUTH_STATE_FILE)) {
        fs.writeFileSync(AUTH_STATE_FILE, JSON.stringify(EMPTY_STORAGE_STATE));
    }
}

/** Returns the flag payload if present, otherwise `undefined`. */
export function readAutBlockedFlag(): AutBlockedFlag | undefined {
    if (!fs.existsSync(AUT_BLOCKED_FLAG_FILE)) {
        return undefined;
    }

    try {
        return JSON.parse(fs.readFileSync(AUT_BLOCKED_FLAG_FILE, 'utf8')) as AutBlockedFlag;
    } catch {
        return undefined;
    }
}

/** Remove the sentinel — only auth.setup.ts should call this, on a successful login. */
export function clearAutBlockedFlag(): void {
    if (fs.existsSync(AUT_BLOCKED_FLAG_FILE)) {
        fs.rmSync(AUT_BLOCKED_FLAG_FILE);
    }
}