# Notes

**What this is:** one read-only command for the owner's three channels. It replaced a full self-hosted scheduler (Showtimes) on request, because the need was analytics on demand without a server. The scheduler is still in this branch's history at commit fbd5802.

**Decisions**
- No sign-in flow, because that needs a listener. Only keys that can be pasted.
- Buffer is the base: one key covers all three channels. Live keys for YouTube and Instagram are optional and used first.
- TikTok stays on Buffer. Its API needs a registered app and a sign-in, and reading public pages by script breaks its terms.
- Unknown is `null`, never 0. Buffer writes 0 for values a service left out.
- This repo is public: no account names, IDs or numbers in the code, tests or docs.

**Checked:** tests against stand-ins, the Buffer queries against Buffer's published schema, and one real Buffer reading through the connector. Not yet run with real keys.
