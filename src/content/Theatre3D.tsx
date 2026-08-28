import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { MapPoint, SeatMapGeometry, ViewAssessment } from '../shared/types';

type Props = {
  assessment: ViewAssessment | null;
  map: SeatMapGeometry | null;
  mode: 'overview' | 'seat';
  movieTitle: string;
  lightsOn: boolean;
  onSeatReady?: (ready: boolean) => void;
};

type ProjectedSeat = {
  point: MapPoint;
  lateral: number;
  depth: number;
  row: number;
  position: THREE.Vector3;
};

type ProjectedRow = { seats: ProjectedSeat[]; index: number };
type ModelLayout = { seats: ProjectedSeat[]; rows: ProjectedRow[]; screenWidth: number; screenHeight: number };

// A lower, offset overview preserves visible overlap between row levels. A
// centred bird's-eye camera visually flattened even correctly stepped rows.
const OVERVIEW_POSITION = new THREE.Vector3(8.8, 6.8, 17.2);
const OVERVIEW_TARGET = new THREE.Vector3(0, 1.45, -1.4);
// Preview scale selected from the approved stepped-row reference. This is a
// visual auditorium profile, not a construction or egress specification.
const CINEMA_ROW_RISE_METRES = .42;
const SEAT_SCREEN_TARGET_Y = 3.55;

function median(values: number[]) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function fallbackMap(): SeatMapGeometry {
  const seats: MapPoint[] = [];
  const tiles: SeatMapGeometry['tiles'] = [];
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 14; column++) {
      const point = { x: .12 + column * .058, y: .12 + row * .085 };
      seats.push(point);
      tiles.push({ left: point.x - .018, top: point.y - .018, width: .036, height: .036, label: '' });
    }
  }
  return { bounds: { left: 0, top: 0, width: 1, height: 1 }, seats, tiles, selected: seats[0], screen: { left: .1, top: .9, width: .8, height: .03 }, audienceNormal: { x: 0, y: -1 }, screenDetected: false };
}

function geometryKey(map: SeatMapGeometry | null) {
  if (!map) return 'fallback';
  const tileShape = map.tiles.map((tile) => `${tile.left.toFixed(3)}:${tile.top.toFixed(3)}:${tile.width.toFixed(3)}:${tile.height.toFixed(3)}`).join('|');
  return `${map.tiles.length};${map.audienceNormal.x.toFixed(2)}:${map.audienceNormal.y.toFixed(2)};${map.screen.left.toFixed(3)}:${map.screen.top.toFixed(3)}:${map.screen.width.toFixed(3)}:${map.screen.height.toFixed(3)};${tileShape}`;
}

/**
 * Project the booking site's normalized 2D map into a screen-relative room.
 * This keeps real row lengths, offsets, missing seats, aisles and section gaps.
 */
