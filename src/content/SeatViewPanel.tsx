import { useCallback, useEffect, useState } from 'react';
import { Armchair, ArrowLeft, ArrowRight, Heart, Lightbulb, LightbulbOff, Maximize2, Minimize2, Radio, X } from 'lucide-react';
import type { SeatMapGeometry, SeatPosition, ViewAssessment } from '../shared/types';
import { Theatre3D } from './Theatre3D';

type Props = { seat: SeatPosition | null; assessment: ViewAssessment | null; map: SeatMapGeometry | null; movieTitle: string; onClose: () => void };

function seatCopy(seat: SeatPosition) {
  const row = seat.id.match(/row\s*([a-z0-9]+)/i)?.[1]?.toUpperCase();
  const column = seat.id.match(/(?:column|seat)\s*(\d+)/i)?.[1];
  return { row: row ?? String.fromCharCode(65 + Math.min(25, seat.row)), number: column ?? String(Math.max(1, Math.round(seat.column) + 1)) };
}
function viewScore(assessment: ViewAssessment) {
  const centre = 1 - Math.min(1, Math.abs(assessment.lateralProgress));
  const rowBalance = 1 - Math.abs(assessment.rowProgress - .56);
  return Math.min(99, Math.round(68 + centre * 19 + rowBalance * 11));
}
function viewLabel(assessment: ViewAssessment) {
  if (Math.abs(assessment.lateralProgress) < .18 && assessment.rowProgress > .32 && assessment.rowProgress < .76) return 'Excellent centre view';
  if (assessment.rowProgress < .25) return 'Immersive front-row view';
  if (assessment.rowProgress > .78) return 'Wide elevated view';
  return assessment.lateralProgress < 0 ? 'Left-side perspective' : 'Right-side perspective';
}
export function SeatViewPanel({ seat, assessment, map, movieTitle, onClose }: Props) {
  const [minimised, setMinimised] = useState(false);
  const [mode, setMode] = useState<'overview' | 'seat'>(seat ? 'seat' : 'overview');
  const [seatReady, setSeatReady] = useState(false);
  const [favourite, setFavourite] = useState(false);
  const [lightsOn, setLightsOn] = useState(false);
  const onSeatReady = useCallback((ready: boolean) => setSeatReady(ready), []);
  useEffect(() => { setMinimised(false); setMode(seat ? 'seat' : 'overview'); setSeatReady(false); setFavourite(false); }, [seat?.id]);
  const seatDetails = seat ? seatCopy(seat) : null;
  const score = assessment ? viewScore(assessment) : null;
  if (minimised) return <button className="sv-launch" onClick={() => setMinimised(false)}><Armchair /> Open 3D seat view</button>;

  return <aside className={`sv-panel${!seat ? ' is-map-only' : ''}`} aria-live="polite">
    <nav className="sv-nav" aria-label="SeatPeekr navigation">
      <div className="sv-brand"><strong>SeatPeekr</strong><small>{seatDetails ? `Row ${seatDetails.row} · seat ${seatDetails.number}` : '3D cinema perspective'}</small></div>
      <div className="sv-nav-actions"><span className="sv-live"><Radio /> Live map</span><button onClick={() => setMinimised(true)} aria-label="Minimise"><Minimize2 /></button><button onClick={onClose} aria-label="Close"><X /></button></div>
    </nav>
    <section className={`sv-stage${lightsOn ? ' is-lights-on' : ''}`} aria-label="3D theatre preview">
      <Theatre3D assessment={assessment} map={map} mode={mode} movieTitle={movieTitle} lightsOn={lightsOn} onSeatReady={onSeatReady} />
      <div className="sv-stage-copy"><span>{mode === 'seat' && seatDetails ? `View from Row ${seatDetails.row} · seat ${seatDetails.number}` : '3D auditorium'}</span><strong>{movieTitle}</strong></div>
      <button className={`sv-light-toggle${lightsOn ? ' is-on' : ''}`} onClick={() => setLightsOn((value) => !value)} aria-pressed={lightsOn} aria-label={`Turn theatre lights ${lightsOn ? 'off' : 'on'}`}>
        {lightsOn ? <Lightbulb /> : <LightbulbOff />}
        <span>Lights {lightsOn ? 'on' : 'off'}</span>
      </button>
      <div className="sv-stage-hint">{mode === 'overview' ? 'Drag to rotate · Scroll to zoom' : seatReady ? 'Drag to look around · Scroll to zoom' : 'Moving to your seat…'}</div>
      <div className="sv-view-switch" role="toolbar" aria-label="3D view controls">
        <button className={mode === 'overview' ? 'is-active' : ''} onClick={() => setMode('overview')} aria-pressed={mode === 'overview'}><Maximize2 /><span>Auditorium</span></button>
        <button className={mode === 'seat' ? 'is-active' : ''} onClick={() => seat && setMode('seat')} disabled={!seat} aria-pressed={mode === 'seat'}><Armchair /><span>My seat</span></button>
      </div>
    </section>
    {seat && assessment && seatDetails ? <section className="sv-seat-card" aria-label="Selected seat">
      <div className="sv-seat-card-head"><div><span className="sv-kicker">Selected seat</span><h2>Row {seatDetails.row} · seat {seatDetails.number}</h2><p>{viewLabel(assessment)}</p></div><button className={`sv-favourite${favourite ? ' is-active' : ''}`} onClick={() => setFavourite((value) => !value)} aria-label={favourite ? 'Remove seat from favourites' : 'Save seat to favourites'} aria-pressed={favourite}><Heart /></button></div>
      <div className="sv-seat-stats"><div><span>ROW</span><strong>{seatDetails.row}</strong></div><div><span>SEAT</span><strong>{seatDetails.number}</strong></div><div><span>DISTANCE</span><strong>{assessment.distanceMetres.toFixed(1)}m</strong></div><div><span>VIEW</span><strong>{score}%</strong></div></div>
      <div className="sv-actions">{mode === 'overview' ? <button className="sv-primary" onClick={() => setMode('seat')}>View from this seat <ArrowRight /></button> : <button className="sv-secondary" onClick={() => setMode('overview')}><ArrowLeft /> Back to auditorium</button>}<small>Preview only · continue on the booking page to purchase</small></div>
    </section> : null}
  </aside>;
}
