This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

### Password Reset Email Configuration (Gmail API + OAuth 2.0)

Finalytics sends password-reset emails server-side through the Gmail API (`users.messages.send` with OAuth 2.0 refresh-token authentication). Configure the following **server-side** environment variables in `.env.local` for local development and in **Vercel Project Settings → Environment Variables** (never prefix these with `NEXT_PUBLIC_`):

- `GOOGLE_CLIENT_ID` — OAuth 2.0 Web Application Client ID from Google Cloud Console
- `GOOGLE_CLIENT_SECRET` — OAuth 2.0 Client Secret
- `GOOGLE_REFRESH_TOKEN` — Refresh token generated for the sender Gmail account with scope `https://www.googleapis.com/auth/gmail.send`
- `GOOGLE_SENDER_EMAIL` — Personal Gmail address that authorized OAuth (used only as the `From` sender; recipients are the registered users requesting a reset)
- `APP_URL` or `NEXT_PUBLIC_APP_URL` — Production URL (e.g., `https://finlytics-blue.vercel.app`) used when constructing password-reset links (falls back to `VERCEL_URL` on Vercel)

#### Google OAuth Testing-Mode Limitation

If your Google Cloud OAuth consent screen is configured as **External** and remains in **Testing** publishing status, Google expires the `GOOGLE_REFRESH_TOKEN` after **7 days**. When expired or revoked, password-reset email delivery will fail with `invalid_grant` until you reauthorize the sender Gmail account in Google Cloud / OAuth Playground, generate a new refresh token, and update `GOOGLE_REFRESH_TOKEN` in Vercel (and redeploy) as well as `.env.local`.