function projectMap(sourceMap: SeatMapGeometry): ModelLayout {
  const map = sourceMap.tiles.length ? sourceMap : fallbackMap();
  const normalLength = Math.hypot(map.audienceNormal.x, map.audienceNormal.y) || 1;
  const normal = { x: map.audienceNormal.x / normalLength, y: map.audienceNormal.y / normalLength };
  const right = { x: normal.y, y: -normal.x };
  const screenCentre = { x: map.screen.left + map.screen.width / 2, y: map.screen.top + map.screen.height / 2 };
  const sourceSeats = map.tiles.length
    ? map.tiles.map((tile) => ({
      point: { x: tile.left + tile.width / 2, y: tile.top + tile.height / 2 },
      rowSize: Math.abs(tile.width * normal.x) + Math.abs(tile.height * normal.y),
    }))
    : map.seats.map((point) => ({ point, rowSize: .025 }));

  const projected = sourceSeats.map(({ point, rowSize }) => {
    const delta = { x: point.x - screenCentre.x, y: point.y - screenCentre.y };
    return {
      point,
      lateral: delta.x * right.x + delta.y * right.y,
      depth: delta.x * normal.x + delta.y * normal.y,
      rowSize,
      row: 0,
      position: new THREE.Vector3(),
    };
  }).sort((a, b) => a.depth - b.depth || a.lateral - b.lateral);

  const rowTolerance = Math.max(.008, median(projected.map((seat) => seat.rowSize).filter(Boolean)) * 1.35);
  const rowDepths: number[] = [];
  for (const seat of projected) {
    let row = rowDepths.findIndex((depth) => Math.abs(depth - seat.depth) <= rowTolerance);
    if (row < 0) { row = rowDepths.length; rowDepths.push(seat.depth); }
    seat.row = row;
    rowDepths[row] = (rowDepths[row] + seat.depth) / 2;
  }

  const minLateral = Math.min(...projected.map((seat) => seat.lateral));
  const maxLateral = Math.max(...projected.map((seat) => seat.lateral));
  const minDepth = Math.min(...projected.map((seat) => seat.depth));
  const maxDepth = Math.max(...projected.map((seat) => seat.depth));
  const lateralSpan = Math.max(.001, maxLateral - minLateral);
  const depthSpan = Math.max(.001, maxDepth - minDepth);
  for (const seat of projected) {
    const x = ((seat.lateral - minLateral) / lateralSpan - .5) * 14.8;
    const z = -3 + ((seat.depth - minDepth) / depthSpan) * 15.4;
    seat.position.set(x, seat.row * CINEMA_ROW_RISE_METRES + .18, z);
  }

  const rows = rowDepths.map((_, index) => ({ seats: projected.filter((seat) => seat.row === index), index }));
  const screenSpan = Math.abs(map.screen.width * right.x) + Math.abs(map.screen.height * right.y);
  const screenWidth = Math.max(8, Math.min(14.2, screenSpan / lateralSpan * 14.8));
  // Normalized map coordinates have different X/Y pixel scales. Convert the
  // detected screen back to page pixels, then keep it within real cinema
  // formats so a narrow room never turns the screen into a square.
  const detectedAspect = (map.screen.width * map.bounds.width) /
    Math.max(1, map.screen.height * map.bounds.height);
  const cinemaAspect = Math.max(1.85, Math.min(2.39, detectedAspect || 2.2));
  const screenHeight = screenWidth / cinemaAspect;
  return { seats: projected, rows, screenWidth, screenHeight };
}

function setInstance(mesh: THREE.InstancedMesh, index: number, position: THREE.Vector3, rotationX = 0) {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotationX, 0, 0));
  matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  mesh.setMatrixAt(index, matrix);
}

