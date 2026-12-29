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

### Newsletter repeat protection
Run `npm run test:newsletter` on Node.js 22.15+ (or Node 24).
These tests use an in-memory Firestore double and a fake Resend sender; never
run the authenticated production newsletter endpoint to test the patch.

The email route excludes article IDs and normalized source/canonical URLs
from the previous 14 UTC dates, independently for each recipient. It writes
exact successful provider-accepted snapshots to
`newsletter_deliveries/{sha256(normalized-email)}/days/{YYYY-MM-DD}`.
Firestore's existing default-deny rules cover this server-only collection.
A prior N-day personalized log is resolved from its article IDs. The legacy
fallback had no recipient receipts: before the earliest recorded attempt,
prior archives are conservatively treated as possible exposures, not verified
sends. During this transition that can result in fewer items. Empty pools
skip email; a failed history retrieval aborts safely.

The global archive continues to serve the website, independently of the
recipient's actual email contents. No schema migration is required. Before
production rollout verify the deployed ref and Firestore/Resend credentials;
review Vercel cron results and recipient receipt documents after the next
scheduled run. Resend acceptance is not proof of inbox delivery.
