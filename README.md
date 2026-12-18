# Wedify

Wedify is a Next.js 16, React 19 and PostgreSQL invitation studio. A design is a collection of positioned text and photo layers. The editor, template gallery, published site and downloads use the same canvas renderer.

## Local setup

Use Node 22 and npm. Create a local `.env` with the following settings. Use a separate development database and keep secrets server-side.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB
DIRECT_URL=postgresql://USER:PASSWORD@HOST:5432/DB
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=
BREVO_SMTP_HOST=smtp-relay.brevo.com
BREVO_SMTP_USER=
BREVO_SMTP_PASS=
EMAIL_FROM=
ADMIN_EMAILS=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

- Set NEXTAUTH_URL to the exact browser origin. Generate a random secret and use a verified Brevo sender. Email links expire in ten minutes.
- Set ADMIN_EMAILS to a comma-separated list of trusted sign-in email addresses. Administrators have full plan access and can manage accounts, artwork, discounts, the inbox and orders.
- DATABASE_URL may be pooled. Use the direct connection for migrations. The application expects the database role that owns the tables. The new migration enables row-level security, including on the existing authentication tables, to restrict access through anonymous REST clients. Review any separate database integrations before deploying it.

```sh
npm ci --legacy-peer-deps
npx prisma generate
npx prisma migrate status
npx prisma migrate deploy
npm run dev
```

If an existing database was created with db push, verify the initial migration against the schema and baseline it before deployment. Take a backup before migrating a shared database. No seed data is required. Production uses `npm run build` and `npm start`. Include the artwork directory when deploying.

## Using Wedify

1. Choose a design in /templates and sign in. Use the title above the canvas to name the draft. Save creates an invitation. Edits autosave after a short pause. A revision check prevents silent overwrites between tabs.
2. Select a field on the card or in the panel. Drag it, use arrow keys for precise positioning, change its style or upload a photo. Text supports manual line breaks and shrinks to fit its width. Add a regional greeting and edit it in the corresponding script. Wording is editable and is not machine translated.
3. Use the Guest name field to insert `{{guest}}`. Personal website links and bulk PDFs replace it with the guest name. A general link uses “friend”. Use the individual download field for one-off personalization.
4. Use Website for your introduction, story, gallery and events. Schedule times use Asia/Kolkata. Calendar links default to two hours. Restrict a page to an event in Design. Keep a shared cover. Everyone with the website link can see shared pages, the story, the gallery and public events. Keep private details off shared pages.
5. Publish in Share. The public address is /w/your-slug. Changes to the draft require publishing again. Changing the address breaks old links. Unpublish disables the site and keeps the slug reserved. Delete removes the invitation, guest list and responses.
6. Under /dashboard, use Guests & RSVP to assign events, see responses and export CSV. Import up to 500 rows at a time. Each import applies the selected events to all rows. Select different events for another group. For example,

```csv
Name,Contact
Ananya,ananya@example.com
"Shah, Kiran",+910000000000
```

Personal URLs are bearer links. Anyone with one can see that guest's assigned events and replace their response. Removing a guest invalidates the link. Guest assignments take effect immediately. Public RSVP is optional and creates a guest row for each submission. View counts record page loads, including repeats. Sharing opens WhatsApp or email for the host to send. Wedify does not automatically message guests.

7. Use /admin to add or hide categories, edit or hide templates, manage coupon codes, block or restore users, check payments and read contact requests. Hiding a template removes it from the gallery. Changing a template background can affect existing invitations referencing that artwork. Create a separate design to preserve old artwork.

## Billing

One-time account plans are defined in lib/studio.ts. Premium (₹199) enables premium designs and 1200 × 1600 downloads without branding. Royal (₹499) adds websites, guest links, QR codes and RSVP management. Ultimate (₹999) adds animated opening and bulk PDF downloads. Higher tiers are separate full-price purchases. Free downloads are branded at 600 × 800. All plans support PNG, JPG and PDF. Multipage images download as ZIP files.

### Stripe Checkout

Use a Stripe account enabled for INR payments. Set `STRIPE_SECRET_KEY` to your sandbox secret key and `NEXTAUTH_URL` to your public site origin. The server creates a hosted Checkout Session in payment mode with the final amount in paise. No browser key or pre-created Stripe Prices are required.

For local testing, run the Stripe CLI and copy the signing secret it prints to `STRIPE_WEBHOOK_SECRET`. Restart the app after changing environment variables.

```sh
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,charge.refunded --forward-to localhost:3000/api/stripe/webhook
```

For deployment, register `https://YOUR-DOMAIN/api/stripe/webhook` in Stripe with the same five events. Use the signing secret for that endpoint and the matching live API secret. Both keys stay server-side. Without keys, free designs and 100% discount codes still work. Discount codes are reusable until disabled.

After successful checkout, the dashboard checks the signed-in user's order with Stripe. A signed webhook also handles payments completed after the browser closes. Cancelling returns to pricing. Unfinished sessions remain pending until Stripe marks them expired. Use Check payment in the dashboard or Sync payment in admin to retry a status check. Issue refunds in Stripe. Full refunds revoke that purchase. Partial refunds leave plan access and the displayed gross order value unchanged. Purchases from previous providers remain in order history and retain their recorded status.

See [Stripe Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment) and [webhook configuration](https://docs.stripe.com/webhooks).

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser
```

The browser test uses installed Chrome or the CHROME_CHANNEL environment variable, a production build, local ports 3506 and 55088 and a disposable PGlite database. It applies both migrations, creates isolated signed test sessions and uses a test coupon. It exercises the Checkout redirect, dashboard return, signed webhooks and refunds against simulated Stripe API responses. It does not send email or charge a payment method. It writes desktop and mobile screenshots under .next. Verify real SMTP and test-mode checkout separately before launch.

## Operational limits

- Drafts are JSON in PostgreSQL. Uploaded JPEG, PNG or WebP files are reduced to JPEG in the browser. The editor supports 10 pages, 40 fields per page, eight gallery images, 20 events and about 3.8 MB per draft. The bulk ZIP limit is 180 MB per batch.
- Built-in designs live in lib/catalog.ts. Full-size backgrounds are served by /api/art/[id]. Premium previews for unpaid accounts carry a watermark. Published artwork and client-side rendering cannot prevent screenshots.
- The API rate counter is per process. Add shared throttling for high-traffic deployments. Guest names, event preferences, meal details and contact information are stored in PostgreSQL. Restrict database and admin access accordingly.
