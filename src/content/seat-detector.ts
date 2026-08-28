import type { MapPoint, MapRect, SeatMapGeometry, SeatPosition } from '../shared/types';

const SEAT_SELECTOR = [
  '[data-seat-id]', '[data-seat]', '[data-testid*="seat" i]',
  '[class*="seat" i]', '[class*="chair" i]', '[aria-label*="seat" i]', '[title*="seat" i]'
].join(',');

const SCREEN_SELECTOR = '[data-screen], [data-testid*="screen" i], [class*="screen" i], [id*="screen" i], [aria-label*="screen" i]';

function cleanMovieTitle(value: string | null | undefined): string | null {
  if (!value) return null;
  const title = value
    .replace(/\s+/g, ' ')
    .replace(/\s*[|\u2022]\s*(?:BookMyShow|District).*$/i, '')
    .replace(/\s+(?:movie tickets|tickets and showtimes|showtimes|cinema tickets).*$/i, '')
    .replace(/^(?:book tickets (?:for|to)|watch)\s+/i, '')
    .trim();
  if (title.length < 2 || title.length > 80) return null;
  if (/^(?:choose your seats?|select seats?|seat selection|checkout|booking|cinema|auditorium|screen|home)$/i.test(title)) return null;
  return title;
}

/** Best-effort movie context from common ticketing-page metadata and headings. */
export function detectMovieTitle(): string {
  const explicit = document.querySelector<HTMLElement>('[data-movie-title], [data-movie-name]');
  const explicitValue = explicit?.dataset.movieTitle ?? explicit?.dataset.movieName ?? explicit?.textContent;
  const candidates = [
    explicitValue,
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content,
    document.querySelector<HTMLMetaElement>('meta[name="twitter:title"]')?.content,
    document.querySelector<HTMLElement>('[data-testid*="movie-title" i], [class*="movieTitle" i], [class*="movie-name" i]')?.textContent,
    ...[...document.querySelectorAll<HTMLElement>('h1, h2')].slice(0, 6).map((heading) => heading.textContent),
    document.title,
  ];
  for (const candidate of candidates) {
    const title = cleanMovieTitle(candidate);
    if (title) return title;
  }
  return 'Now showing';
}

function isRendered(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return rect.width > 0 && rect.height > 0 &&
    style.display !== 'none' && style.visibility !== 'hidden';
}

function isSeatSized(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  // Exclude layout wrappers matched by broad class names such as "seat".
  return isRendered(element) && rect.width > 8 && rect.height > 8 &&
    rect.width <= 90 && rect.height <= 90;
}

function preferSeatTile(current: HTMLElement, candidate: HTMLElement): HTMLElement {
  const score = (element: HTMLElement) => {
    const text = element.textContent?.trim() ?? '';
    return (/^\d{1,3}$/.test(text) ? 8 : 0)
      + (element.dataset.seatId || element.dataset.seat ? 4 : 0)
      + (element.matches('button, [role="button"]') ? 2 : 0);
  };
  return score(candidate) > score(current) ? candidate : current;
}

/**
 * Keep one physical tile per on-page position. Ticketing sites commonly put
 * a clickable seat, its visual frame, and its number in separately-sized
 * nested nodes; deduplicating only by rectangle lets all three become seats
 * in the preview map.
 */
function uniquePhysicalSeats(elements: HTMLElement[]): HTMLElement[] {
  const tiles = new Map<string, HTMLElement>();
  for (const element of elements) {
    const rect = element.getBoundingClientRect();
    const key = [
      Math.round(rect.left + rect.width / 2),
      Math.round(rect.top + rect.height / 2),
    ].join(':');
    const existing = tiles.get(key);
    tiles.set(key, existing ? preferSeatTile(existing, element) : element);
  }
  return [...tiles.values()];
}

