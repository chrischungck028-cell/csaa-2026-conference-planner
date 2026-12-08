# CSAA 2026 Conference Planner

A mobile-friendly planner for the Cultural Studies Association of Australasia Conference 2026 at the University of Technology Sydney, 8–10 December 2026.

**Shareable site:** https://chrischungck028-cell.github.io/csaa-2026-conference-planner/

## What it does

- **My day at the top:** a simple timeline of the selected day. Parallel slots show only the panel you picked (or “Parallel sessions · Not picked yet”); keynotes, plenaries and events are always listed and marked ✓ Picked when chosen. One pick per timeslot. **Share** copies your day as short chat text (WhatsApp-ready, one line per item with its place, plus a link that lets friends add your picks); **Calendar** exports .ics.
- **Readable places:** rooms shown as “Building 11 · Level 00 · Room 405” (room code kept in Details).
- **Short panel cards:** room, title, 5–6 hashtags that say what the panel is about, and the presenters. Tap a hashtag to see every session with that tag across all days.
- **Details:** panel overview, every paper with its full abstract (186 of 189), keynote and plenary abstracts and speakers, and links to the program and abstract booklet pages.
- **Campus map** and essentials at the bottom.
- **Search** across all days by topic, paper, person or room. The current Sydney day opens first and the running session is marked "Now".

## Source notes

The site uses the supplied `CSAA 2026_Conference Program.pdf` and `CSAA 2026_Conference Abstract Booklet.pdf`, also included in this repository for reference.

Three papers are listed in the program but are not printed in the supplied abstract booklet. The planner marks these as missing rather than inventing abstract text:

- Yiwen Li, “The Image of Girls in Chinese Fiction during the Republican Era” (program p. 24)
- Annamarie Reyes, “Using solutions journalism to counter news avoidance about climate risk and the energy crisis” (program p. 36)
- Evangeline Aguas, “Aussie, Aussie, Aussie, Queer, Queer, Queer!” (program p. 43)

Session times are Sydney local time (AEDT). Check the official documents for late changes.

## Files

- `index.html` — page structure
- `styles.css` — program-inspired visual design (mobile first)
- `app.js` — schedule, hashtags, search, My picks, sharing and calendar export
- `data.js` — browser-ready conference data
- `data.json` — readable copy of the conference data
- `assets/map.jpg` — UTS campus map from the program
- `program.pdf` — conference program
- `abstracts.pdf` — abstract booklet

No build step, package install, tracking or server is required. Saved picks use `localStorage` and stay in the current browser.
