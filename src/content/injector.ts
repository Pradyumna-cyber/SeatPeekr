import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { assessSeat } from './geometry';
import { SeatViewPanel } from './SeatViewPanel';
import { detectMovieTitle, findSeatElements, findSelectedSeatElement, getSeatPosition, getSeatPositionAtPoint, getVisibleSeatMap } from './seat-detector';
import type { SeatMapGeometry, SeatPosition } from '../shared/types';
import panelCss from './panel.css?inline';

const HOST_ID = 'seat-view-extension-host';
let root: Root | null = null;
let currentSeat: SeatPosition | null = null;
let currentMap: SeatMapGeometry | null = null;
let currentMovieTitle = 'Now showing';
let pendingSeat: SeatPosition | null = null;
let pendingSeatUntil = 0;
let deselectionRequested = false;
let selectionObserver: MutationObserver | null = null;
let selectionSyncTimer: number | null = null;

function render() {
  root?.render(createElement(SeatViewPanel, {
    seat: currentSeat,
    assessment: currentSeat ? assessSeat(currentSeat) : null,
    map: currentSeat?.map ?? currentMap,
    movieTitle: currentMovieTitle,
    onClose: close,
  }));
}
function syncSelectedSeat() {
  const seats = findSeatElements();
  currentMovieTitle = detectMovieTitle();
  currentMap = getVisibleSeatMap(seats);
  const selectedSeat = findSelectedSeatElement(seats);
  const position = selectedSeat ? getSeatPosition(selectedSeat, seats) : null;
  if (position) {
    // The booking page has committed its own selected state.
    currentSeat = position;
    pendingSeat = null;
    pendingSeatUntil = 0;
    deselectionRequested = false;
  } else if (deselectionRequested && Date.now() >= pendingSeatUntil) {
    // A second click on the same tile was confirmed by the booking page.
    currentSeat = null;
    pendingSeat = null;
    pendingSeatUntil = 0;
    deselectionRequested = false;
  } else if (pendingSeat || currentSeat) {
    // Sites commonly clear/rebuild a tile before painting the new selected
    // class. Hold the user's click through that brief transition.
    currentSeat = pendingSeat ?? currentSeat;
  } else {
    // No selected tile remains after the transition: return to the live map.
    currentSeat = null;
    pendingSeat = null;
    pendingSeatUntil = 0;
  }
  if (root) render();
}

function startSeatMapObserver() {
  selectionObserver?.disconnect();
  selectionObserver = new MutationObserver(() => {
    if (!root) return;
    if (selectionSyncTimer !== null) window.clearTimeout(selectionSyncTimer);
    // Ticketing sites often update the selected class just after the click.
    selectionSyncTimer = window.setTimeout(syncSelectedSeat, 140);
  });
  selectionObserver.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'aria-selected', 'data-selected', 'data-state'],
  });
}

function close() {
  document.getElementById(HOST_ID)?.remove();
  selectionObserver?.disconnect(); selectionObserver = null;
  if (selectionSyncTimer !== null) window.clearTimeout(selectionSyncTimer);
  selectionSyncTimer = null; root = null; currentSeat = null; pendingSeat = null; pendingSeatUntil = 0; deselectionRequested = false;
}
function open() {
  if (root) { render(); return; }
  // The user has opened SeatPeekr, so scan only the current visible map.
  const seats = findSeatElements();
  currentMovieTitle = detectMovieTitle();
  currentMap = getVisibleSeatMap(seats);
  const selectedSeat = findSelectedSeatElement(seats);
  // Keep a valid click captured before the panel opens. Some booking sites
  // paint selection state inside an inaccessible nested node, so a fresh scan
  // can legitimately return nothing for a short time.
  const detectedPosition = selectedSeat ? getSeatPosition(selectedSeat, seats) : null;
  if (detectedPosition) currentSeat = detectedPosition;
  const host = document.createElement('div'); host.id = HOST_ID; host.style.all = 'initial';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style'); style.textContent = panelCss; shadow.append(style);
  const mount = document.createElement('div'); shadow.append(mount); document.documentElement.append(host);
  root = createRoot(mount); render(); startSeatMapObserver();
}

function selectSeat(event: Event) {
  const target = event.target instanceof HTMLElement ? event.target : null;
  // Some BookMyShow tiles contain nested labels. Pick the nearest small
  // seat-shaped ancestor rather than a larger "seat layout" wrapper.
  const ancestors: HTMLElement[] = [];
  for (let node = target; node; node = node.parentElement) ancestors.push(node);
  const element = ancestors.find((node) => {
    const rect = node.getBoundingClientRect();
    return rect.width <= 90 && rect.height <= 90 && node.matches('[data-seat-id], [data-seat], [data-testid*="seat" i], [class*="seat" i], [class*="chair" i], [aria-label*="seat" i], [title*="seat" i], [role="button"], button');
  }) ?? null;
  const seats = findSeatElements();
  currentMap = getVisibleSeatMap(seats);
  // Raw click geometry is the source of truth: ticket sites use nested
  // wrappers whose data attributes can describe a different seat tile.
  const position = (event instanceof MouseEvent ? getSeatPositionAtPoint(event.clientX, event.clientY, seats) : null)
    ?? (element ? getSeatPosition(element, seats) : null);
  // Capture the booking-page choice even when SeatPeekr has not yet been opened.
  if (position) {
    const isCurrentSeat = currentSeat &&
      Math.abs(currentSeat.rect.left - position.rect.left) < 2 &&
      Math.abs(currentSeat.rect.top - position.rect.top) < 2;
    if (isCurrentSeat) {
      // Treat clicking the currently previewed tile as an explicit deselect.
      // This remains reliable even when the booking site has no semantic
      // selected class after its UI animation completes.
      deselectionRequested = true;
      pendingSeat = null;
      pendingSeatUntil = Date.now() + 450;
    } else {
      deselectionRequested = false;
      currentSeat = position;
      pendingSeat = position;
      pendingSeatUntil = Date.now() + 900;
    }
    if (root) render();
    // Re-read after the booking page commits its own selected-seat state.
    window.setTimeout(() => { if (root) syncSelectedSeat(); }, 140);
    // Confirm either the committed selection or a real deselection after the
    // booking UI has completed its visual state transition.
    window.setTimeout(() => { if (root) syncSelectedSeat(); }, 960);
  }
}

const control = document.createElement('button');
control.textContent = 'SeatPeekr'; control.type = 'button'; control.setAttribute('aria-label', 'Open SeatPeekr');
Object.assign(control.style, { position: 'fixed', right: '18px', bottom: '18px', zIndex: '2147483646', border: '0', borderRadius: '999px', padding: '11px 15px', background: '#6246ea', color: '#fff', font: '600 14px system-ui', cursor: 'pointer', boxShadow: '0 4px 16px #0005' });
control.addEventListener('click', open);
document.documentElement.append(control);
document.addEventListener('click', selectSeat, true);
// Chrome leaves old content scripts alive until their tab is refreshed after
// an extension reload. Runtime access in that short stale window can throw.
try {
  chrome.runtime?.onMessage?.addListener((message) => {
    if (typeof message === 'object' && message !== null && (message as { type?: string }).type === 'SEAT_VIEW_OPEN') open();
  });
} catch {
  // The refreshed page receives a fresh content script and listener.
}
