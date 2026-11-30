# Security Summary

**Reviewed Files**: 28
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Target Origin & SSRF Validation | `server.ts` | 17 | Requests starting with `//` or containing invalid path characters could resolve to third-party domains, forwarding auth tokens. | High | Fixed | Enforced strict `/api` path prefix checks, blocked protocol-relative `//` URLs, and verified target origin matches `UPSTREAM_ORIGIN`. |
| Outbound Native Network Bounds | `src/lib/api.ts` | 58 | Native HTTP requests with dynamic URLs had no host allowlisting before forwarding bearer tokens. | High | Fixed | Restricted outbound HTTP requests on native adapters strictly to authorized SwiftShip production and local domains. |
| Prototype Pollution & DoS Defense | `src/screens/BulkUploadScreen.tsx` | 180 | Spreadsheet parsing could process malicious reserved prototype keys (`__proto__`, `constructor`) and unbounded batch sizes. | High | Fixed | Stripped reserved object prototype keys, capped uploads to 500 orders per batch, and enforced 10MB file size limits. |
| Safe External URL & Scheme Validation | `src/lib/mappers.ts` | 301 | Carrier tracking links, label URLs, and telephone dialing schemes were rendered without protocol whitelisting. | Medium | Fixed | Created `isSafeWebUrl` to allow only `http:`, `https:`, and `blob:` protocols, and sanitized telephone links to numeric characters. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Credentials & Secrets | `.env.example`, `src/lib/api.ts` | No hardcoded API keys, private certificates, or master passwords in client or server code. |
| Capacitor Mobile Sandbox | `capacitor.config.json` | Scoped `allowNavigation` strictly to SwiftShip domains and Razorpay with enforced HTTPS scheme. |
| DOM Injection & XSS | `src/` | Safe React JSX bindings throughout all components with zero use of `dangerouslySetInnerHTML`. |
| Session & JWT Handling | `src/lib/auth-store.ts`, `src/lib/api.ts` | Bearer token stored locally only for session persistence; automatically wiped on HTTP 401 or explicit logout. |
| Offline Order Isolation | `src/lib/offline-order-queue.ts` | Queued shipments and pending drafts are keyed strictly to the authenticated `userId`. |
| Security Response Headers | `server.ts` | Proxy server emits `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and strict referrer policy. |

## PoC Verification

### Unchecked Proxy Target URL (SSRF & Token Leakage)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery & Token Exfiltration |
| Impact | High |
| Affected File | `server.ts:17` |
| Test Scenario | Incoming request with protocol-relative URL `GET //attacker.com/api/orders` |

#### How It Was Fixed
The proxy handler in `server.ts` now validates that incoming URLs strictly begin with `/api`, rejects paths starting with `//` or containing null bytes, and asserts `targetUrl.origin === UPSTREAM_ORIGIN && targetUrl.pathname.startsWith('/api')`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Incoming request arrives with path `//attacker.com/api/test` | Request enters `app.all('/api/*')` handler |
| 2 | Code evaluates `rawPath.startsWith('//')` at `server.ts:20` | Condition triggers error response |
| 3 | Proxy rejects request with HTTP 400 Bad Request before calling `fetch()` | **Handled Safely** (No external connection, token never sent) |

#### Conclusion
**Fix Verified** - The proxy cannot be tricked into connecting to external hosts or leaking merchant JWT tokens.

### Spreadsheet Prototype Pollution & DoS

#### Summary
| Field | Value |
|---|---|
| Issue Type | Prototype Pollution & Client Denial of Service |
| Impact | High |
| Affected File | `src/screens/BulkUploadScreen.tsx:180` |
| Test Scenario | Uploading a spreadsheet containing `__proto__` columns or exceeding 500 rows |

#### How It Was Fixed
Added defensive file size limits (10MB max), a batch limit of 500 rows, and an explicit key-sanitization filter that strips `__proto__`, `constructor`, and `prototype` keys before mapping row values.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User uploads `.xlsx` file containing polluted keys or oversized data | File parsed by sheet parser |
| 2 | File size and row count checked against limits (500 max rows) | Rejected if oversized |
| 3 | Key filter cleans each row object of `__proto__` and `constructor` properties | Safe dictionary produced |
| 4 | Clean data passed to order validator | **Handled Safely** |

#### Conclusion
**Fix Verified** - Untrusted spreadsheet data cannot pollute JavaScript prototypes or lock the mobile app browser thread.
