export type SeatPosition = {
  id: string;
  row: number;
  column: number;
  rowCount: number;
  columnCount: number;
  rect: DOMRect;
  map: SeatMapGeometry;
};

export type MapPoint = { x: number; y: number };

export type MapRect = { left: number; top: number; width: number; height: number };

export type MapSeatTile = MapRect & { label: string };

export type SeatMapGeometry = {
  /** Bounds of the currently visible ticket-map content, in page pixels. */
  bounds: MapRect;
  /** Centre point of every physical seat, normalized into bounds (0…1). */
  seats: MapPoint[];
  /** Actual visible seat-tile layout and labels from the booking page. */
  tiles: MapSeatTile[];
  selected: MapPoint;
  /** Detected screen/stage rectangle normalized into bounds. */
  screen: MapRect;
  /** Direction from the screen towards the audience. */
  audienceNormal: MapPoint;
  screenDetected: boolean;
};

export type ViewAssessment = {
  screenScale: number;
  horizontalAngle: number;
  /** Signed angle to the screen centre: positive means looking upward. */
  verticalAngle: number;
  distanceMetres: number;
  elevationMetres: number;
  eyeHeightMetres: number;
  rowProgress: number;
  lateralProgress: number;
  /** Signed angle from the auditorium's normal forward direction to the screen. */
  heading: number;
  /** Selected-seat displacement across the screen, normalized to the map width. */
  screenLateralOffset: number;
  screenDetected: boolean;
  map: SeatMapGeometry;
  placement: 'front' | 'middle' | 'rear';
  reason: string;
};
