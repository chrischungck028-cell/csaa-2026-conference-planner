# CSAA 2026 Conference Planner

A mobile-friendly planner for the Cultural Studies Association of Australasia Conference 2026 at the University of Technology Sydney, 8–10 December 2026.

**Shareable site:** https://chrischungck028-cell.github.io/csaa-2026-conference-planner/

## What it does

- Browse all 60 parallel-panel slots across the three conference days.
- Compare panels in the same timeslot, with rooms, chairs and paper titles.
- Read full paper abstracts for 186 of the 189 listed papers, including panel overviews where provided.
- Search by paper, presenter, keyword, room or research interest.
- See one compact mini table per timeslot, showing room, panel and your **Available / Picked / Going** plan.
- Keep the existing panel cards and hashtag filters, with one “Going” choice per timeslot.
- Save sessions as **Picked**, then mark **I’m going** for one final panel per timeslot.
- Download saved sessions as an `.ics` calendar file or print/save a PDF schedule.
- Share the planner or a direct link to an individual session.
- Open the original program and abstract booklet for verification.

## Source notes

The site uses the supplied `CSAA 2026_Conference Program.pdf` and `CSAA 2026_Conference Abstract Booklet.pdf`, also included in this repository for reference.

Three papers are listed in the program but are not printed in the supplied abstract booklet. The planner marks these as missing rather than inventing abstract text:

- Yiwen Li, “The Image of Girls in Chinese Fiction during the Republican Era” (program p. 24)
- Annamarie Reyes, “Using solutions journalism to counter news avoidance about climate risk and the energy crisis” (program p. 36)
- Evangeline Aguas, “Aussie, Aussie, Aussie, Queer, Queer, Queer!” (program p. 43)

Session times are Sydney local time (AEDT). Check the official documents for late changes.

## Files

- `index.html` — page structure
- `styles.css` — program-inspired visual design and responsive layout
- `app.js` — filtering, search, saved picks, sharing, calendar export and print view
- `data.js` — browser-ready conference data
- `data.json` — readable copy of the conference data
- `program.pdf` — conference program
- `abstracts.pdf` — abstract booklet

No build step, package install, tracking or server is required. Saved picks use `localStorage` and stay in the current browser.

The iPhone layout keeps the program-inspired colours and typography while using larger body text, 44–48 px touch targets, safe-area spacing and a bottom-sheet detail view. Desktop styling is unchanged.
