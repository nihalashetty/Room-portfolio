# Nihal Shetty’s 3D studio

The studio runs in Three.js with WebGL 2. Drag sideways on narrow screens to explore the desk. Press Escape, scroll out or tap outside a close-up to return.

- Select the red panda explorer between the mug and the keyboard to play in third person. Walk with WASD or the arrow keys. Space jumps. Walk against a short ledge to climb up, or approach the ladder on the left of the monitor and hold forward to climb it. Jump or press down to let go. Click the small Esc key or press Escape to leave. The touch controls support moving and jumping at the same time.
- Find a brass star on the keyboard, on the review pad and on top of the computer. The three pins on the backpack light up as you collect them. While playing, only a landing or footstep presses a key. Physical typing resumes on exit. The route resets when you leave the game.
- Drag the cream mouse to move the pointer on the CRT. Release to reposition your hand. Click the mouse again to select the item under the pointer. The cord bends from its fixed end. The mouse stays where you put it, including in the game.
- Click the computer to use the desktop. Choose My Work or About Me, drag a window by its title bar, minimize it to the taskbar, or select Exit. Tap the animated sky to send a shooting star across it. Use Start → Shut down or the small switch below the disk drive to turn off the computer. Press the switch to restart it.
- Open Resume.pdf on the computer desktop or in the Start menu. Scroll, drag the page, or use the arrow and Page Up/Down keys. Use + and − to zoom and 0 to fit the width. Download PDF saves the original single-page file.
- The phone wakes when the camera arrives. Use the contact rows to open email or social profiles, or copy the email address.
- Pick up a photo to inspect it. Tap again to put it back. The wooden relief stays mounted on the wall.
- Select the green review pad on the right or the computer’s Notepad shortcut. Write on the lined paper, choose a rating and press Send review.
- Type to move the corresponding keycaps. Click the keyboard for a closer view and try the keys with the pointer.
- Tap the lamp to toggle it. Drag the shade to aim the beam or drag the arm to position the head. Shift-dragging the shade also moves it. The radio and coffee respond in place. Brush individual leaves on either plant. Drag the brass ring by the window down and release to draw the curtain and switch to night lighting. Repeat to return to daylight.
- The studio honors reduced motion for camera moves, the desktop wallpaper and ambient effects.

## Development

Use Node 22.12+ or 24. Run `npm ci` and `npm run dev`. Run `npm run build` and `npm run preview` to check the static client. The browser tests use Chromium via Playwright. Set `CHROMIUM_PATH` if needed. Run `npm test` for the Worker and `npm run test:offline` for the local HTML file.

`npm run standalone` writes `offline/Nihal-Shetty.html`. It contains its own scripts, artwork, meshes and lighting. Review submission needs the hosted site. External links need internet access.

`npm run worker` builds the web client and packages it in the Cloudflare Worker at `worker-build/server/index.js`. A static upload of `dist/` by itself cannot persist reviews.

## Résumé

The hosted build and offline file include the supplied résumé and its contact details. To replace it, put the new single-page document in `public/studio/Nihal_A_Shetty_Resume.pdf` and refresh the CRT preview using Poppler and ImageMagick before building.

```sh
pdftocairo -scale-to-x 2120 -scale-to-y -1 -png -singlefile public/studio/Nihal_A_Shetty_Resume.pdf - | convert png:- -define webp:lossless=true public/studio/resume.webp
```

## Guestbook on Netlify

The public portfolio uses Netlify Functions and Netlify Blobs. Git deployments include the function in `netlify/functions`. Netlify supplies its storage credentials at runtime. Visitors can submit reviews without an account. The function accepts same-origin JSON and limits requests by IP and domain. The public API never serves the workbook or trusts caller-supplied identity headers.

Open **Netlify → nihal-shetty → Blobs → guestbook → private → reviews.xlsx** to download the workbook with project access. From a linked project with an authenticated Netlify CLI, use `netlify blobs:get guestbook private/reviews.xlsx --output reviews.xlsx`. Treat downloaded copies as private. The first session creates an empty workbook if needed. Production uses a site-wide store that persists across deployments. Deploy previews use temporary deploy-scoped storage. Run `node tests/netlify.mjs` for a local integration test.

## Guestbook on authenticated Sites

The hosted Worker uses Sites authentication and an R2 binding named `BUCKET`. Set the server-only `REVIEW_OWNER` variable to the owner's verified sign-in email. The platform must provide trusted identity headers. Never forward user-supplied identity headers on another host.

Visitors who have site access and are signed in can open Notepad, select a star rating, optionally add a display name, and write up to 450 characters. Only explicit submission sends the review. The worker saves a UTC timestamp, display name, rating, message and receipt ID to `private/reviews.xlsx`. The file contains no account identifiers or sign-in emails. The owner can download a snapshot from Notepad or `/api/reviews`. Editing a downloaded snapshot does not modify the hosted file.

The server treats input as literal text. Retries carry a receipt ID, and competing updates use conditional writes. A single workbook is designed for a small portfolio with a limit of 9,999 reviews. Access, validation and concurrency tests run with `node tests/reviews.mjs`.

## Scene source

The original textures, video loops, model and mountain photos are in `studio/original/`. The new studio uses indexed meshes and two sets of Cycles light projections. Camera travel is bounded because surfaces hidden from the original lens lack projection data. The CRT, phone and spiral pad use dynamic textures on 3D geometry. The desktop foreground and animated 320 × 240 sky have separate textures. Keycaps and their legends share geometry and move together. Each leaf has a separate damped spring. The slats, pleated curtain and brass pull are rendered at runtime. The red panda has articulated limbs, two-link leg animation, a flexible striped tail and a follow camera. The photo prints and layered wood relief sample the day and evening projections behind them. The mouse stays clear of the angled review pad, case and keyboard using projected mesh extents. The collision model in `src/traverse.js` uses the same key positions as the visual mesh. Run `node tests/traverse.mjs` to verify all 63 key footprints, obstacle contacts, jumping and climbing at different frame rates.

The room uses 7.5 cm per modeling unit. The compact computer case is about 36 cm tall, the keyboard 33 cm wide, and the speaker about 17 cm tall. The phone measures about 8 × 16 cm and the desk surface is 97.5 cm deep. These are reference dimensions for original models.

The optional offline production pipeline uses Blender 4.3, Liberation fonts and a Python environment with NumPy, Pillow, SciPy and oidn 0.2.1. Run from the repository root on Linux.

```sh
blender -b -P studio/render.py
blender -b -P studio/geometry.py
blender -b -P studio/bake.py
NIGHT=1 blender -b -P studio/bake.py
python studio/maps.py
python studio/night.py
```

The preview command writes `studio/bakes/preview.png`. Set `ONLY` to a comma-separated list of changed layers to shorten re-bakes. Caveat and Kalam are supplied by Fontsource under the SIL Open Font License.