function createMovieScreenTexture(movieTitle: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 540;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const sky = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  sky.addColorStop(0, '#141a48');
  sky.addColorStop(.42, '#5b245b');
  sky.addColorStop(.72, '#d4643d');
  sky.addColorStop(1, '#f1ba68');
  context.fillStyle = sky;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#101527';
  context.beginPath();
  context.moveTo(0, 430);
  context.lineTo(190, 315);
  context.lineTo(335, 405);
  context.lineTo(520, 270);
  context.lineTo(735, 410);
  context.lineTo(960, 300);
  context.lineTo(1200, 420);
  context.lineTo(1200, 540);
  context.lineTo(0, 540);
  context.fill();
  const bloom = context.createRadialGradient(865, 185, 8, 865, 185, 155);
  bloom.addColorStop(0, '#fff8d4');
  bloom.addColorStop(.16, '#ffd58a');
  bloom.addColorStop(1, '#ff9d5b00');
  context.fillStyle = bloom;
  context.fillRect(690, 10, 350, 350);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const displayTitle = movieTitle.length > 42 ? `${movieTitle.slice(0, 39).trim()}…` : movieTitle;
  let fontSize = 92;
  do {
    context.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
    fontSize -= 4;
  } while (context.measureText(displayTitle).width > 980 && fontSize > 42);
  context.shadowColor = '#000c';
  context.shadowBlur = 20;
  context.fillStyle = '#fffaf0';
  context.fillText(displayTitle, 600, 235);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function Theatre3D({ assessment, map, mode, movieTitle, lightsOn, onSeatReady }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const assessmentRef = useRef(assessment);
  const modeRef = useRef(mode);
  const lightsOnRef = useRef(lightsOn);
  const orbitRef = useRef({ yaw: 0, pitch: 0, zoom: 1 });
  const seatLookRef = useRef({ yaw: 0, pitch: 0, zoom: 1 });
  const targetCameraRef = useRef(OVERVIEW_POSITION.clone());
  const targetLookRef = useRef(OVERVIEW_TARGET.clone());
  const geometry = assessment?.map ?? map;
  const layoutKey = geometryKey(geometry);
  useEffect(() => { assessmentRef.current = assessment; }, [assessment]);
  useEffect(() => {
    modeRef.current = mode;
    if (mode === 'seat') seatLookRef.current = { yaw: 0, pitch: 0, zoom: 1 };
  }, [mode]);
  useEffect(() => { lightsOnRef.current = lightsOn; }, [lightsOn]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const model = projectMap(geometry ?? fallbackMap());
    const rearPlatformRise = Math.max(0, model.rows.length - 1) * CINEMA_ROW_RISE_METRES;
    // Stay inside the side and rear walls while lifting enough to frame the
    // highest platform in rooms with many detected rows.
    const overviewPosition = new THREE.Vector3(8.45, Math.max(7.2, rearPlatformRise + 4.35), 16.2);
    const overviewTarget = new THREE.Vector3(0, Math.max(1.45, rearPlatformRise * .46), -1.4);
    targetCameraRef.current.copy(overviewPosition);
    targetLookRef.current.copy(overviewTarget);
    const scene = new THREE.Scene();
    const roomBackground = new THREE.Color('#080912');
    const roomFog = new THREE.FogExp2('#080912', .022);
    const lightsOnRoomColor = new THREE.Color('#252635');
    const lightsOffRoomColor = new THREE.Color('#05060d');
    const lightsOnBulbColor = new THREE.Color('#fff4cf');
    const lightsOffBulbColor = new THREE.Color('#26232a');
    const lightsOnSconceColor = new THREE.Color('#ffd9a0');
    const lightsOffSconceColor = new THREE.Color('#201c22');
    scene.background = roomBackground;
    scene.fog = roomFog;
    const camera = new THREE.PerspectiveCamera(52, 1, .1, 90);
    camera.position.copy(overviewPosition);
    camera.lookAt(overviewTarget);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    // The panel is compact; 1.5x remains crisp on Retina displays without
    // paying the four-times pixel cost of a 2x WebGL back buffer.
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    // None of the theatre lights cast a shadow map. Keep this path disabled so
    // the renderer does not maintain unused shadow infrastructure.
    renderer.shadowMap.enabled = false;
    host.appendChild(renderer.domElement);

    const hemisphereLight = new THREE.HemisphereLight('#dbe4ff', '#271a20', 1.1);
    scene.add(hemisphereLight);
    const ambientLight = new THREE.AmbientLight('#8793bd', .38);
    scene.add(ambientLight);
    const screenLight = new THREE.RectAreaLight('#f4edcf', 7, model.screenWidth, model.screenHeight);
    screenLight.position.set(0, 4.2, -8.55);
    screenLight.lookAt(0, 2, 2);
    scene.add(screenLight);
    // Reflected projection light is not an auditorium fixture: it keeps nearby
    // seats and walls perceptible when the viewer turns away from the screen,
    // while every house, aisle and pillar light remains truly off.
    const projectionBounceLight = new THREE.PointLight('#aeb9dc', 0, 32, 1.25);
    projectionBounceLight.position.set(0, 4.1, -7.7);
    scene.add(projectionBounceLight);
    const aisleLight = new THREE.PointLight('#6c65ff', 25, 18, 1.4);
    aisleLight.position.set(0, 2.2, 6);
    scene.add(aisleLight);

    // House lights make the auditorium readable before the feature starts.
    // They fade completely for the projected seat preview.
    const houseBulbMaterial = new THREE.MeshBasicMaterial({ color: '#fff0c4' });
    [-3.5, 1.5, 6.5, 11.5].forEach((z) => {
      [-4.7, 0, 4.7].forEach((x) => {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 8), houseBulbMaterial);
        bulb.position.set(x, 7.6, z);
        scene.add(bulb);
      });
    });
    // Twelve visible bulbs are represented by four broad light sources. The
    // previous one-light-per-bulb setup dominated the fragment shader.
    const houseLights = [[-4.6, 1.5], [4.6, 1.5], [-4.6, 8], [4.6, 8]].map(([x, z]) => {
      const light = new THREE.PointLight('#ffe3a2', 0, 15, 1.35);
      light.position.set(x, 7.2, z);
      scene.add(light);
      return light;
    });

    const roomMaterial = new THREE.MeshStandardMaterial({ color: '#171725', roughness: .92 });
    const floorMaterial = new THREE.MeshStandardMaterial({ color: '#202230', roughness: .85 });
    const riserEdgeMaterial = new THREE.MeshStandardMaterial({ color: '#34384a', emissive: '#17192a', emissiveIntensity: .65, roughness: .72 });
    const seatMaterial = new THREE.MeshStandardMaterial({ color: '#3a2234', roughness: .62, metalness: .08 });
    const selectedMaterial = new THREE.MeshBasicMaterial({ color: '#9d7cff', side: THREE.DoubleSide });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(19, .35, 28), floorMaterial);
    floor.position.set(0, -.25, 3);
    floor.receiveShadow = true;
    scene.add(floor);
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(19, 10, .4), roomMaterial);
    rearWall.position.set(0, 5, 17);
    scene.add(rearWall);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(.4, 10, 26), roomMaterial);
    leftWall.position.set(-9.5, 5, 3.5);
    scene.add(leftWall);
    const rightWall = leftWall.clone(); rightWall.position.x = 9.5; scene.add(rightWall);

    // Warm wall pillars give the seated view enough spatial definition while
    // preserving the low-light atmosphere of a cinema auditorium.
    const pillarMaterial = new THREE.MeshStandardMaterial({ color: '#24202a', roughness: .82 });
    const sconceMaterial = new THREE.MeshStandardMaterial({
      color: '#ffd9a0',
      emissive: '#ffad55',
      emissiveIntensity: 3.6,
      roughness: .34,
    });
    [-5.5, 0, 5.5, 11].forEach((z) => {
      [-1, 1].forEach((side) => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(.55, 5.8, .72), pillarMaterial);
        pillar.position.set(side * 9.16, 2.9, z);
        scene.add(pillar);

        const sconce = new THREE.Mesh(new THREE.BoxGeometry(.16, 1.15, .32), sconceMaterial);
        sconce.position.set(side * 8.84, 3.15, z);
        scene.add(sconce);

      });
    });
    // Emissive sconce meshes keep every pillar visibly lit; two wide sources
    // provide their shared wall wash instead of eight separate point lights.
    const wallLights = [-1, 1].map((side) => {
      const light = new THREE.PointLight('#ffbd72', 0, 14, 1.55);
      light.position.set(side * 8.25, 3.3, 3);
      scene.add(light);
      return light;
    });

    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(model.screenWidth + 1, model.screenHeight + 1, .25), new THREE.MeshStandardMaterial({ color: '#050508', roughness: .7 }));
    screenFrame.position.set(0, 4.1, -9);
    scene.add(screenFrame);
    const movieScreenTexture = createMovieScreenTexture(movieTitle);
    const movieScreen = new THREE.Mesh(new THREE.PlaneGeometry(model.screenWidth, model.screenHeight), new THREE.MeshBasicMaterial({ color: '#ffffff', map: movieScreenTexture, toneMapped: false }));
    movieScreen.position.set(0, 4.1, -8.86);
    scene.add(movieScreen);
    const blankScreen = new THREE.Mesh(new THREE.PlaneGeometry(model.screenWidth, model.screenHeight), new THREE.MeshStandardMaterial({ color: '#b8b7b1', roughness: .96 }));
    blankScreen.position.set(0, 4.1, -8.855);
    scene.add(blankScreen);
    const screenGlow = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(1, model.screenWidth - .8), Math.max(1, model.screenHeight - .8)), new THREE.MeshBasicMaterial({ color: '#aeb7ca', transparent: true, opacity: .2 }));
    screenGlow.position.set(0, 4.1, -8.84);
    scene.add(screenGlow);

    const baseFloorTop = -.075;
    for (const row of model.rows) {
      if (!row.seats.length) continue;
      const minX = Math.min(...row.seats.map((seat) => seat.position.x));
      const maxX = Math.max(...row.seats.map((seat) => seat.position.x));
      const z = row.seats.reduce((sum, seat) => sum + seat.position.z / row.seats.length, 0);
      const platformTop = row.seats[0].position.y - .07;
      const platformHeight = Math.max(.18, platformTop - baseFloorTop);
      const riserDepth = Math.max(.7, Math.min(1.7, 15.4 / Math.max(1, model.rows.length - 1)));
      // Each platform now grows from the common floor datum. This produces a
      // real cumulative staircase rather than several floating thin slabs.
      const riser = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX + 1.15, platformHeight, riserDepth), floorMaterial);
      riser.position.set((minX + maxX) / 2, baseFloorTop + platformHeight / 2, z);
      riser.receiveShadow = true;
      scene.add(riser);
      // A slim rear lip makes each 42 cm level change readable from the
      // auditorium camera without exaggerating the standards-based rise.
      const riserEdge = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX + 1.15, .09, .1), riserEdgeMaterial);
      riserEdge.position.set((minX + maxX) / 2, platformTop - .045, z + riserDepth / 2 - .05);
      scene.add(riserEdge);
    }

    const count = model.seats.length;
    const bases = new THREE.InstancedMesh(new THREE.BoxGeometry(.62, .16, .58), seatMaterial, count);
    const backs = new THREE.InstancedMesh(new THREE.BoxGeometry(.64, .78, .14), seatMaterial, count);
    const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(.84, .08, .46), seatMaterial, count);
    model.seats.forEach((seat, index) => {
      setInstance(bases, index, seat.position.clone().add(new THREE.Vector3(0, .34, 0)), -.08);
      setInstance(backs, index, seat.position.clone().add(new THREE.Vector3(0, .73, .27)), -.12);
      setInstance(arms, index, seat.position.clone().add(new THREE.Vector3(0, .5, .03)));
    });
    [bases, backs, arms].forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; scene.add(mesh); });
    const marker = new THREE.Mesh(new THREE.RingGeometry(.12, .2, 28), selectedMaterial);
    marker.rotation.x = -Math.PI / 2;
    scene.add(marker);
    // The occupant anchors the overview selection and makes it clear that My
    // seat transitions into this person's eye position.
    const occupantMaterial = new THREE.MeshStandardMaterial({ color: '#a68bff', emissive: '#5f43d8', emissiveIntensity: 1.1, roughness: .55 });
    const occupantHead = new THREE.Mesh(new THREE.SphereGeometry(.17, 20, 14), occupantMaterial);
    const occupantTorso = new THREE.Mesh(new THREE.CapsuleGeometry(.19, .34, 5, 10), occupantMaterial);
    scene.add(occupantHead, occupantTorso);

    let cachedSelectedKey = '';
    let cachedSelectedSeat: ProjectedSeat | null = null;
    const selectedSeat = () => {
      const selected = assessmentRef.current?.map.selected ?? geometry?.selected;
      if (!selected) return null;
      const key = `${selected.x.toFixed(5)}:${selected.y.toFixed(5)}`;
      if (key === cachedSelectedKey) return cachedSelectedSeat;
      cachedSelectedKey = key;
      cachedSelectedSeat = model.seats.reduce((best, seat) => {
        const distance = Math.hypot(seat.point.x - selected.x, seat.point.y - selected.y);
        const bestDistance = best ? Math.hypot(best.point.x - selected.x, best.point.y - selected.y) : Infinity;
        return distance < bestDistance ? seat : best;
      }, null as ProjectedSeat | null);
      return cachedSelectedSeat;
    };

    let dragging = false; let lastX = 0; let lastY = 0;
    const onPointerDown = (event: PointerEvent) => { dragging = true; lastX = event.clientX; lastY = event.clientY; renderer.domElement.setPointerCapture(event.pointerId); };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - lastX; const dy = event.clientY - lastY;
      if (modeRef.current === 'overview') {
        orbitRef.current.yaw += dx * .006;
        orbitRef.current.pitch = Math.max(-.26, Math.min(.22, orbitRef.current.pitch + dy * .0035));
      } else {
        // Dragging the world follows the reference's natural grab-to-look
        // direction while retaining realistic limits for a seated viewer.
        seatLookRef.current.yaw = Math.max(-2.1, Math.min(2.1, seatLookRef.current.yaw - dx * .0065));
        seatLookRef.current.pitch = Math.max(-.62, Math.min(.62, seatLookRef.current.pitch - dy * .0045));
      }
      lastX = event.clientX; lastY = event.clientY;
    };
    const onPointerUp = () => { dragging = false; };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (modeRef.current === 'overview') orbitRef.current.zoom = Math.max(.68, Math.min(1.4, orbitRef.current.zoom + event.deltaY * .0008));
      else seatLookRef.current.zoom = Math.max(.78, Math.min(1.28, seatLookRef.current.zoom + event.deltaY * .0008));
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const resize = () => { const width = Math.max(1, host.clientWidth); const height = Math.max(1, host.clientHeight); renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); };
    const observer = new ResizeObserver(resize); observer.observe(host); resize();
    const upAxis = new THREE.Vector3(0, 1, 0);
    const markerOffset = new THREE.Vector3(0, .2, 0);
    const headOffset = new THREE.Vector3(0, 1.38, .02);
    const torsoOffset = new THREE.Vector3(0, .93, .05);
    const forwardVector = new THREE.Vector3();
    const rightVector = new THREE.Vector3();
    const currentDirection = new THREE.Vector3();
    const currentLook = new THREE.Vector3();
    let frame = 0; let lastFrameTime = performance.now();
    const animate = () => {
      frame = requestAnimationFrame(animate);
      const now = performance.now(); const delta = Math.min(.04, (now - lastFrameTime) / 1000); lastFrameTime = now;
      const houseOn = lightsOnRef.current;
      const lightFade = Math.min(1, delta * 7);
      hemisphereLight.intensity = THREE.MathUtils.lerp(hemisphereLight.intensity, houseOn ? 3.4 : .04, lightFade);
      ambientLight.intensity = THREE.MathUtils.lerp(ambientLight.intensity, houseOn ? 1.75 : .02, lightFade);
      aisleLight.intensity = THREE.MathUtils.lerp(aisleLight.intensity, houseOn ? 10 : 0, lightFade);
      screenLight.intensity = THREE.MathUtils.lerp(screenLight.intensity, houseOn ? 0 : 13, lightFade);
      projectionBounceLight.intensity = THREE.MathUtils.lerp(projectionBounceLight.intensity, houseOn ? 0 : 42, lightFade);
      houseLights.forEach((light) => { light.intensity = THREE.MathUtils.lerp(light.intensity, houseOn ? 95 : 0, lightFade); light.visible = houseOn; });
      wallLights.forEach((light) => { light.intensity = THREE.MathUtils.lerp(light.intensity, houseOn ? 42 : 0, lightFade); light.visible = houseOn; });
      aisleLight.visible = houseOn;
      screenLight.visible = !houseOn;
      projectionBounceLight.visible = !houseOn;
      houseBulbMaterial.color.lerp(houseOn ? lightsOnBulbColor : lightsOffBulbColor, lightFade);
      sconceMaterial.color.lerp(houseOn ? lightsOnSconceColor : lightsOffSconceColor, lightFade);
      sconceMaterial.emissiveIntensity = THREE.MathUtils.lerp(sconceMaterial.emissiveIntensity, houseOn ? 4.2 : 0, lightFade);
      roomBackground.lerp(houseOn ? lightsOnRoomColor : lightsOffRoomColor, lightFade);
      roomFog.color.lerp(houseOn ? lightsOnRoomColor : lightsOffRoomColor, lightFade);
      movieScreen.visible = !houseOn;
      screenGlow.visible = !houseOn;
      blankScreen.visible = houseOn;
      const active = selectedSeat();
      // The selection ring belongs to the map/overview. From the occupant's
      // eye position it becomes a distracting purple arc across the view.
      marker.visible = Boolean(active) && modeRef.current === 'overview';
      occupantHead.visible = Boolean(active) && modeRef.current === 'overview';
      occupantTorso.visible = Boolean(active) && modeRef.current === 'overview';
      if (active) {
        marker.position.copy(active.position).add(markerOffset);
        occupantHead.position.copy(active.position).add(headOffset);
        occupantTorso.position.copy(active.position).add(torsoOffset);
        occupantTorso.rotation.x = -.1;
      }
      if (modeRef.current === 'seat' && active) {
        // Seated-human POV: place the lens at eye height, just behind the
        // chair back, and use peripheral vision wide enough to retain the
        // neighbouring seat backs and auditorium edges.
        targetCameraRef.current.set(active.position.x, active.position.y + 1.34, active.position.z + .24);
        const look = seatLookRef.current;
        forwardVector.set(0, SEAT_SCREEN_TARGET_Y, -8.85).sub(targetCameraRef.current).normalize();
        forwardVector.applyAxisAngle(upAxis, look.yaw);
        rightVector.crossVectors(forwardVector, upAxis).normalize();
        forwardVector.applyAxisAngle(rightVector, look.pitch);
        targetLookRef.current.copy(targetCameraRef.current).addScaledVector(forwardVector, 10);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 68 * look.zoom, Math.min(1, delta * 7));
        camera.updateProjectionMatrix();
        onSeatReady?.(camera.position.distanceTo(targetCameraRef.current) < .18);
      } else {
        const { yaw, pitch, zoom } = orbitRef.current;
        targetCameraRef.current.copy(overviewPosition).multiplyScalar(zoom);
        targetCameraRef.current.applyAxisAngle(upAxis, yaw);
        targetCameraRef.current.y += pitch * 18;
        targetLookRef.current.copy(overviewTarget);
        camera.fov = THREE.MathUtils.lerp(camera.fov, 52, Math.min(1, delta * 7));
        camera.updateProjectionMatrix();
        onSeatReady?.(false);
      }
      const alpha = 1 - Math.pow(.001, delta);
      camera.position.lerp(targetCameraRef.current, alpha);
      camera.getWorldDirection(currentDirection);
      currentLook.copy(camera.position).addScaledVector(currentDirection, 10);
      currentLook.lerp(targetLookRef.current, alpha); camera.lookAt(currentLook);
      renderer.render(scene, camera);
    };
    animate();
    return () => {
      cancelAnimationFrame(frame); observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      scene.traverse((object) => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); const materials = Array.isArray(object.material) ? object.material : [object.material]; materials.forEach((material) => material.dispose()); } });
      movieScreenTexture?.dispose();
      renderer.dispose(); renderer.domElement.remove();
    };
  }, [layoutKey, movieTitle, onSeatReady]);

  return <div className="sv-theatre-canvas" ref={hostRef} aria-label="Interactive 3D theatre generated from the live seat map. Drag to rotate and scroll to zoom." />;
}
