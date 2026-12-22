# Notes

**Plan:** a local page that posts one video to three networks. Done and tested against a pretend Buffer. Not yet tried with a real Buffer account, because that needs the owner's key.

## Decisions

- **Buffer, not direct APIs.** TikTok refuses audits for private tools, so direct posts would stay private. Upload-Post's free plan leaves out TikTok, and Zernio's free plan covers two accounts. (22 December 2026)
- **Uploads by file, not by link**, so videos don't need to be public first. Up to 95 MB in one request, then 48 MB parts (tus protocol).
- **Never resend a post without an answer.** `unsure` is a final state. Only `failed` can be retried.
- **Same video check** uses the file's SHA-256, per channel, kept in `~/.post-everywhere/history.json`.
- **Only this page may call the app:** checks on Host, Origin and a custom header, bound to 127.0.0.1.

## To do

- [ ] First real run with drafts. Check that TikTok posts come out public: Buffer's API has no visibility setting for it.
