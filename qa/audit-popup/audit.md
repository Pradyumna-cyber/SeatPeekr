# SeatView popup audit

## Scope

Single selected-seat popup state on the irregular auditorium harness. Goal: make the seat decision easier to understand while keeping the 3D preview dominant.

## Step 1 — Current popup

Health: needs refinement.

Evidence: `01-current-popup.png`

- Strengths: strong dark/violet identity, clear 3D view switch, useful row/seat/distance/view metrics.
- UX risks: the static “What you’ll see” card repeats information already communicated by the live 3D view; row and seat are repeated in several places; no movie context appears inside the auditorium.
- Accessibility risks visible from the screenshot: metric labels and purchase guidance are unusually small; the heart looks actionable but does not communicate state.

## Step 2 — Updated popup

Health: good.

Evidence: `02-updated-popup.png`

- Removed the redundant static preview card.
- Detected the booking-page movie title and rendered it on the cinema screen and in the stage heading.
- Increased the smallest metric and guidance text.
- Reduced repeated row/seat copy in the stage heading.
- Made the favourite control a real pressed/unpressed toggle with matching accessible labels.
- Production build passed and the browser reported no warnings or errors.

## Evidence limits

The screenshots support visual hierarchy and visible contrast observations only. Full keyboard order, screen-reader announcements, zoom reflow, and WCAG contrast ratios still require dedicated accessibility testing.
