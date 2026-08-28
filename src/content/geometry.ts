import { DEFAULT_AUDITORIUM } from '../shared/auditorium-profiles';
import type { SeatPosition, ViewAssessment } from '../shared/types';

export function assessSeat(seat: SeatPosition): ViewAssessment {
  const { map } = seat;
  const screenCentre = { x: map.screen.left + map.screen.width / 2, y: map.screen.top + map.screen.height / 2 };
  const toScreen = { x: screenCentre.x - map.selected.x, y: screenCentre.y - map.selected.y };
  const distanceMap = Math.max(0.001, Math.hypot(toScreen.x, toScreen.y));
  const forward = { x: -map.audienceNormal.x, y: -map.audienceNormal.y };
  const dot = forward.x * toScreen.x + forward.y * toScreen.y;
  // Build a viewer-relative right vector. This works whether the ticketing
  // map draws the screen above, below, left, or right of its seating block.
  const viewerRight = { x: -forward.y, y: forward.x };
  // `toScreen` points back toward the screen centre, so its lateral sign is
  // opposite the selected seat's position. Flip it for the preview: a seat
  // on the right must highlight the right side, and vice versa.
  const lateral = -(viewerRight.x * toScreen.x + viewerRight.y * toScreen.y);
  const heading = Math.atan2(lateral, dot) * 180 / Math.PI;
  const lateralProgress = Math.max(-1, Math.min(1, heading / 45));
  // Row order is calculated from the screen-facing edge in seat-detector.
  // Keep this discrete so every first-row seat is at ground elevation.
  const rowProgress = seat.rowCount < 2 ? 0 : seat.row / (seat.rowCount - 1);
  const distanceMetres = DEFAULT_AUDITORIUM.firstRowDistanceMetres + seat.row * DEFAULT_AUDITORIUM.rowSpacingMetres;
  // Treat each row as one additional riser: x, x + 1, x + 2, and so on.
  // `seat.row` starts at zero for the row closest to the screen.
  const elevationMetres = seat.row * DEFAULT_AUDITORIUM.rowRiseMetres;
  const eyeHeightMetres = DEFAULT_AUDITORIUM.seatedEyeHeightMetres + elevationMetres;
  const screenCentreHeight = DEFAULT_AUDITORIUM.screenBottomMetres + DEFAULT_AUDITORIUM.screenHeightMetres / 2;
  // A raised row naturally looks less upward (and eventually slightly down)
  // at the fixed screen centre.
  const verticalAngle = Math.atan2(screenCentreHeight - eyeHeightMetres, distanceMetres) * 180 / Math.PI;
  const horizontalAngle = heading;
  const screenSpan = Math.max(map.screen.width, map.screen.height * (map.bounds.height / map.bounds.width));
  const screenScale = Math.max(0.46, Math.min(1.5, screenSpan / distanceMap * 2.1));
  const placement = rowProgress < 0.35 ? 'front' : rowProgress > 0.7 ? 'rear' : 'middle';
  const centred = Math.abs(lateralProgress) <= 0.2;
  const reason = placement === 'middle' && centred
    ? 'Balanced: a middle row with a centred sightline.'
    : placement === 'front'
      ? 'Front / low: the screen will feel larger and sit above your eye line.'
      : placement === 'rear'
        ? 'Rear / raised: a smaller, more level view from higher seating.'
        : 'Off-angle: the screen shifts across your forward view.';
  return { screenScale, horizontalAngle, verticalAngle, eyeHeightMetres, heading, screenLateralOffset: lateralProgress, distanceMetres, elevationMetres, rowProgress, lateralProgress, screenDetected: map.screenDetected, map, placement, reason };
}