export function findSeatElements(): HTMLElement[] {
  // District gives each physical tile a stable semantic label containing its
  // row and column. Use that element directly: its surrounding tooltip and
  // layout wrappers also contain "seat" in their generated class names and
  // would otherwise produce two or three preview tiles per real seat.
  if (location.hostname.includes('district.in')) {
    return [...document.querySelectorAll<HTMLElement>('[aria-label*="seat" i][aria-label*="row" i][aria-label*="column" i]')]
      .filter(isSeatSized);
  }
  const namedSeats = [...document.querySelectorAll<HTMLElement>(SEAT_SELECTOR)];
  const nestedTiles = [...document.querySelectorAll<HTMLElement>([
    '[class*="seat" i] button', '[class*="seat" i] [role="button"]',
    '[class*="layout" i] button', '[class*="layout" i] [role="button"]',
  ].join(','))].filter((element) => /^\d{1,3}$/.test(element.textContent?.trim() ?? ''));
  const bookMyShowTiles = location.hostname.includes('bookmyshow.com')
    ? [...document.querySelectorAll<HTMLElement>('[role="button"], button, [class*="layout" i] *')]
      .filter((element) => /^\d{1,3}$/.test(element.textContent?.trim() ?? ''))
    : [];
  // Deliberately scan the entire currently rendered map. Do not cap this list:
  // lower sections appear later in DOM order on large cinema layouts.
  return uniquePhysicalSeats([...new Set([...namedSeats, ...nestedTiles, ...bookMyShowTiles])].filter(isSeatSized));
}

/** Geometry for the currently visible map before the customer chooses a seat. */
export function getVisibleSeatMap(seats = findSeatElements()): SeatMapGeometry | null {
  const mapSeats = uniquePhysicalSeats(seats);
  if (!mapSeats.length) return null;
  return createMapGeometry(
    mapSeats.map((node) => ({ rect: node.getBoundingClientRect(), label: node.textContent?.trim() ?? '' })),
    mapSeats[0].getBoundingClientRect(),
    screenRect(),
  );
}

