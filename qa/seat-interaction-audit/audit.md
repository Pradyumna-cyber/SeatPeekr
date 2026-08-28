# Tiered rows and selected-seat interaction audit

## Scope

Compared the selected-seat interaction at `football-stadium-ruddy.vercel.app` with SeatPeekr's irregular-auditorium QA harness, then implemented and verified the relevant cinema interaction patterns.

## Flow

1. **Reference overview — healthy.** The stadium establishes depth with an angled camera and strong tier overlap. Evidence: `01-reference-overview.png`.
2. **Reference selected seat — healthy.** Selecting a seat moves immediately to an occupant-height camera while retaining surrounding context. Evidence: `02-reference-selected-seat.png`.
3. **Reference free look — healthy.** Dragging rotates the view around the viewer's fixed eye position. Evidence: `03-reference-head-turn.png`.
4. **SeatPeekr baseline — needs improvement.** The high, centred camera compressed the standards-based row rise into nearly parallel dark bands. Seat mode did not accept drag input. Evidence: `04-seatpeekr-current-overview.png`.
5. **SeatPeekr tiered overview — healthy.** A lower offset camera, visible riser lips, and a selected occupant make the 15 cm progression and camera origin readable. Evidence: `05-seatpeekr-tiered-overview.png`.
6. **SeatPeekr eye view — healthy.** The camera enters at the selected occupant's eye position with a wider peripheral field of view. Evidence: `06-seatpeekr-eye-view.png`.
7. **SeatPeekr head turn — healthy.** Dragging in My seat mode now rotates yaw and pitch while keeping the viewer fixed at the selected seat; scrolling changes the field of view. Evidence: `07-seatpeekr-head-turn.png`.

## Accessibility and interaction notes

- The existing mode buttons and lighting toggle retain accessible names and pressed states.
- The updated hint exposes the drag and scroll behavior in visible text.
- Pointer interaction was verified; keyboard-based camera rotation is not currently provided.
- Screenshot review cannot establish screen-reader or full keyboard compliance.
