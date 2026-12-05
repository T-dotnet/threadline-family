# Monitor Cloudflare Pages gateway

This Pages project is a transparent gateway to the existing `threadline-monitor-private` Worker through a Cloudflare service binding.

The gateway does not host a second application, terminate application authentication, store credentials, access Supabase directly or implement a separate security policy. The bound Worker continues to own the private demonstration gate, Supabase authentication, role and patient authorisation, API routes, assets, security headers, scheduled work and synthetic-only restrictions.

The production Pages hostname is `threadline-monitor-gateway.pages.dev`. The externally managed custom subdomain must be associated with the Pages project before the DNS provider adds this record:

| Type | Name | Target |
| --- | --- | --- |
| CNAME | `monitor` | `threadline-monitor-gateway.pages.dev` |

No existing DNS record or nameserver is changed by this repository configuration.
