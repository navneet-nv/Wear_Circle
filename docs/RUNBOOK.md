# Runbook

What to do when something goes wrong. Written so that you can follow it half asleep.

**First look:** `https://<api>/ready` says whether the API reaches its databases. Then: Render → wearcircle-api → Logs, Sentry (from S4.7 on), and the status pages of Render, Atlas, Clerk, Cloudinary and OpenAI.

| What you see | Go to |
| --- | --- |
| Broken since the last deploy | [Undo a deploy](#undo-a-deploy) |
| Data is missing or wrong | [Restore the database](#restore-the-database) |
| Outfits come, but plainer than usual | [OpenAI is down](#openai-is-down) |
| Costs jump, or many strange accounts | [Stop new sign-ups](#stop-new-sign-ups) |
| A key became public | [Change a key](#change-a-key) |

## Undo a deploy

1. **Website:** Vercel → Deployments → the last good one → ⋯ → Promote to Production.
2. **API:** Render → wearcircle-api → Events → the last good deploy → Rollback. This switches automatic deploys off: turn them on again later.
3. Then repair it in git with `git revert <commit>` and a push. Without this, the next deploy brings the problem back.

People who have the website open may see the bad version until they press "Refresh" in the banner.

## Backups

`.github/workflows/backup.yml` runs every night at 02:00. It dumps the database, restores the dump into an empty one to prove that it works, and stores it in a private bucket. It is **off** until you do this once:

1. Atlas: a database user with the role `read` on `wearwise_prod` only.
2. A private bucket at Cloudflare R2 (or another one that works like S3), with a rule that deletes files after **14 days**, and a key that can only write to this bucket.
3. GitHub → Settings → Secrets and variables → Actions. Secrets: `MONGODB_URI_READONLY`, `BACKUP_BUCKET`, `BACKUP_ENDPOINT`, `BACKUP_KEY_ID`, `BACKUP_KEY_SECRET`. Variable: `BACKUPS_ENABLED` = `true`.
4. Actions → Backup → Run workflow. Check that the file is in the bucket.

Good to know:

- **Photos are not in it.** They exist only at Cloudinary.
- **Deleted accounts stay in old backups for up to 14 days.** Say so on the privacy page when you switch backups on (`docs/DEPLOY.md`, step 5 of the privacy list).
- GitHub stops scheduled jobs in a public repository after 60 days without a commit, and sends an email first.

## Restore the database

Never restore over the live database. Restore next to it, look, then switch.

**Tried on 29 December 2026** with test data on a laptop (100 users, 20,000 pieces, 41 MB): 3 seconds to dump, 3 to restore, and every collection was identical. Over the internet to Atlas it takes longer. Not tried yet: the real database and the bucket.

1. Download the newest good file from the bucket.
2. Restore it under a new name:

   ```powershell
   docker run --rm -i mongo:8 mongorestore --uri "<Atlas address of an admin user>" --nsFrom "wearwise_prod.*" --nsTo "wearwise_restored.*" --gzip --archive < wearcircle-2027-01-15.archive.gz
   ```

   In PowerShell, `<` does not work: put `cmd /c` in front and the rest in quotes.

3. Look at the numbers: `$env:MONGODB_URI = '<address>/wearwise_restored'; pnpm --filter api stats`.
4. **Delete closed accounts again.** Whoever deleted their account after the backup was made is back. Compare with the users in Clerk: a user in our database who is not in Clerk has to go.
5. Give the database user of the API access to `wearwise_restored`, change `MONGODB_URI` in Render, and create the search index: `pnpm --filter api db:create-vector-index`. The other indexes come back with the data.
6. Everything between the backup and now is lost. Photos of clothes added since then are still at Cloudinary, but their items are not.

## OpenAI is down

Nothing to do. Our own rules make the outfits, and new photos wait and are tried again. `pnpm --filter api stats --days 1` shows how many answers came without the AI. If it stays high while OpenAI is fine, look at the budget of the project at OpenAI: when it is used up, every call fails.

## Stop new sign-ups

Clerk → Configure → Restrictions → switch on the waitlist or restricted mode. People who have an account are not affected. To stop costs at once, lower the budget at OpenAI: the app goes on without the AI.

## Change a key

Always in this order, so that nothing breaks in between: make the new key, put it into Render or Vercel, wait for the deploy, check, then delete the old one.

| Key | Where to make a new one | Where to put it |
| --- | --- | --- |
| `OPENAI_API_KEY` | OpenAI → API keys | Render |
| `CLERK_SECRET_KEY` | Clerk → API keys | Render |
| `CLOUDINARY_API_SECRET` | Cloudinary → API keys → a new pair | Render, together with `CLOUDINARY_API_KEY` |
| `MONGODB_URI` | Atlas → Database Access → a new user with a new password | Render |
| `BACKUP_*`, `MONGODB_URI_READONLY` | The bucket, Atlas | GitHub secrets |

If the key was public, also check in the dashboard of the service whether somebody used it. A leaked `CLERK_SECRET_KEY` or `MONGODB_URI` means that personal data may be out. The law in India then asks you to tell the people concerned and the Data Protection Board.

## Once a week

- OpenAI, Cloudinary and Render: what did it cost, and how much of the free plan is left?
- `pnpm --filter api stats --days 7`: new users, share of answers without the AI, thumbs up.
- GitHub → Actions: did all backups work?
- GitHub → Dependabot: merge what is green.
