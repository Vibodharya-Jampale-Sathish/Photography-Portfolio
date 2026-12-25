# Photography portfolio

A gallery-style portfolio with a private Studio page for uploading.

## Put it online (once)

1. Create a free account at https://dash.cloudflare.com/sign-up
2. In a terminal, in this folder:

       npm install
       npm run setup

## Everyday use

Go to `your-address/admin`, sign in, and drop photos in. Nothing needs redeploying.

- **Lead photograph** hangs one picture large at the top.
- **Collections** (Landscapes, including the ocean; Sky for stars, night shots and skies; Wildlife for birds, animals and insects; Flora for flowers and plants; Architecture; Aviation for planes): pick one before uploading a batch, or change it later on each photo. Every collection shows on the site; an empty one says its photographs are coming soon. The list is in `src/data.js`.
- **Shot on** is filled in from a JPEG's camera data when you upload. If a photo has none, type the camera or phone name in the Studio.
- **Download** in the photo viewer saves a copy with your name written on it.
- **Storage**: the Studio shows how much is used. Uploads stop at 15 GB. Image files are kept in Cloudinary, whose free plan shares 25 monthly credits between storage and traffic.
- **About you** holds your name, biography and contact details.
- **About page pictures**: press a slot (portrait, the two other top prints, or one of your "things you love") to choose its photograph. Hidden photographs can be used here too.

The site keeps resized copies only, so **keep your original files** somewhere safe.

## Try it on your computer

Create a file called `.dev.vars` containing:

    ADMIN_PASSWORD=pick-a-local-password
    SESSION_SECRET=any-long-random-text
    CLOUDINARY_URL=cloudinary://api_key:api_secret@cloud_name

Then `npm run dev` and open http://localhost:8787

## Changing things

- Colours and spacing: the top of `public/css/site.css`
- Page layout: `src/pages.js`
- After any change: `npm run deploy`
- New password: `npx wrangler secret put ADMIN_PASSWORD`

## Publishing from GitHub

Cloudflare Workers Builds watches the `main` branch: every push publishes the site, using `npm run deploy` as the deploy command. Photos and text added in the studio don't need a push.

## Your own domain

Buy one (Cloudflare sells them at cost), then in the dashboard open the Worker,
then **Settings → Domains & Routes → Add**.
