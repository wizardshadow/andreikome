# Art direction — ANDREIKO

## Core

- Dark editorial interface: `#101010` ground, `#ded9cd` paper ink, `#ff4500` accent, low-contrast `#30302c` rules.
- Benzin is reserved for the name and large statements. Sonko carries navigation, lists and project metadata.
- Layouts use the site gutter and hard grid lines. Corners stay square; information is separated with space and hairlines, not floating cards.

## Works page

- The kicker, main heading and supporting heading are edited from the Works CMS section. The main heading uses Sonko at 56px with zero tracking and a maximum width of 860px on desktop; the supporting heading is 24px. Mobile sizes may step down without changing their hierarchy.
- On desktop, the main heading and supporting copy share the same top alignment line; that alignment is structural and has no visible rule.
- Projects form one continuous four-column index: name, type, disclosure control, media preview.
- Expanding a project keeps its row in place and opens a viewport-wide media strip directly below it. Every frame is exactly 560px tall, while its intrinsic image or video ratio determines its width, so as many frames as fit remain visible. There are no arrows, slide counter or slide-by-slide snapping.
- The expanded strip supports left-button mouse dragging and, after release, eases smoothly to a free kinetic stop between frames instead of snapping to them. Pressing the disclosure control or any collapsed preview expands or collapses the project block over 400ms with easing. The collapsed row shows the first three gallery items in upload order and anchors incomplete preview sets to the right edge.
- Disclosure and collapse resolve through the site's pixelation effect inside each future slide frame; never cover the whole strip with one dark preview. Preview MP4/WEBM files autoplay muted, loop and play inline in both collapsed and expanded states without controls or pointer interaction; `prefers-reduced-motion` may disable autoplay.
- Expanded project metadata shares one visual top line. Number, duration and full-case link are 14px. The gap from the final project to the footer is 100px.
- The disclosure symbol is a 24px plus precisely centred in its square; the expanded state rotates that same glyph into a cross.
- The page uses the same symbol reveal, grain, smooth scrolling and cursor treatment as the homepage.

## Navigation

- The existing black sticky header is the shared site navigation. Desktop keeps links left, the ANDREIKO mark centred and social links right; mobile uses the existing compact menu treatment.
- `/works/` is a first-class destination and the active item there.
- The full homepage footer is shared with every public page and is filled from the same CMS data.

## Global page system

- Every public route loads through the branded preloader, including cross-page navigation.
- `/site-shell.css`, `/footer.css` and `/site-shell.js` are the shared implementation for sticky navigation, footer, kinetic smooth scroll, film grain, cursor trail and symbol decoding.
- New routes must use this shared shell instead of copying or restyling these elements locally.

## Guardrails

- Do not copy Lama Lama assets, copy, type treatments or compositions beyond the requested list/disclosure interaction.
- Do not introduce gradients, glass, rounded cards, purple/blue SaaS colour, stock imagery or decorative 3D.
- Gallery media is client work and must remain the dominant visual.
