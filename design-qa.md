# SeatView restored dark UI design QA

## Evidence

- Source visual truth: `/Users/pradyumnadeepakaher/.codex/generated_images/01a010b9-094c-7b62-8f1c-39cc0e62148f/exec-a5ade44e-a8dd-49b6-95f2-9fd82b13c47e.png`
- Desktop implementation: `qa/restored-dark-desktop.png`
- Mobile implementation: `qa/restored-dark-mobile.png`
- Full-view comparison: `qa/comparison-restored-dark.png`
- Focused comparison: `qa/comparison-restored-dark-focus.png`
- Dynamic rectangular auditorium: `qa/dynamic-rectangular-auditorium.png`
- Dynamic staggered/aisled auditorium with corrected widescreen: `qa/dynamic-widescreen-auditorium.png`
- Desktop CSS viewport and implementation pixels: 1440 × 1000 at device scale 1.
- Mobile CSS viewport and implementation pixels: 390 × 844 at device scale 1.
- Source pixels: 976 × 1637. The full-view comparison used contain scaling; the focused comparison enlarged the implementation panel and source UI for token, hierarchy, and component inspection.
- State: selected Row F · seat 8 in the rectangular room and Row I · seat 14 / Row J · seat 1 in the staggered room; both overview and eye-level camera modes were tested.

## Findings

No actionable P0, P1, or P2 findings remain. The restored interface uses the previous SeatView design language while intentionally keeping the newer 3D viewport controls in place of the old static estimated-view overlay and legend.

## Required fidelity surfaces

- Fonts and typography: passed. Title casing, compact utility text, low-contrast subtitles, strong white headings, and restrained letter spacing reproduce the earlier hierarchy.
- Spacing and layout rhythm: passed. The panel returns to soft 22 px framing, quiet one-pixel separators, compact metrics, inset content cards, and understated controls without the stadium UI’s heavy outlines or offset shadows.
- Colors and tokens: passed. Charcoal surfaces, near-black venue imagery, violet interactive states, desaturated secondary text, and subtle white borders follow the prior SeatView palette.
- Image and asset quality: passed. The earlier cinema imagery remains local and correctly cropped; the primary viewport is real WebGL theatre geometry. All interface icons come from the existing icon library.
- Copy and content: passed. Sentence case, “Seat View,” row/seat language, view description, and cinema-focused terminology match the earlier product tone.

## Interaction and responsive checks

- My Seat and Auditorium modes remain functional after the visual restoration.
- Selecting Row A · seat 1 on the booking map updated the heading, stage label, highlighted 3D position, and camera mode.
- The rectangular 10×15 map renders ten equal rows with no invented centre aisle.
- The premium 12-row map renders its tapering row lengths, central aisle, staggered offsets, and missing-seat gaps.
- Screen width follows the detected map while height is constrained to a real 1.85:1–2.39:1 cinema ratio; the frame, light and glow resize with it.
- My Seat uses a wider eye-level human field of view, keeps the nearby seat backs and auditorium edges in frame, and hides the purple selected-seat marker that is only useful in the overhead auditorium view.
- Paired warm sconces on structural side-wall pillars provide depth cues and softly reveal the seating without overpowering the cinema screen.
- The live booking-page movie title is rendered on the cinema screen and used as the stage heading; the redundant static “What you’ll see” card has been removed.
- With no selected seat, the popup presents only the interactive auditorium and its controls; the empty details section is not rendered.
- Desktop and 390 × 844 mobile layouts contain the 3D view, metrics, proof card, and primary action.
- A clean browser run reported no console warnings or errors.
- `npm run build` passed.

## Comparison history

1. The cream/yellow stadium-inspired UI was removed at the user’s request.
2. The restored pass replaced heavy black outlines, offset shadows, yellow badges, all-caps navigation, and cream cards with the previous charcoal/violet system.
3. Focused comparison confirmed the restored header, dark framing, violet highlight language, compact seat details, and quiet control styling align with the source direction. No blocking visual issue remained.
4. Replaced the fixed 10×17 model with a screen-relative projection of the live map. A follow-up fix removed the fixed screen height that could make narrow detected screens appear square.
5. Removed the overview selection ring from the seated POV and adjusted camera height, position, gaze target, and field of view to read as a person sitting in the chosen seat.
6. Added low-level amber pillar lighting along both auditorium walls for clearer spatial orientation in the seated view.
7. Simplified the selected-seat details, increased small-text legibility, and made the favourite control a labelled pressed-state toggle.
8. Added eased popup, content-card, control and camera transitions with a reduced-motion fallback.

## Follow-up polish

- P3: a later product pass can reintroduce the earlier “natural gaze” explanation and mini seat map as optional expandable details without reducing the 3D viewport.

## Final result

passed
