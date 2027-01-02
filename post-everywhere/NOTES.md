# Notes

**Plan:** a local page that posts one video to three networks. Done and tested against a pretend Buffer. Not yet tried with a real Buffer account, because that needs the owner's key.

## Decisions

- **Buffer, not direct APIs.** TikTok refuses audits for private tools, so direct posts would stay private. Upload-Post's free plan leaves out TikTok, and Zernio's free plan covers two accounts. (22 December 2026)
- **Uploads by file, not by link**, so videos don't need to be public first. Up to 95 MB in one request, then 48 MB parts (tus protocol).
- **Never resend a post without a clear refusal.** Only `failed` can be retried, and only after asking Buffer whether that post has gone out since. Anything unclear is `unsure`. Buffer sends server errors with HTTP 200, so the status code alone says nothing.
- **A passed time never turns into a public post by itself.** Retry asks first.
- **Enter never posts.** Only a click on the button does.
- **Same video check** uses the file's SHA-256, per channel, kept in `~/.post-everywhere/history.json`.
- **Only this page may call the app:** checks on Host, Origin and a custom header, bound to 127.0.0.1.

## To do

- [ ] First real run with drafts. Check that TikTok posts come out public: Buffer's API has no visibility setting for it.
- [ ] Try it on Windows. File locking there was only simulated.
