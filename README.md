# Kelvor website

Next.js (App Router), React and Three.js. No other runtime dependencies.

    npm install
    npm run dev      # http://localhost:3000
    npm run build && npm start

## Contact form

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_WEB3FORMS_KEY` to your Web3Forms
access key, then rebuild. Without it the form opens the visitor's own email app, filled in.

## Where things are

| To change | Edit |
| --- | --- |
| Projects, services, steps, founders, links | `lib/content.ts` |
| What each pocket of the hero board stands for | `POCKETS` in `lib/content.ts` |
| The work section on the home page | `components/work.tsx`, `lib/show.ts`, `components/tiles.tsx` |
| What we do: scrolling moves its five layers | `components/services.tsx` |
| The team as four carrom pieces | `components/team.tsx`, `lib/coins.ts` |
| The contact form and its shot | `components/contact-form.tsx`, `lib/pitch.ts` |
| Menu and footer links | `NAV`, `LINKS`, `MAIL` in `lib/content.ts` |
| The footer and its playable name | `components/footer.tsx`, `components/finale-board.tsx` |
| Page order and headlines | `app/page.tsx` |
| Colours, type, layout | `app/globals.css` |
| Rules and messages of the hero game | `lib/game.ts` |
| How the pieces move | `lib/physics.ts` |
| The board, lights and devices | `lib/world.ts` |
| The products on the hero board | `PRODUCTS` in `lib/game.ts` |
| The three working project demos | `components/demos` |
| The process shot | `components/process.tsx`, `lib/shots.ts` |
| The launch scene | `components/cover.tsx` |

To add a project, put its screens in `public/work` and add one entry to `PROJECTS` in
`lib/content.ts`: name, text, three colours and screens. The home page's work section
(`components/work.tsx`, drawn by `lib/show.ts`) lays the project's screens on a 3D table under its
name and always takes one screen. It shows the first six projects, and `/work` shows them all.
Tall screens become phones and wide ones become tablets, so a new project needs no layout work.

Project screens live in `public/work`, photos in `public/team`.
To change a team photo, set its `size` in pixels and its `crop` in `FOUNDERS` (`lib/content.ts`):
the centre of the face, then how wide the round part is, all as shares of the photo.

The preloader (`components/loader.tsx`) runs on a fresh visit to the top of the home page. It
pulls back within about two seconds even if the 3D board is late, and a small script in
`app/layout.tsx` clears it after 2.5 seconds if the rest of the code never arrives. Visitors who
ask for less motion skip it.

One WebGL renderer (`lib/engine.ts`) draws every section and copies the picture into that
section's own canvas. It loads after the text and draws only what is on screen. Without
WebGL the hero shows a flat board. Without JavaScript or
WebGL, the work section is a plain grid. Without JavaScript the demos are left out.

## Deploying

Live at https://kelvor-jade.vercel.app (Vercel project `kelvor`). To publish changes, run `vercel deploy --prod` in this folder.
For the contact form, add `NEXT_PUBLIC_WEB3FORMS_KEY` in the Vercel project's environment variables, then deploy again.