function screenRect(): DOMRect | null {
  const candidates = [...document.querySelectorAll<HTMLElement>(SCREEN_SELECTOR)].filter(isRendered);
  // District's footer repeats a fixed "SCREEN THIS WAY" legend while its
  // actual map contains an image marking the physical screen. Prefer that
  // image so the preview preserves the same width, offset and row spacing.
  const districtScreen = location.hostname.includes('district.in')
    ? candidates.find((element) => element.matches('img[class*="screenImg" i]'))
    : null;
  return districtScreen?.getBoundingClientRect() ?? candidates
    .map((element) => element.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? null;
}

function rectSnapshot(rect: DOMRect): MapRect {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function centre(rect: DOMRect): MapPoint {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function createMapGeometry(seats: { rect: DOMRect; label?: string }[], selectedRect: DOMRect, detectedScreen: DOMRect | null): SeatMapGeometry {
  const points = seats.map(({ rect }) => centre(rect));
  const selectedPoint = centre(selectedRect);
  // Use the physical tile edges for the map bounds. Using only tile centres
  // clips the first/last seat in every row and changes the proportions of
  // aisles and section gaps when the map is rendered in the preview.
  const seatLeft = Math.min(...seats.map(({ rect }) => rect.left));
  const seatTop = Math.min(...seats.map(({ rect }) => rect.top));
  const seatRight = Math.max(...seats.map(({ rect }) => rect.right));
  const seatBottom = Math.max(...seats.map(({ rect }) => rect.bottom));
  const seatWidth = Math.max(1, seatRight - seatLeft);
  const seatHeight = Math.max(1, seatBottom - seatTop);
  // The booking maps in scope place the physical screen below their seats.
  const screen = detectedScreen ?? new DOMRect(seatLeft, seatBottom + Math.max(4, seatHeight * .04), seatWidth, Math.max(4, seatHeight * .04));
  const left = Math.min(seatLeft, screen.left);
  const top = Math.min(seatTop, screen.top);
  const right = Math.max(seatRight, screen.right);
  const bottom = Math.max(seatBottom, screen.bottom);
  const bounds = { left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
  const normalise = (point: MapPoint): MapPoint => ({ x: (point.x - bounds.left) / bounds.width, y: (point.y - bounds.top) / bounds.height });
  const screenCentre = centre(screen);
  const averageSeat = points.reduce((sum, point) => ({ x: sum.x + point.x / points.length, y: sum.y + point.y / points.length }), { x: 0, y: 0 });
  // A screen's long side defines its face. Point the normal towards the audience.
  const axis = screen.width >= screen.height ? { x: 0, y: 1 } : { x: 1, y: 0 };
  const toAudience = { x: averageSeat.x - screenCentre.x, y: averageSeat.y - screenCentre.y };
  const sign = axis.x * toAudience.x + axis.y * toAudience.y >= 0 ? 1 : -1;
  return {
    bounds,
    seats: points.map(normalise),
    tiles: seats.map(({ rect, label }) => ({ left: (rect.left - bounds.left) / bounds.width, top: (rect.top - bounds.top) / bounds.height, width: rect.width / bounds.width, height: rect.height / bounds.height, label: label?.slice(0, 3) ?? '' })),
    selected: normalise(selectedPoint),
    screen: { left: (screen.left - left) / bounds.width, top: (screen.top - top) / bounds.height, width: screen.width / bounds.width, height: screen.height / bounds.height },
    audienceNormal: { x: axis.x * sign, y: axis.y * sign },
    screenDetected: Boolean(detectedScreen),
  };
}

/** Finds a ticketing site's currently selected seat without changing it. */
export function findSelectedSeatElement(seats = findSeatElements()): HTMLElement | null {
  // A booking UI often includes a small coloured "Selected" legend tile. It
  // can match our broad seat selector and colour heuristic, but it is not a
  // selectable seat. Only accept nodes that sit in a repeated seat-grid row.
  const isMapSeat = (seat: HTMLElement) => {
    const rect = seat.getBoundingClientRect();
    const tolerance = Math.max(12, rect.height * 1.5);
    return seats.filter((candidate) => {
      const candidateRect = candidate.getBoundingClientRect();
      return Math.abs(candidateRect.top - rect.top) < tolerance;
    }).length >= 3;
  };
  return seats.find((seat) => isMapSeat(seat) && (() => {
    const state = [
      seat.className,
      seat.getAttribute('aria-selected'),
      seat.dataset.selected,
      seat.dataset.state,
    ].filter(Boolean).join(' ');
    return seat.getAttribute('aria-selected') === 'true' || /\b(selected|chosen)\b/i.test(state);
  })()) ?? seats.find((seat) => isMapSeat(seat) && (() => {
    // BookMyShow's current map marks a selected seat with a filled green tile,
    // without reliably exposing a semantic selected attribute.
    const { width, height } = seat.getBoundingClientRect();
    if (width > 64 || height > 64) return false;
    // Some sites paint the selected colour on a nested span instead of the
    // clickable seat node, so inspect the small visual subtree as well.
    const visualNodes = [seat, ...seat.querySelectorAll<HTMLElement>('*')].slice(0, 12);
    return visualNodes.some((node) => {
      const rgb = getComputedStyle(node).backgroundColor.match(/\d+/g)?.map(Number);
      if (!rgb) return false;
      const [red, green, blue, alpha = 255] = rgb;
      if (alpha === 0) return false;
      const isGreenSelection = green > 80 && green > red * 1.25 && green > blue * 1.25;
      // District uses a filled violet/blue tile for selection, while
      // BookMyShow commonly uses filled green.
      const isVioletSelection = blue > 90 && blue > red * 1.25 && blue > green * 1.2;
      return isGreenSelection || isVioletSelection;
    });
  })()) ?? null;
}

/** Restrict broad document matches to the connected multi-row map around the chosen tile. */
function seatsInSelectedMap(selected: HTMLElement, seats: HTMLElement[]): HTMLElement[] {
  const selectedRect = selected.getBoundingClientRect();
  const rowTolerance = Math.max(12, selectedRect.height * 1.5);
  const groups = new Map<number, HTMLElement[]>();
  for (const seat of seats) {
    const rowKey = Math.round(seat.getBoundingClientRect().top / rowTolerance) * rowTolerance;
    groups.set(rowKey, [...(groups.get(rowKey) ?? []), seat]);
  }
  // Genuine booking rows have several physical seats; dates, showtimes and
  // quantity controls normally do not. Keep only rows connected to the row
  // containing the clicked/selected tile.
  const rows = [...groups.entries()]
    .map(([top, nodes]) => ({ top, nodes }))
    .filter(({ nodes }) => nodes.length >= 3)
    .sort((a, b) => a.top - b.top);
  const selectedRow = rows.findIndex(({ top }) => Math.abs(selectedRect.top - top) < rowTolerance);
  if (selectedRow < 0) return seats;
  const connected = [rows[selectedRow]];
  const maxGap = Math.max(105, selectedRect.height * 5);
  const selectedLeft = Math.min(...rows[selectedRow].nodes.map((seat) => seat.getBoundingClientRect().left));
  const selectedRight = Math.max(...rows[selectedRow].nodes.map((seat) => seat.getBoundingClientRect().right));
  const sharesSeatColumns = ({ nodes }: { nodes: HTMLElement[] }) => {
    const left = Math.min(...nodes.map((seat) => seat.getBoundingClientRect().left));
    const right = Math.max(...nodes.map((seat) => seat.getBoundingClientRect().right));
    return Math.min(selectedRight, right) - Math.max(selectedLeft, left) >= Math.min(30, selectedRect.width * 1.2);
  };
  for (let index = selectedRow - 1; index >= 0 && rows[index + 1].top - rows[index].top <= maxGap && sharesSeatColumns(rows[index]); index--) connected.push(rows[index]);
  for (let index = selectedRow + 1; index < rows.length && rows[index].top - rows[index - 1].top <= maxGap && sharesSeatColumns(rows[index]); index++) connected.push(rows[index]);
  const candidates = connected.flatMap(({ nodes }) => nodes);
  return candidates.length >= 8 ? uniquePhysicalSeats(candidates) : seats;
}

export function getSeatPosition(element: HTMLElement, seats = findSeatElements()): SeatPosition | null {
  // District's semantic selector is already scoped to the complete physical
  // auditorium. Keep all pricing sections and their large vertical gaps;
  // connected-row filtering would incorrectly collapse the map to one tier.
  const mapSeats = location.hostname.includes('district.in')
    ? uniquePhysicalSeats(seats)
    : seatsInSelectedMap(element, seats);
  const indexed = mapSeats.map((node, index) => ({ node, index, rect: node.getBoundingClientRect() }));
  const elementRect = element.getBoundingClientRect();
  const elementCenterX = elementRect.left + elementRect.width / 2;
  const elementCenterY = elementRect.top + elementRect.height / 2;
  // A click often lands on a nested label. Resolve it to the matching physical
  // tile even if that label was removed during duplicate-node cleanup.
  const target = indexed.find(({ node }) => node === element)
    ?? indexed.find(({ rect }) => elementCenterX >= rect.left && elementCenterX <= rect.right && elementCenterY >= rect.top && elementCenterY <= rect.bottom)
    ?? null;
  if (!target) return null;
  const rowTolerance = Math.max(12, target.rect.height * 1.5);
  const screen = screenRect();
  const screenCenterY = screen ? screen.top + screen.height / 2 : 0;
  const rowCenters = [...new Set(indexed.map(({ rect }) => Math.round(rect.top / rowTolerance) * rowTolerance))]
    .sort((a, b) => {
      // Physical position is the source of truth: the row closest to the
      // screen is the first/lowest row, and every row farther away is one
      // higher step. This works whether the map draws the screen above,
      // below, left, or right of the seating block.
      if (screen) return Math.abs(a - screenCenterY) - Math.abs(b - screenCenterY);
      return b - a;
    });
  const detectedRow = rowCenters.findIndex((center) => Math.abs(target.rect.top - center) < rowTolerance);
  const row = detectedRow;
  const rowCount = rowCenters.length;
  const rowSeats = indexed.filter(({ rect }) => Math.abs(rect.top - rowCenters[detectedRow]) < rowTolerance).sort((a, b) => a.rect.left - b.rect.left);
  const leftMost = Math.min(...indexed.map(({ rect }) => rect.left + rect.width / 2));
  const rightMost = Math.max(...indexed.map(({ rect }) => rect.left + rect.width / 2));
  const columnCount = Math.max(...rowCenters.map((center) => indexed.filter(({ rect }) => Math.abs(rect.top - center) < rowTolerance).length));
  const horizontalProgress = rightMost === leftMost ? 0.5 : ((target.rect.left + target.rect.width / 2) - leftMost) / (rightMost - leftMost);
  const map = createMapGeometry(indexed, target.rect, screen);
  return {
    id: element.dataset.seatId || element.dataset.seat || element.getAttribute('aria-label') || `seat-${target.index + 1}`,
    row, column: horizontalProgress * Math.max(0, columnCount - 1), rowCount,
    columnCount,
    rect: target.rect,
    map,
  };
}

/** Resolve the physical tile beneath a click when its nested DOM has no seat selector. */
export function getSeatPositionAtPoint(x: number, y: number, seats = findSeatElements()): SeatPosition | null {
  const tile = seats.filter((seat) => {
    const rect = seat.getBoundingClientRect();
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }).sort((a, b) => {
    const aRect = a.getBoundingClientRect();
    const bRect = b.getBoundingClientRect();
    // Prefer the smallest matching physical tile, not its seat-map wrapper.
    return aRect.width * aRect.height - bRect.width * bRect.height;
  })[0];
  return tile ? getSeatPosition(tile, seats) : null;
}
