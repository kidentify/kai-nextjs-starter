# Kai Next.js starter

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkidentify%2Fkai-nextjs-starter&integration-ids=oac_pnoxJhFLHThPVgSW4SbRydRj)

A Next.js App Router app with k-ID's age gate and parental consent from
[`@k-id/core-react`](https://www.npmjs.com/package/@k-id/core-react). The browser runs the age gate; your server
redeems its claim token with your secret key, keeps the result in a signed httpOnly cookie, and renders the gated
page and the player's permissions on the server.

## Deploy to Vercel

The button copies this repo into your Git account, creates a Vercel project from it, and adds the Kai integration.
The integration asks you to sign in to Kai (or sign up), pick your Kai app, and then:

- writes your app's test keys, its support email (asking for one if the app has none) and a cookie secret into the
  project's environment variables (see below). A variable the project already has is left as it is;
- adds the project's site addresses to your test publishable key's allowed origins in Kai, if Vercel has any for the
  project yet.

Then Vercel deploys the starter. If the integration said there was no site address yet, or that it couldn't add one,
add your site's address under your test key's origins in Kai after this first deploy. A branch you deploy later gets
a new address too: add it the same way, or k-ID refuses calls from it.

## Environment variables

| Variable | What it is |
| --- | --- |
| `NEXT_PUBLIC_KID_PUBLISHABLE_KEY` | The publishable key (`kgp_test_...`). Safe in the browser |
| `KID_SECRET_KEY` | The secret key (`kgs_test_...`). Stays on the server; never prefix it with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_KID_SUPPORT_EMAIL` | The support address k-ID's emails show players and parents |
| `KID_COOKIE_SECRET` | Any long random string (`openssl rand -base64 32`). Signs the cookie that holds the player's session; changing it signs every player out |

Next.js inlines `NEXT_PUBLIC_` values when it builds, so set them before you build or deploy, and redeploy after
changing them. Live keys (`_live_`) use production k-ID; test keys use the test API.

## Run it locally

You need Node.js 22.18 or later, and a Kai app with its test keys from [Kai](https://portal.k-id.com/kai). Add
`http://localhost:3000` to the test publishable key's allowed origins in Kai.

```sh
npm install
cp .env.example .env.local
```

Fill in `.env.local` with the variables above. `vercel env pull` brings only the publishable key and support
email, because the integration writes the secret key and cookie secret to Production and Preview only. Then:

```sh
npm run dev
```

Open http://localhost:3000. `npm test` runs the server-side tests, and `npm run lint` and `npm run types` check the
code.

The favicon is Kai's. Replace `src/app/icon.svg` with your own icon.

## Try it

The jurisdiction comes from your IP. On a test key the app declares its permissions (public text chat and a custom
username) on first load.

- **Adult:** enter an adult age. The page reloads as "You are in", rendered on the server from the session.
- **Parental consent:** start over, then enter an age under your jurisdiction's digital consent age (under 13 in the
  US). A parent can approve in two ways, and either way the page continues to "You are in" by itself:
  - **With the player:** scan the QR code, or go to the website shown and type the code. The parent then
    enters their email on k-ID's page, and k-ID sends them a link to confirm it.
  - **By email:** enter a parent email you can read, open the email and approve. The page waits on the parent.

  A pending request resumes after a reload only if it was emailed. If a parent has already approved, by email or by
  code, the player is signed in when they return.
- **Permissions:** from "You are in", open **Manage permissions** to change them. A guardian-managed permission
  sends the parent another request. A pending request is not resumed after a reload.
- **Start over** clears the cookie and runs the gate again.

## Where the code is

- `src/modules/kid/components.tsx`: the age gate and permissions UI, from `@k-id/core-react`.
- `src/modules/kid/service.ts`: the server's calls to k-ID with your secret key, and sealing the session cookie.
- `src/modules/kid/actions.ts` and `loaders.ts`: the server actions and loaders the pages use.

For the SDK itself, see the [`@k-id/core-react` README](https://www.npmjs.com/package/@k-id/core-react).
