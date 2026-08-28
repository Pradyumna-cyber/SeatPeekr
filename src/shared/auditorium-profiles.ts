/** Deliberately broad defaults until a venue provides calibrated room geometry. */
export const DEFAULT_AUDITORIUM = {
  screenWidthMetres: 12,
  screenBottomMetres: 1.1,
  screenHeightMetres: 6.75,
  firstRowDistanceMetres: 5.5,
  rowSpacingMetres: 1.05,
  // Stadium-style cinema rows rise by roughly one full riser per row. This
  // cumulative step is what changes the viewer's vertical sightline.
  rowRiseMetres: 0.35,
  seatedEyeHeightMetres: 1.15,
  seatSpacingMetres: 0.55,
  maxHalfWidthMetres: 5.5,
} as const;
