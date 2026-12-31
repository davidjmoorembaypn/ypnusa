# Site setup kit

Builds the server and accounts for one new website, using what went wrong while setting up
ypnus.com. **It does not touch ypnus.com**: nothing in the live site uses this folder.

Status: tested with stand-ins only. It has not yet built a real server.

## What you do

1. **Buy the domain.**
2. **Make two keys**, each pasted once, into a hidden prompt:
   - Stripe: a *restricted* key with **Webhook Endpoints: Write**, made in the account that will take the payments.
   - Resend: a **Full access** key. It is asked once and reused for every later site.
3. **Run one line** in [AWS CloudShell](https://console.aws.amazon.com/cloudshell/), signed in to the site's AWS account.
   Claude gives you the exact line with the site's file already filled in:

   ```bash
   rm -rf kit && git clone -q --depth 1 https://github.com/davidjmoorembaypn/ypnusa kit && node kit/site-kit/setup.mjs site.json
   ```

4. **Answer its questions.** It asks for a yes before it starts anything that costs money, and
   before it accepts the certificate provider's terms.
5. **Google sign-in, if the site uses it:** create the key in Google Cloud with the two addresses the
   kit prints, then run the same line again. Google has no supported way to script this.
6. **Say yes to go-live** when the report says everything passed.

If anything stops, run the same line again. It carries on from where it was.

## What the kit does

| Step | How |
| --- | --- |
| Checks it is in the right AWS account | Stops if the account number does not match the site's file |
| Private settings | Makes the random ones itself, checks each key you paste, keeps them in AWS |
| Stripe | Creates the webhook and saves its secret, so nobody has to copy it |
| Email | Adds the domain to Resend and makes a key that can only send from that domain |
| Server | One server, a fixed address, encrypted disk, no SSH |
| DNS | Prints the records and saves them where Claude can read them and enter them in Hostinger |
| Certificate | Gets it when the domain points at the server, and renews it |
| Site updates | Installs each new release within about 10 minutes, and puts the old one back if it fails |
| Backups | Every hour, to a private bucket, kept 90 days |
| Report | Tests pages, www, Stripe, email and backups, and lists what is still open |

## No commands to the server

On ypnus.com, AWS started refusing every command sent to the server, which stopped all settings
work. A server built by this kit does not need commands:

- It loads its settings from AWS every 5 minutes. If new ones stop the site, it puts the old ones back.
- It fetches changes to this kit every 10 minutes.
- It writes a health report to its private bucket every 5 minutes, which Claude can read.

## The site's file

Copy `site.example.json` and change it. It holds no secrets. Keep it in the new site's own repository.

| Line | Meaning |
| --- | --- |
| `awsAccountId` | The only AWS account the kit will work in |
| `repo` | Where the site's code is on GitHub |
| `stripe.accountId` | Optional. The kit refuses a Stripe key from any other account, when the key may read the account name |
| `plainSettings` | Settings that are not secret |
| `extraSettings` | Names of other secrets the site needs. The kit asks for each one |

Remove the `stripe`, `email` or `google` block if the site does not use it.

## What the site's code must do

- Be a Next.js app with `output: "standalone"`, and use `templates/release-build.yml`.
- Answer 200 at `healthPath`. If that page also reports `build.commit`, the kit checks that the new build is the one running.
- Keep its data in the folder named by `DATA_DIR` (or your `dataDirSetting`).
- Refuse unsigned messages at the Stripe address.

## Other commands

| To | Add to the line |
| --- | --- |
| See the plan and change nothing | `--plan` |
| Only see the report | `--check` |
| Put in a new value for one setting | `--replace NAME` |
| Send yourself one test email | `--test-email` |

## Limits

- Main domains only (`example.com`), not a site on a subdomain of another one.
- One site per server.
- Text messages are not covered. Twilio needs the business registered by a person first.
- Restoring a backup is done by hand: unpack the newest file from `backups/` into `/var/lib/site`.
