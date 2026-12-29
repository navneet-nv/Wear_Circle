# Backlog

Known points that are not urgent. The security ones come from `SECURITY-REVIEW.md`.

| Point | Why it can wait | What to do |
| --- | --- | --- |
| **Photos without an item stay in Cloudinary.** If the browser closes between the upload and saving the item, the photo is stored but nobody sees it. | It goes when the account is deleted, and at most 60 uploads a day are possible. | A daily job that lists the photos of a user folder and removes those that are older than a day and belong to no item. |
| **The size of a photo is checked after the upload.** A file above 10 MB is refused as an item, but is stored by then. | As above. | The same job removes it. |
| **Addresses of photos are not signed.** Somebody who knows the address of a photo can ask Cloudinary for other sizes of it, which uses our credits. | The addresses are long and random, and only their owner gets them. | Sign the delivery addresses (`sign_url`), then switch on "Strict transformations" in Cloudinary. In this order: without signatures, all photos would disappear. |
| **`authorizedParties` of Clerk is not set.** It protects against session cookies leaking between subdomains. | Our API is called with a token, not with cookies, and there is no domain with subdomains yet. | Set it to `WEB_ORIGIN` in `clerk-auth.ts` when the domain is there (S5.5), and try signing in for real. |
| **The security policy of the website allows `*.onrender.com` and `*.clerk.accounts.dev`.** | There is no final domain yet. | Replace them with the exact hosts (S5.5). |
| **Three moderate vulnerabilities in build tools** (`glob` and `minimatch`, through Workbox). | They only list our own files while building, and are not in what we ship. | Update `vite-plugin-pwa` when Workbox has a fixed version. Check with `pnpm audit`. |
| **`style-src 'unsafe-inline'`** in the same policy. | React sets colours through `style`, and styles cannot run code. | Leave it, unless a browser offers something better. |
