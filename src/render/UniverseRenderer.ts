import { nodeLights } from './NodeLights';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { positionsAt } from '../core/graph';
import { areaColor } from '../themes';
import { ringLight } from './RingLight';
import { accretion } from './Accretion';
import { StellarField } from './StellarField';
import type { Appearance, CameraState, CelestialNode, GraphModel, Palette, RendererCallbacks, RingPreference, Vec3 } from '../types';

type Insets = { left: number; right: number; top: number; bottom: number };
type Projected = { node: CelestialNode; x: number; y: number; depth: number; radius: number; worldRadius: number; position: THREE.Vector3 };
export type OrbitAnchor = { position: Vec3; phase: number };
type Hit = Parameters<RendererCallbacks["onSelect"]>;
type CameraFlight = { local: boolean; start: number; elapsedMs: number; duration: number; from: THREE.Vector3; to: THREE.Vector3; targetFrom: THREE.Vector3; targetTo: THREE.Vector3 };
const CORE_RADIUS = 4.65;
const TWO_PI = Math.PI * 2;
const DEFAULT_CAMERA: Vec3 = [4, 70, 132];

const ORBIT_RATE = 6;
function vec(value: Vec3): THREE.Vector3 { return new THREE.Vector3(...value); }
function disposeTree(group: THREE.Object3D): void {
  group.traverse(object => {
    const renderable = object as THREE.Mesh;
    if ((renderable as THREE.InstancedMesh).isInstancedMesh) (renderable as THREE.InstancedMesh).dispose();
    renderable.geometry?.dispose();
    const material = renderable.material;
    if (Array.isArray(material)) material.forEach(m => m.dispose());
    else material?.dispose();
  });
  group.clear();
}

/** Local WebGL renderer. Indexed graph identities never depend on camera or LOD. */
export class UniverseRenderer {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(46, 1, 0.1, 4000);
  private readonly controls: OrbitControls;
  private readonly content = new THREE.Group();
  private readonly orbitGroup = new THREE.Group();
  private readonly linkGroup = new THREE.Group();
  private readonly coreGroup = new THREE.Group();
  private readonly labelLayer: HTMLDivElement;
  private readonly labels: HTMLDivElement[] = [];
  private readonly coreLabel: HTMLDivElement;
  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;
  private readonly ray = new THREE.Raycaster();
  private readonly scratch = new THREE.Vector3();
  private readonly color = new THREE.Color();
  private readonly disposers: Array<() => void> = [];
  private readonly orbitItems: Array<{ line: THREE.LineLoop; parentId: string | null; hub?: CelestialNode }> = [];
  private graph: GraphModel | null = null;
  private appearance: Appearance | null = null;
  private palette: Palette = { background: '#07080B', surface: '#14161C', text: '#F2EFE8', muted: '#A8ADB8', accent: '#D6B77A', border: '#343944', orbit: '#58606C', link: '#A6AAB2', blackHole: '#030405', disk: '#D6B77A' };
  private visibleIds: Set<string> | null = null;
  private selectedId: string | null = null;
  private positions = new Map<string, Vec3>();
  private projected: Projected[] = [];
  private selectedContext = new Set<string>();
  private points: THREE.Points | null = null;
  private readonly stellarField = new StellarField();
  private ringPreferences: Record<string, RingPreference> = {};
  private contextFolderId: string | null = null;
  private progressiveIds = new Set<string>();
  private pointer: {x:number; y:number} | null = null;
  private hoverId: string | null = null;
  private overviewExtent = 150;
  private disk: THREE.Mesh | null = null;
  private selectionRing: THREE.Mesh;
  private lineMaterial: THREE.LineDashedMaterial;
  private hierarchyMaterial: THREE.LineDashedMaterial;
  private insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  private width = 1;
  private height = 1;
  private frame = 0;
  private lastFrame = 0;
  private lastStats = -Infinity;
  private lastDrawn = -1;
  private lastIndexed = -1;
  private lastReportedQuality = '';
  private elapsed = 0;
  private zen = false;
  private paused = false;
  private reducedMotion = false;
  private interacting = false;
  private visible = true;
  private contextLost = false;
  private disposed = false;
  private dirty = true;
  private currentQuality: 'high' | 'balanced' | 'economy' = 'balanced';
  private slowSamples = 0;
  private frameAverage = 16.7;
  private flight: CameraFlight | null = null;
  private pointerStart: { x: number; y: number; id: number; type: string; moved: boolean; hit?: Hit } | null = null;
  private pointerCount = 0;
  private drawn = 0;
  private visibleEdges = 0;
  private defaultViewApplied = false;
  private inFrame = false;
  private coreScale = 1;
  private overviewCamera: Vec3 = [...DEFAULT_CAMERA];

  constructor(private readonly container: HTMLElement, private readonly callbacks: RendererCallbacks) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setClearColor(this.palette.background);
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'vn-universe-canvas';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Universo tridimensionale. Trascina per ruotare, usa la rotella per lo zoom. Per navigare con la tastiera apri Cerca o Elenco.');
    Object.assign(this.canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', touchAction: 'none', cursor: 'grab' });
    container.append(this.canvas);
    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'vn-sky-labels';
    this.labelLayer.setAttribute('aria-hidden', 'true');
    Object.assign(this.labelLayer.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden' });
    container.append(this.labelLayer);
    for (let i = 0; i < 35; i++) {
      const label = document.createElement('div');
      label.className = 'vn-sky-label';
      Object.assign(label.style, { position: 'absolute', display: 'none', maxWidth: '235px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', font: '400 13px/1.35 var(--font-interface, system-ui, sans-serif)', padding: '3px 6px', borderRadius: '3px', textShadow: '0 1px 5px #000', transform: 'translate(0,-50%)' });
      this.labels.push(label);
      this.labelLayer.append(label);
    }
    this.coreLabel = document.createElement('div');
    this.coreLabel.className = 'vn-core-label';
    this.coreLabel.textContent = 'VOID';
    Object.assign(this.coreLabel.style, { position: 'absolute', font: '500 13px/1.3 var(--font-interface, system-ui, sans-serif)', letterSpacing: '.12em', transform: 'translate(-50%,0)', opacity: '.72' });
    this.labelLayer.append(this.coreLabel);

    this.scene.add(this.stellarField.sky, this.stellarField.galaxy, this.content, this.orbitGroup, this.linkGroup, this.coreGroup);
    this.camera.position.set(...DEFAULT_CAMERA);
    this.camera.up.set(.12, .9928, 0).normalize();
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = .12;
    this.controls.rotateSpeed = .88;
    this.controls.zoomSpeed = .75;
    this.controls.panSpeed = .7;
    this.controls.minDistance = .45;
    this.controls.maxDistance = 1800;
    this.controls.minPolarAngle = .08;
    this.controls.maxPolarAngle = Math.PI - .08;
    this.controls.screenSpacePanning = true;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    const start = () => { this.interacting = true; this.flight = null; this.canvas.style.cursor = 'grabbing'; this.callbacks.onInteraction(true); this.invalidate(); };
    const end = () => { this.interacting = false; this.canvas.style.cursor = 'grab'; this.callbacks.onInteraction(false); this.invalidate(); };
    const change = () => this.invalidate();
    this.controls.addEventListener('start', start);
    this.controls.addEventListener('end', end);
    this.controls.addEventListener('change', change);
    this.disposers.push(() => { this.controls.removeEventListener('start', start); this.controls.removeEventListener('end', end); this.controls.removeEventListener('change', change); });

    this.lineMaterial = new THREE.LineDashedMaterial({ color: this.palette.link, transparent: true, opacity: .8, dashSize: .55, gapSize: .38, depthWrite: false });
    this.hierarchyMaterial = new THREE.LineDashedMaterial({ color: this.palette.accent, transparent: true, opacity: .9, dashSize: 1.4, gapSize: .25, depthWrite: false });
    const selectionMaterial = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(this.palette.accent) } },
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 uColor; varying vec2 vUv; void main(){float r=length(vUv-.5)*2.; float line=(1.-smoothstep(.88,.93,r))*smoothstep(.82,.87,r); if(line<.01)discard; vec2 v=abs(vUv-.5); float arc=smoothstep(.12,.16,min(v.x,v.y));gl_FragColor=vec4(pow(uColor,vec3(.4545)),line*arc*.9);}',
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.selectionRing = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), selectionMaterial);
    this.selectionRing.visible = false;
    this.selectionRing.renderOrder = 20;
    this.scene.add(this.selectionRing);
    this.buildCore();
    this.buildStars();
    this.attachEvents();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.intersectionObserver = new IntersectionObserver(entries => {
      this.visible = entries[0]?.isIntersecting ?? true;
      this.lastFrame = 0;
      if (this.visible) this.invalidate();
      else if (this.frame) { cancelAnimationFrame(this.frame); this.frame = 0; }
    });
    this.intersectionObserver.observe(container);
    this.resize();
  }

  setGraph(graph: GraphModel): void {
    const previous = this.graph;
    const reuseBodies = !!previous && previous.nodes.length === graph.nodes.length && graph.nodes.every((node, i) => previous.nodes[i].id === node.id && previous.nodes[i].bodyClass === node.bodyClass && previous.nodes[i].kind === node.kind);
    this.graph = graph;
    if (this.appearance?.quality === 'auto' && (!previous || previous.nodes.length !== graph.nodes.length)) {
      this.currentQuality = graph.nodes.length > 2000 ? 'economy' : graph.nodes.length > 400 || this.width < 700 ? 'balanced' : 'high';
      this.setResolution();
    }
    this.computePositions();
    this.updateOverviewMetrics();
    this.buildStars();
    if (reuseBodies) {
      this.applyBodyColors();
    } else this.buildBodies();
    this.buildContext();
    this.buildOrbits();
    this.buildLinks();
    if (!this.defaultViewApplied) { this.defaultViewApplied = true; this.focus(null, false); }
    this.invalidate();
  }

  setAppearance(appearance: Appearance, palette: Palette): void {
    const previous = this.appearance;
    this.appearance = { ...appearance, areaColors: { ...appearance.areaColors }, paletteOverrides: { ...appearance.paletteOverrides } };
    this.palette = palette;
    if (this.paused !== appearance.paused || this.reducedMotion !== appearance.reducedMotion) this.lastFrame = 0;
    this.paused = appearance.paused;
    this.reducedMotion = appearance.reducedMotion;
    const desired = appearance.quality === 'auto' ? ((this.graph?.nodes.length ?? 0) > 2000 ? 'economy' : (this.graph?.nodes.length ?? 0) > 400 || this.width < 700 ? 'balanced' : 'high') : appearance.quality;
    if (previous?.quality !== appearance.quality) this.currentQuality = desired;
    this.renderer.setClearColor(palette.background);
    this.scene.background = new THREE.Color(palette.background);
    this.renderer.toneMappingExposure = appearance.theme === 'paper' ? .92 : 1.16;
    this.lineMaterial.color.set(palette.link);
    this.hierarchyMaterial.color.set(palette.accent);
    (this.selectionRing.material as THREE.ShaderMaterial).uniforms.uColor.value.set(palette.accent);
    this.coreLabel.style.color = palette.text;
    for (const label of this.labels) {
      label.style.color = palette.text;
      label.style.background = 'transparent';
      label.style.textShadow = appearance.theme === 'paper' ? 'none' : '0 1px 5px #000';
    }
    this.buildCore();
    this.coreGroup.rotation.x = THREE.MathUtils.degToRad((appearance.tilt ?? 28) - 28);
    this.buildStars();
    this.computePositions();
    this.buildOrbits();
    this.applyBodyColors();
    if (previous?.localDepth !== appearance.localDepth || previous?.relationType !== appearance.relationType) { this.buildContext(); this.buildLinks(); this.buildOrbits(); }
    this.setResolution();
    this.invalidate();
  }

  setContext(folderId: string | null): void {
    this.contextFolderId = folderId && this.graph?.byId.has(folderId) ? folderId : null;
    this.buildContext(); this.applyBodyColors(); this.buildOrbits(); this.buildLinks(); this.invalidate();
  }
  setRingPreferences(preferences: Record<string, RingPreference>): void {
    this.ringPreferences = Object.fromEntries(Object.entries(preferences).map(([id, value]) => [id, { ...value }]));
    this.applyBodyColors(); this.buildContext(); this.buildOrbits(); this.buildLinks(); this.invalidate();
  }

  setVisibility(ids: Set<string>): void { this.visibleIds = ids; this.buildOrbits(); this.buildLinks(); this.invalidate(); }
  setSelected(id: string | null): void { this.selectedId = id; this.updateProjection(); this.buildContext(); this.buildLinks(); this.buildOrbits(); this.invalidate(); }
  setZen(enabled:boolean):void {
    this.zen=enabled;this.labelLayer.hidden=enabled;
    this.hoverId=null;this.pointer=null;this.canvas.style.cursor='grab';
    this.invalidate();
  }
  setPaused(paused: boolean): void { if (this.paused === paused) return; this.paused = paused; this.lastFrame = 0; this.invalidate(); }
  setReducedMotion(reduced: boolean): void {
    const changed = this.reducedMotion !== reduced || (reduced && !!this.flight);
    this.reducedMotion = reduced; this.controls.enableDamping = !reduced;
    if (reduced && this.flight) this.setCamera(this.getCameraDestination(), false);
    if (changed) { this.lastFrame = 0; this.invalidate(); }
  }
  // History and the debounced save can run before a 480 ms flight has landed.
  getCameraDestination(): CameraState {
    return this.flight ? {position:this.flight.to.toArray(),target:this.flight.targetTo.toArray()} : this.getCamera();
  }
  getCamera(): CameraState { return { position: this.camera.position.toArray() as Vec3, target: this.controls.target.toArray() as Vec3 }; }
  getSimulationTime(): number { return this.elapsed; }
  setSimulationTime(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    this.elapsed = seconds;
    this.lastFrame = 0;
    if (this.graph) this.computePositions();
    this.invalidate();
  }

  setCamera(state: CameraState, animate = false): void {
    if (![...state.position, ...state.target].every(Number.isFinite)) return;
    if (animate && !this.reducedMotion) {
      this.flight = { local: !!this.selectedId && this.controls.target.distanceToSquared(vec(state.target)) < 1e-10, start: performance.now(), elapsedMs: 0, duration: 480, from: this.camera.position.clone(), to: vec(state.position), targetFrom: this.controls.target.clone(), targetTo: vec(state.target) };
    } else {
      this.flight = null;
      this.camera.position.copy(vec(state.position));
      this.controls.target.copy(vec(state.target));
      this.controls.update();
    }
    this.invalidate();
  }

  focus(id: string | null, animate = true): void {
    if (!id) { this.setCamera({ position: this.overviewCamera, target: [0, 0, 0] }, animate); return; }
    const node = this.graph?.byId.get(id), position = this.positions.get(id);
    if (!node || !position) return;
    // A main ring can span hundreds of units. Frame the selected light and
    // its local neighbourhood, never the full radius around the black hole.
    const shortSide = Math.min(this.width, this.height);
    const available = Math.min(this.width-this.insets.left-this.insets.right, this.height-this.insets.top-this.insets.bottom);
    const fit = THREE.MathUtils.clamp(shortSide / Math.max(1, available), 1, 1.65);
    const folder = node.kind === 'folder' || node.kind === 'root';
    let nearest = Infinity;
    if (folder) for (const childId of this.graph?.children.get(id) ?? []) {
      const child = this.graph!.byId.get(childId);
      if (child?.orbit.parentId === id && this.isVisible(child)) nearest = Math.min(nearest, child.orbit.radius);
    }
    let distance = folder
      ? Math.min(30, Math.max(.9, Number.isFinite(nearest) ? nearest * 2.85 : node.radius * 12) * fit)
      : Math.min(14, Math.max(.65, node.orbit.radius * 1.95) * fit);
    const direction = this.camera.position.clone().sub(this.controls.target).normalize();
    if (direction.lengthSq() < .1) direction.set(0, .4695, .8829);
    const target = vec(position);
    const parent = node.orbit.parentId && this.positions.get(node.orbit.parentId);
    if (!folder && parent) {
      // Look from the near side of the orbit towards its centre. Solve the
      // perspective bounds around the clicked point, keeping the parent in view.
      const centre = vec(parent);
      const { inclination, radius } = node.orbit;
      const normal = vec(this.rotatePoint([0, Math.cos(inclination), -Math.sin(inclination)]));
      const radial = target.clone().sub(centre).normalize();
      direction.copy(radial).addScaledVector(normal, .53).normalize();
      const right = this.camera.up.clone().cross(direction).normalize();
      const up = direction.clone().cross(right);
      const focal = this.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)));
      const halfW = Math.max(50, (this.width-this.insets.left-this.insets.right)/2 - 22);
      const halfH = Math.max(50, (this.height-this.insets.top-this.insets.bottom)/2 - 22);
      let required = radius * 1.65;
      for (let i=0; i<64; i++) {
        const delta = radial.clone().applyAxisAngle(normal, TWO_PI*i/64).multiplyScalar(radius).add(centre).sub(target);
        required = Math.max(required, delta.dot(direction) + focal * Math.max(Math.abs(delta.dot(right))/halfW, Math.abs(delta.dot(up))/halfH));
      }
      distance = THREE.MathUtils.clamp(required, .65, 16);
    }
    const destination = target.clone().addScaledVector(direction, distance);
    this.setCamera({ position: destination.toArray() as Vec3, target: position }, animate);
  }

  fitAll(animate = true): void {
    if (!this.graph?.nodes.length) return this.focus(null, animate);
    let extent = 20;
    for (const node of this.graph.nodes) {
      if (this.visibleIds && !this.visibleIds.has(node.id)) continue;
      const p = this.positions.get(node.id);
      if (p) extent = Math.max(extent, Math.hypot(...p) + node.radius);
    }
    const d = Math.min(1750, extent / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) * (this.width < this.height ? this.height / this.width : 1));
    this.setCamera({ position: [d * .025, d * .52, d * .854], target: [0, 0, 0] }, animate);
  }

  zoom(delta: number): void {
    const direction = this.camera.position.clone().sub(this.controls.target);
    const distance = THREE.MathUtils.clamp(direction.length() * Math.exp(delta * .18), this.controls.minDistance, this.controls.maxDistance);
    this.camera.position.copy(this.controls.target).add(direction.setLength(distance));
    this.flight = null;
    this.controls.update();
    this.invalidate();
  }

  setInsets(insets: Insets): void { this.insets = { ...insets }; this.updateProjection(); this.invalidate(); }
  resize(): void {
    if (this.disposed) return;
    const bounds = this.container.getBoundingClientRect();
    this.width = Math.max(1, bounds.width);
    this.height = Math.max(1, bounds.height);
    this.renderer.setSize(this.width, this.height, false);
    this.setResolution();
    this.updateProjection();
    this.invalidate();
  }

  private updateProjection(): void {
    this.camera.aspect = this.width / this.height;
    // Keep the angular field on the short side stable in portrait, without resetting navigation.
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(23)) * Math.max(1, this.height / this.width)));
    // With no selection, leave equal margins above and below the origin.
    const verticalOffset = this.selectedId ? (this.insets.bottom - this.insets.top) / 2 : 0;
    this.camera.setViewOffset(this.width, this.height, (this.insets.right - this.insets.left) / 2, verticalOffset, this.width, this.height);
    this.camera.updateProjectionMatrix();
  }

  private updateOverviewMetrics(): void {
    const rings = this.graph?.rings ?? [];
    const extent = Math.max(55, ...rings.map(r => r.radius + 16));
    this.overviewExtent = extent;
    const distance = Math.max(145, extent * 2.04);
    this.controls.maxDistance = Math.max(1800, distance * 3);
    this.camera.far = Math.max(5500, distance * 5 + 3000);
    this.camera.updateProjectionMatrix();
    const firstRing = Math.min(...rings.map(r => r.radius));
    const desired = distance * Math.tan(THREE.MathUtils.degToRad(23)) * .14 / 9.5;
    this.coreScale = Math.max(.45, Math.min(desired, Number.isFinite(firstRing) ? Math.max(.65, (firstRing - 10) / 8.5) : 1.2));
    this.coreGroup.scale.setScalar(this.coreScale);
    this.overviewCamera = [distance * .015, distance * .411, distance * .9115];
  }

  private rotatePoint(position: Vec3): Vec3 {
    const a = THREE.MathUtils.degToRad((this.appearance?.tilt ?? 28) - 28), c = Math.cos(a), s = Math.sin(a);
    return [position[0], position[1] * c - position[2] * s, position[1] * s + position[2] * c];
  }

  // History stores the anchor alongside the view, so Back never rewinds the simulation.
  getOrbitAnchor(): OrbitAnchor | undefined {
    const node = this.selectedId ? this.graph?.byId.get(this.selectedId) : undefined;
    const position = node && this.positions.get(node.id);
    if (node && position) return { position, phase: node.orbit.phase + node.orbit.speed * this.elapsed };
  }

  private trackingTransform(previous: OrbitAnchor, current: OrbitAnchor, node: CelestialNode) {
    const origin = vec(previous.position), destination = vec(current.position);
    const tilt = node.orbit.inclination;
    const normal = vec(this.rotatePoint([0, Math.cos(tilt), -Math.sin(tilt)]));
    // The graph uses (cos phase, sin phase) in the XZ plane, hence the minus sign.
    const rotation = new THREE.Quaternion().setFromAxisAngle(normal, previous.phase - current.phase);
    return (v: THREE.Vector3) => v.sub(origin).applyQuaternion(rotation).add(destination);
  }

  restoreView(camera: CameraState, anchor: OrbitAnchor | undefined, animate: boolean): void {
    const node = this.selectedId ? this.graph?.byId.get(this.selectedId) : undefined;
    const now = this.getOrbitAnchor();
    if (node && anchor && now && (now.phase !== anchor.phase || now.position.some((v,i)=>v!==anchor.position[i]))) {
      const follow = this.trackingTransform(anchor, now, node);
      camera = { position: follow(vec(camera.position)).toArray(), target: follow(vec(camera.target)).toArray() };
    }
    this.setCamera(camera, animate);
  }

  private computePositions(advance = 0): void {
    if (!this.graph) return;
    const previous = this.getOrbitAnchor();
    this.elapsed += advance;
    this.positions = new Map([...positionsAt(this.graph, this.elapsed)].map(([id, p]) => [id, this.rotatePoint(p)]));
    const current = this.getOrbitAnchor();
    if (!previous || !current || !this.selectedId) return;
    if (current.phase === previous.phase && current.position.every((v,i)=>v===previous.position[i])) return;
    const follow = this.trackingTransform(previous, current, this.graph.byId.get(this.selectedId)!);
    if (this.flight) {
      // A focus flight departs from the old view. Only its landing point follows the new node.
      follow(this.flight.to);
      follow(this.flight.targetTo);
      if (this.flight.local) {
        follow(this.flight.from);
        follow(this.flight.targetFrom);
      }
    } else {
      follow(this.camera.position);
      follow(this.controls.target);
    }
  }

  private setResolution(): void {
    const cap = this.currentQuality === 'economy' ? 1 : this.currentQuality === 'balanced' ? 1.35 : 1.75;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    this.renderer.setSize(this.width, this.height, false);
  }

  private buildCore(): void {
    disposeTree(this.coreGroup);
    const core = new THREE.Mesh(new THREE.SphereGeometry(CORE_RADIUS, 64, 40), new THREE.MeshBasicMaterial({ color: this.palette.blackHole, toneMapped: false }));
    core.userData.core = true;
    this.coreGroup.add(core);
    this.disk = accretion(this.coreGroup, CORE_RADIUS, this.palette, this.appearance?.glow ?? .7, this.appearance?.theme === 'paper');
  }

  private buildStars(): void {
    this.stellarField.configure(this.appearance, this.currentQuality, this.overviewExtent, this.renderer.getPixelRatio(), this.palette.background);
  }

  private buildBodies(): void {
    disposeTree(this.content);
    this.points = nodeLights(this.graph?.nodes.length ?? 0);
    this.content.add(this.points);
    this.applyBodyColors();
  }

  private colorFor(node: CelestialNode): THREE.Color {
    const override = node.ringId ? this.ringPreferences[node.ringId]?.color : undefined;
    const value = override ?? (this.appearance ? areaColor(node.area, this.appearance) : '#cbb179');
    this.color.set(value);
    if (this.appearance?.theme !== 'paper') {
      const warm = new THREE.Color(node.kind === 'folder' || node.kind === 'root' ? '#eee1c1' : '#b9c3cf');
      this.color.lerp(warm, override ? .08 : node.kind === 'folder' ? .13 : .21);
    }
    if (this.contextFolderId && node.ringId !== this.graph?.byId.get(this.contextFolderId)?.ringId && node.id !== this.selectedId) this.color.multiplyScalar(.32);
    return this.color;
  }

  private applyBodyColors(): void {
    if (this.points && this.graph) {
      const colors = this.points.geometry.getAttribute('color') as THREE.BufferAttribute;
      this.graph.nodes.forEach((node, i) => { const c = this.colorFor(node); colors.setXYZ(i, c.r, c.g, c.b); });
      colors.needsUpdate = true;
    }
    if (this.points) {
      const mat = this.points.material as THREE.ShaderMaterial;
      mat.blending = this.appearance?.theme === 'paper' ? THREE.NormalBlending : THREE.AdditiveBlending;
      mat.uniforms.uPaper.value = Number(this.appearance?.theme === 'paper');
      mat.uniforms.uGlow.value = this.appearance?.glow ?? .7;
    }
  }

  private buildContext(): void {
    this.selectedContext.clear(); this.progressiveIds.clear();
    this.hoverId=null;
    if (!this.graph) return;
    const { graph } = this;
    const context = this.contextFolderId ? graph.byId.get(this.contextFolderId) : undefined;
    const selected = this.selectedId ? graph.byId.get(this.selectedId) : undefined;
    const limit = Math.max(1, Math.min(3, this.appearance?.localDepth ?? 1));
    const addAncestors = (node: CelestialNode | undefined) => {
      const visited = new Set<string>();
      while (node && !visited.has(node.id)) { visited.add(node.id); this.progressiveIds.add(node.id); this.selectedContext.add(node.id); node = node.parentFolderId ? graph.byId.get(node.parentFolderId) : undefined; }
    };
    for (const node of graph.nodes) {
      if (node.kind === 'root' || (node.kind === 'folder' && !node.parentFolderId)) this.progressiveIds.add(node.id);
      if (!context) {
        if (node.kind === 'folder' && node.depth <= 1) this.progressiveIds.add(node.id);
        const parent = node.parentFolderId ? graph.byId.get(node.parentFolderId) : undefined;
        if (node.kind !== 'folder' && (!parent || parent.kind === 'root' || parent.depth <= 1)) this.progressiveIds.add(node.id);
      }
    }
    if (context) {
      this.progressiveIds.add(context.id);
      let frontier = [context.id];
      for (let d=0; d <= limit; d++) {
        const next:string[]=[];
        for (const id of frontier) for (const childId of graph.children.get(id) ?? []) {
          const child=graph.byId.get(childId); if(!child)continue;
          this.progressiveIds.add(childId); this.selectedContext.add(childId);
          if(child.kind==='folder')next.push(childId);
        }
        frontier=next;
      }
      addAncestors(context);
    }
    if (selected) {
      addAncestors(selected); this.progressiveIds.add(selected.id);
      for (const id of graph.children.get(selected.id) ?? []) {this.progressiveIds.add(id);this.selectedContext.add(id);}
      for (const edge of graph.edges) {
        if (edge.source===selected.id) {this.selectedContext.add(edge.target);this.progressiveIds.add(edge.target);}
        if (edge.target===selected.id) {this.selectedContext.add(edge.source);this.progressiveIds.add(edge.source);}
      }
    }
  }

  private isVisible(node: CelestialNode): boolean {
    if (node.id === this.selectedId) return true;
    if (node.ringId && this.ringPreferences[node.ringId]?.visible === false) return false;
    if (node.ringId && this.ringPreferences[node.ringId]?.collapsed && node.id !== node.ringId) return false;
    if (this.visibleIds && !this.visibleIds.has(node.id)) return false;
    return this.progressiveIds.has(node.id);
  }

  private buildOrbits(): void {
    disposeTree(this.orbitGroup); this.orbitItems.length = 0;
    if (!this.graph) return;
    const focus = this.selectedId ? this.graph.byId.get(this.selectedId) : undefined;
    const activeRing = focus?.ringId ?? (this.contextFolderId ? this.graph.byId.get(this.contextFolderId)?.ringId : null);
    const brightness=Math.max(.15,this.appearance?.ringBrightness??.55);
    const add=(radius:number,inclination:number,offsetY:number,parentId:string|null,color:string,opacity:number,hub?:CelestialNode)=>{
      const vertices:number[]=[],directions:number[]=[];
      const active = !!hub && hub.id === this.selectedId;
      const segments = active ? Math.min(4096, Math.max(360,Math.ceil(radius*5))) : 180;
      for(let i=0;i<segments;i++){
        const a=i/segments*TWO_PI;
        if(hub)directions.push(Math.cos(a),Math.sin(a));
        vertices.push(...this.rotatePoint([radius*Math.cos(a),radius*Math.sin(a)*Math.sin(inclination)+offsetY,radius*Math.sin(a)*Math.cos(inclination)]));
      }
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      if(hub)geometry.setAttribute('direction',new THREE.Float32BufferAttribute(directions,2));
      const material=hub ? ringLight(hub.orbit,color,this.colorFor(hub),opacity)
        : new THREE.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false});
      const line=new THREE.LineLoop(geometry,material);line.frustumCulled=false;
      line.userData.active=active; this.orbitItems.push({line,parentId,hub});this.orbitGroup.add(line);
    };
    for(const ring of this.graph.rings){
      if(this.ringPreferences[ring.folderId]?.visible===false)continue;
      const selected=ring.folderId===activeRing;
      const color=selected?(this.ringPreferences[ring.folderId]?.color??this.palette.accent):this.palette.orbit;
      const hub = selected && focus && !focus.orbit.parentId ? focus : this.graph.byId.get(ring.folderId);
      const opacity = (selected ? 1.22 : activeRing ? .12 : .39) * brightness;
      add(ring.radius,ring.inclination,0,null,color,this.appearance?.theme==='paper'?Math.max(.15,opacity):opacity,hub);
    }
    const overview = !this.selectedId && !this.contextFolderId;
    const seen=new Set<string>();
    const candidates=this.graph.nodes.filter(n=>!!n.orbit.parentId && this.isVisible(n) && (overview || this.selectedContext.has(n.id)||n.id===this.selectedId));
    // Process the actual selection before deduplication and the orbit budget.
    if (focus?.kind === 'root') add(focus.orbit.radius,0,0,null,this.palette.accent,brightness*1.3,focus);
    if (focus?.orbit.parentId) candidates.unshift(focus);
    for(const node of candidates){
      if(seen.size >= (overview ? 36 : 90)) break;
      const o=node.orbit,key=[o.parentId,o.radius.toFixed(3),o.inclination.toFixed(3)].join(':');
      if(seen.has(key))continue;seen.add(key);
      const active = node.id === this.selectedId;
      add(o.radius,o.inclination,o.offsetY,o.parentId,active ? this.palette.accent : this.palette.orbit,
          (active ? 1.42 : overview ? .39 : .66) * brightness, active ? node : undefined);
    }
  }

  private buildLinks(): void {
    // Shared line materials are kept for the renderer lifetime.
    for (const child of [...this.linkGroup.children]) { (child as THREE.Line).geometry?.dispose(); this.linkGroup.remove(child); }
    this.visibleEdges = 0;
    if (!this.graph || !this.selectedId) return;
    const type = this.appearance?.relationType ?? 'all';
    const graph=this.graph;
    const edges = graph.edges.filter(edge => {
      const source=graph.byId.get(edge.source),target=graph.byId.get(edge.target);
      if (!source || !target || !this.isVisible(source) || !this.isVisible(target)) return false;
      if (!this.selectedContext.has(edge.source) || !this.selectedContext.has(edge.target)) return false;
      if (this.visibleIds && ((!this.visibleIds.has(edge.source) && edge.source !== this.selectedId) || (!this.visibleIds.has(edge.target) && edge.target !== this.selectedId))) return false;
      if (type === 'outgoing') return edge.source === this.selectedId;
      if (type === 'incoming') return edge.target === this.selectedId;
      if (type === 'hierarchy') return edge.type === 'hierarchy';
      return true;
    }).slice(0, 300);
    for (const edge of edges) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(25 * 3), 3));
      const line = new THREE.Line(geometry, edge.type === 'hierarchy' ? this.hierarchyMaterial : this.lineMaterial);
      line.userData.edge = edge;
      line.frustumCulled = false;
      this.linkGroup.add(line);
    }
    this.visibleEdges = edges.length;
  }

  private updateBodies(): void {
    if (!this.graph || !this.points) return;
    this.projected = [];
    const pointPositions = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const pointSizes = this.points.geometry.getAttribute('size') as THREE.BufferAttribute;
    const focal = this.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    const cameraPosition = this.camera.position;
    const dense = this.graph.nodes.length > 1500;
    let drawn = 0;
    this.graph.nodes.forEach((node, index) => {
      const position = this.positions.get(node.id) ?? [0, 0, 0];
      pointPositions.setXYZ(index, ...position);
      const world = vec(position);
      const distance = world.distanceTo(cameraPosition);
      const ndc = world.clone().project(this.camera);
      const rawRadius = Math.max(.4, focal * node.radius / Math.max(1, distance));
      const folder = node.kind === 'folder' || node.kind === 'root';
      const onScreen = ndc.z > -1 && ndc.z < 1 && Math.abs(ndc.x) < 1.12 && Math.abs(ndc.y) < 1.12;
      if (!onScreen || !this.isVisible(node)) { pointSizes.setX(index, 0); return; }
      const selected = this.selectedId === node.id;
      const span = selected ? (folder ? 158 : 128) : folder
        ? THREE.MathUtils.clamp(22 + rawRadius*8, node.depth === 0 ? 58 : 36, 104)
        : THREE.MathUtils.clamp(7 + rawRadius*6, dense ? 7 : 12, 57);
      const radiusPx = Math.max(folder ? 4 : 1.6, span * .088);
      pointSizes.setX(index, span);
      if (!folder) drawn++;
      this.projected.push({ node, x: (ndc.x + 1) * this.width / 2, y: (1 - ndc.y) * this.height / 2,
        depth: distance, radius: radiusPx, worldRadius: radiusPx * distance / focal, position: world });
    });
    pointPositions.needsUpdate = true;
    pointSizes.needsUpdate = true;
    (this.points.material as THREE.ShaderMaterial).uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.drawn = drawn;
    const hoverRing = this.hoverId ? this.graph.byId.get(this.hoverId)?.ringId : null;
    for (const item of this.orbitItems) {
      if(item.hub) {
        const {orbit,id}=item.hub;
        const u=(item.line.material as THREE.ShaderMaterial).uniforms;
        u.phase.value=(orbit.phase+orbit.speed*this.elapsed)%TWO_PI;
        u.hover.value=hoverRing===id ? .85 : 0;
      }
      const parent = item.parentId ? this.positions.get(item.parentId) : null;
      item.line.position.set(...(parent ?? [0, 0, 0]));
    }
    const unit = this.camera.position.distanceTo(this.controls.target) / focal;
    this.lineMaterial.dashSize = unit * 5; this.lineMaterial.gapSize = unit * 5;
    this.hierarchyMaterial.dashSize = unit * 9; this.hierarchyMaterial.gapSize = unit * 4;
    for (const object of this.linkGroup.children) {
      const line = object as THREE.Line;
      const edge = line.userData.edge;
      const source = this.positions.get(edge.source), target = this.positions.get(edge.target);
      if (!source || !target) { line.visible = false; continue; }
      const position = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      // A low arch separates semantic links from the physical orbit in projection.
      const rise = Math.min(28, Math.hypot(source[0]-target[0],source[2]-target[2])*.17);
      for (let i=0; i<position.count; i++) {
        const t=i/(position.count-1);
        position.setXYZ(i, source[0]+(target[0]-source[0])*t,
          source[1]+(target[1]-source[1])*t+4*rise*t*(1-t), source[2]+(target[2]-source[2])*t);
      }
      position.needsUpdate = true;
      line.computeLineDistances();
    }
    const selection = this.selectedId ? this.graph.byId.get(this.selectedId) : null;
    const selectionPosition = this.selectedId ? this.positions.get(this.selectedId) : null;
    this.selectionRing.visible = !this.zen && !!selection && !!selectionPosition;
    if (selection && selectionPosition) {
      this.selectionRing.position.set(...selectionPosition);
      this.selectionRing.quaternion.copy(this.camera.quaternion);
      const distance = this.selectionRing.position.distanceTo(this.camera.position);
      this.selectionRing.scale.setScalar(29 * distance / focal);
    }
    if(!this.zen)this.updateLabels();
  }

  private updateLabels(): void {
    for (const label of this.labels) label.style.display = 'none';
    const projectedCore = this.scratch.set(0, 0, 0).project(this.camera);
    const centerX = (projectedCore.x + 1) * this.width / 2;
    const centerY = (1 - projectedCore.y) * this.height / 2;
    const distance = this.camera.position.length();
    const focal = this.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.coreLabel.style.left = `${centerX}px`;
    this.coreLabel.style.top = `${centerY + CORE_RADIUS * this.coreScale * focal / Math.max(1, distance) + 22}px`;
    this.coreLabel.style.display = projectedCore.z < 1 && !this.selectedId && !this.contextFolderId && centerX > this.insets.left && centerX < this.width - this.insets.right ? '' : 'none';
    const mode = this.appearance?.labels ?? 'auto';
    if (mode === 'none' || mode === 'selection') this.coreLabel.style.display='none';
    if (mode === 'none') return;
    const prioritized = this.projected.filter(item => mode === 'selection' ? item.node.id === this.selectedId : item.node.id === this.selectedId || mode === 'all' || this.selectedContext.has(item.node.id) || (item.node.kind === 'folder' && item.node.depth < 2) || item.radius > 10 || item.node.id === this.hoverId)
      .sort((a, b) => Number(b.node.id === this.selectedId) - Number(a.node.id === this.selectedId) || Number(this.selectedContext.has(b.node.id)) - Number(this.selectedContext.has(a.node.id)) || Number(b.node.kind === 'folder' && !b.node.parentFolderId) - Number(a.node.kind === 'folder' && !a.node.parentFolderId) || b.radius - a.radius);
    const boxes: Array<{ x: number; y: number; width: number; height: number }> = [];
    if (!this.selectedId && projectedCore.z < 1) {
      const corePx = CORE_RADIUS * this.coreScale * focal / Math.max(1,distance);
      boxes.push({x:centerX-corePx*1.9, y:centerY-corePx*1.4,width:corePx*3.8,height:corePx*2.7+38});
    }
    let count = 0;
    const max = this.width < 640 ? 9 : this.selectedId || this.contextFolderId ? 24 : 15;
    for (const item of prioritized) {
      if (count >= max) break;
      const selected = item.node.id === this.selectedId;
      if (!selected && this.occluded(item)) continue;
      const primary = item.node.kind === 'folder' && !item.node.parentFolderId;
      const labelWidth = Math.min(this.width < 640 ? 130 : 235, item.node.title.length * (primary ? 8.5 : 7.3) + 22);
      const gap = item.radius + (selected ? 17 : primary ? 13 : 9);
      const right = item.x + gap, left = item.x - labelWidth - gap;
      const placements = [{x:right,y:item.y},{x:left,y:item.y}];
      if (selected) placements.push({x:item.x-labelWidth/2,y:item.y+49});
      if (item.node.kind === 'folder' || selected) placements.push({x:right,y:item.y-23},{x:left,y:item.y-23},{x:right,y:item.y+23},{x:left,y:item.y+23});
      const placement = placements.find(p => {
        if (p.x < this.insets.left + 8 || p.x + labelWidth > this.width - this.insets.right - 8 || p.y < this.insets.top + 10 || p.y > this.height - this.insets.bottom - 20) return false;
        if (!selected && this.projected.some(other => other !== item && (other.node.kind === 'folder' || other.radius>3) && Math.abs(other.y-p.y)<15 && other.x>p.x-5 && other.x<p.x+labelWidth+5)) return false;
        return selected || !boxes.some(b => p.x < b.x + b.width + 10 && p.x + labelWidth + 10 > b.x && p.y - 14 < b.y + b.height + 8 && p.y + 14 + 8 > b.y);
      });
      if (!placement) continue;
      const {x,y} = placement;
      boxes.push({x,y:y-14,width:labelWidth,height:28});
      const label = this.labels[count++];
      label.textContent = item.node.title;
      label.title = item.node.title;
      label.dataset.node=item.node.id;
      label.style.left = `${x}px`;
      label.style.top = `${y}px`;
      label.style.display = 'block';
      label.classList.toggle('is-primary',primary);
      label.style.color = selected ? this.palette.accent : primary && !this.selectedId ? this.colorFor(item.node).lerp(new THREE.Color(this.palette.text),.44).getStyle() : this.palette.text;
      label.style.opacity = selected ? '1' : this.selectedId && !this.selectedContext.has(item.node.id) ? '.53' : (primary ? '1' : '.79');
      label.style.background = selected ? `${this.palette.background}df` : 'transparent';
      label.style.fontWeight = selected ? '600' : '500';
      label.classList.toggle('is-selected', selected);
    }
  }

  private occluded(item: Projected): boolean {
    // The projected centre must be on the visible surface; selected labels remain recoverable.
    const core = new THREE.Vector3().project(this.camera);
    const cx = (core.x + 1) * this.width / 2, cy = (1 - core.y) * this.height / 2;
    const focal = this.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    const coreDistance = this.camera.position.length();
    const radius = CORE_RADIUS * this.coreScale * focal / Math.max(coreDistance, 1);
    if (item.depth > coreDistance && Math.hypot(item.x - cx, item.y - cy) < radius) return true;
    return this.projected.some(other => other !== item && other.depth + other.node.radius < item.depth && other.radius > 3 && Math.hypot(other.x - item.x, other.y - item.y) < other.radius * .92);
  }

  /** Detach Three's old-context disposal hooks while the lost GL context is inert.
   * CPU geometry, attributes, materials and scene identities remain reusable on restore. */
  private releaseLostContextResources(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.scene.traverse(object => {
      const renderable = object as THREE.Mesh;
      if ((renderable as THREE.InstancedMesh).isInstancedMesh) (renderable as THREE.InstancedMesh).dispose();
      if (renderable.geometry) geometries.add(renderable.geometry);
      if (Array.isArray(renderable.material)) renderable.material.forEach(material => materials.add(material));
      else if (renderable.material) materials.add(renderable.material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => { material.dispose(); material.needsUpdate = true; });
  }

  private labelAt(clientX:number,clientY:number):string|null {
    for(const label of this.labels){
      if(label.style.display==='none')continue;
      const rect=label.getBoundingClientRect();
      if(clientX>=rect.left && clientX<=rect.right && clientY>=rect.top && clientY<=rect.bottom)
        return label.dataset.node ?? null;
    }
    return null;
  }

  // Intersect the actual tilted plane first, then compare projected pixel distances.
  // This keeps the tolerance independent of zoom, canvas size and device pixel ratio.
  private ringAt(x:number,y:number,tolerance:number):string|null {
    if(this.selectedId || this.contextFolderId || !this.graph || this.flight)return null;
    this.ray.setFromCamera(new THREE.Vector2(x/this.width*2-1,1-y/this.height*2),this.camera);
    const normal=vec(this.rotatePoint([0,1,0]));
    const hit=this.ray.ray.intersectPlane(new THREE.Plane(normal),new THREE.Vector3());
    if(!hit || hit.lengthSq()<1e-6)return null;
    const radial=hit.normalize(), pos=new THREE.Vector3();
    let closest:string|null=null, best=tolerance;
    for(const ring of this.graph.rings){
      const hub=this.graph.byId.get(ring.folderId);
      if(!hub || !this.isVisible(hub))continue;
      pos.copy(radial).multiplyScalar(ring.radius).project(this.camera);
      if(Math.abs(pos.z)>1)continue;
      const dist=Math.hypot((pos.x+1)*this.width/2-x,(1-pos.y)*this.height/2-y);
      if(dist<best){closest=hub.id;best=dist;}
    }
    return closest;
  }

  private updateHover(clientX:number,clientY:number): void {
    const bounds = this.canvas.getBoundingClientRect();
    const x = clientX-bounds.left, y = clientY-bounds.top;
    const hover = this.projected.find(p => Math.hypot(p.x-x,p.y-y) < Math.max(12,p.radius+5));
    const target = this.labelAt(clientX,clientY) ?? hover?.node.id ?? this.ringAt(x,y,4);
    if (this.hoverId !== target) {
      this.hoverId=target;
      this.canvas.style.cursor = target ? 'pointer' : 'grab';
      this.invalidate();
    }
  }

  private attachEvents(): void {
    const on = (target: EventTarget, name: string, handler: EventListener, options?: AddEventListenerOptions) => {
      target.addEventListener(name, handler, options); this.disposers.push(() => target.removeEventListener(name, handler, options));
    };
    on(this.canvas, 'pointerdown', ((event: PointerEvent) => {
      this.pointerCount++;
      if (this.pointerCount > 1) { if (this.pointerStart) this.pointerStart.moved = true; return; }
      this.pointerStart = { x: event.clientX, y: event.clientY, id: event.pointerId, type: event.pointerType, moved: event.button !== 0,
        hit: !this.zen && event.button === 0 ? this.pick(event.clientX,event.clientY,event.pointerType==='touch') : undefined };
      this.flight = null;
    }) as EventListener);
    on(this.canvas, 'pointermove', ((event: PointerEvent) => {
      const start = this.pointerStart;
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > (start.type === 'touch' ? 10 : 6)) start.moved = true;
      if (!this.zen && !this.interacting && !start) {
        this.pointer = {x:event.clientX,y:event.clientY};
        this.updateHover(event.clientX,event.clientY);
      }
    }) as EventListener);
    on(this.canvas, 'pointerup', ((event: PointerEvent) => {
      const start = this.pointerStart;
      this.pointerCount = Math.max(0, this.pointerCount - 1);
      if (start && start.id === event.pointerId && !start.moved && this.pointerCount === 0) {
        if(this.zen)this.callbacks.onExitZen?.();
        else if(start.hit)this.callbacks.onSelect(...start.hit);
      }
      if (!this.pointerCount) this.pointerStart = null;
    }) as EventListener);
    on(this.canvas, 'pointercancel', (() => { this.pointerCount = 0; this.pointerStart = null; this.interacting = false; this.callbacks.onInteraction(false); }) as EventListener);
    on(this.canvas, 'pointerleave', (() => {this.pointer=null;this.hoverId=null;this.invalidate();}) as EventListener);
    on(this.canvas, 'dblclick', ((event:MouseEvent) => {if(this.zen)return;const bounds=this.canvas.getBoundingClientRect();const hit=this.projected.find(p=>Math.hypot(p.x-event.clientX+bounds.left,p.y-event.clientY+bounds.top)<Math.max(12,p.radius+7));if(hit?.node.kind==='folder'||hit?.node.kind==='root')this.callbacks.onExplore?.(hit.node.id);}) as EventListener);
    on(this.canvas, 'contextmenu', ((event: Event) => event.preventDefault()) as EventListener);
    on(document, 'visibilitychange', (() => {
      this.lastFrame = 0;
      if (document.hidden) { if (this.frame) cancelAnimationFrame(this.frame); this.frame = 0; }
      else this.invalidate();
    }) as EventListener);
    on(this.canvas, 'webglcontextlost', ((event: Event) => {
      event.preventDefault(); this.contextLost = true;
      if (this.frame) cancelAnimationFrame(this.frame); this.frame = 0;
      this.releaseLostContextResources();
      this.callbacks.onError?.('Il contesto 3D è stato sospeso. Puoi continuare dall’elenco; la scena si ripristina appena disponibile.');
    }) as EventListener);
    on(this.canvas, 'webglcontextrestored', (() => { this.contextLost = false; this.lastFrame = 0; this.invalidate(); }) as EventListener);
  }

  private pick(clientX: number, clientY: number, touch: boolean): Hit | undefined {
    const bounds = this.canvas.getBoundingClientRect();
    const x = clientX - bounds.left, y = clientY - bounds.top;
    this.ray.setFromCamera(new THREE.Vector2(x / this.width * 2 - 1, 1 - y / this.height * 2), this.camera);
    const named=this.labelAt(clientX,clientY);
    if(named)return [named];
    const actual: Array<{ id: string | null; distance: number }> = [];
    const sphere = new THREE.Sphere();
    const intersection = new THREE.Vector3();
    sphere.set(new THREE.Vector3(), CORE_RADIUS * this.coreScale * 1.07);
    if (this.ray.ray.intersectSphere(sphere, intersection)) actual.push({ id: null, distance: intersection.distanceTo(this.camera.position) });
    const expanded: Array<{ item: Projected; score: number }> = [];
    for (const item of this.projected) {
      const distancePx = Math.hypot(item.x - x, item.y - y);
      if (distancePx > item.radius + (touch ? 18 : 10)) continue;
      sphere.set(item.position, item.worldRadius);
      if (this.ray.ray.intersectSphere(sphere, intersection)) actual.push({ id: item.node.id, distance: intersection.distanceTo(this.camera.position) });
      if (!this.occluded(item)) expanded.push({ item, score: distancePx / Math.max(8, item.radius + 4) });
    }
    actual.sort((a, b) => a.distance - b.distance);
    if (actual.length) return [actual[0].id];
    expanded.sort((a, b) => a.score - b.score || a.item.depth - b.item.depth);
    if (!expanded.length) {
      const ring=this.ringAt(x,y,touch?7:4);
      if(ring || this.selectedId || this.contextFolderId)return [ring];
      return;
    }
    const first = expanded[0];
    const candidates = expanded.filter(candidate => candidate.score < first.score + .5).slice(0, 5).map(candidate => candidate.item.node.id);
    return [first.item.node.id, candidates.length > 1 ? candidates : undefined];
  }

  private invalidate(): void {
    this.dirty = true;
    if (!this.frame && !this.inFrame && !this.disposed && this.visible && !document.hidden && !this.contextLost) this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (timestamp: number): void => {
    this.frame = 0;
    if (this.disposed || !this.visible || document.hidden || this.contextLost) { this.lastFrame = 0; return; }
    this.inFrame = true;
    const start = performance.now();
    const dt = this.lastFrame ? Math.max(0, (timestamp - this.lastFrame) / 1000) : 0;
    this.lastFrame = timestamp;
    const moving = !!this.graph?.nodes.length && !this.paused && !this.reducedMotion;
    // Advance the node and camera together before interpolation and projection.
    if (moving) this.computePositions(dt * ORBIT_RATE * (this.appearance?.orbitSpeed ?? 1));
    if (this.flight) {
      // Shader compilation or a resumed tab can delay the first paint. Advance
      // at most one quarter of a flight per frame, even after a long stall.
      const flight=this.flight;
      flight.elapsedMs += THREE.MathUtils.clamp(timestamp-flight.start,0,flight.duration/4);
      flight.start=Math.max(flight.start,timestamp);
      const t = Math.min(1,flight.elapsedMs/flight.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.flight.from, this.flight.to, ease);
      this.controls.target.lerpVectors(this.flight.targetFrom, this.flight.targetTo, ease);
      if (t >= 1) this.flight = null;
    }
    const controlsChanged = this.controls.update();
    this.camera.updateMatrixWorld();
    if (moving && this.pointer && !this.interacting && !this.pointerStart) this.updateHover(this.pointer.x, this.pointer.y);
    this.updateBodies();
    if (this.disk) (this.disk.material as THREE.ShaderMaterial).uniforms.uTime.value = this.elapsed / ORBIT_RATE;
    this.stellarField.followCamera(this.camera.position);
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
    const renderMs = performance.now() - start;
    this.frameAverage = this.frameAverage * .94 + Math.max(renderMs, dt * 1000) * .06;
    if (this.appearance?.quality === 'auto' && moving) {
      if (this.frameAverage > 36) this.slowSamples++; else this.slowSamples = Math.max(0, this.slowSamples - 2);
      if (this.slowSamples > 150 && this.currentQuality !== 'economy') {
        this.currentQuality = this.currentQuality === 'high' ? 'balanced' : 'economy'; this.slowSamples = 0; this.setResolution(); this.buildStars();
      }
    }
    if (timestamp - this.lastStats > 1000 || this.drawn !== this.lastDrawn || (this.graph?.notes.length ?? 0) !== this.lastIndexed || this.currentQuality !== this.lastReportedQuality) {
      this.lastStats = timestamp;
      this.lastDrawn = this.drawn; this.lastIndexed = this.graph?.notes.length ?? 0; this.lastReportedQuality = this.currentQuality;
      this.callbacks.onStats?.({ drawn: this.drawn, indexed: this.graph?.notes.length ?? 0, edges: this.visibleEdges, frameMs: Math.round(renderMs * 10) / 10, fps: moving || this.interacting ? Math.round(1000 / Math.max(1, this.frameAverage)) : 0, quality: this.currentQuality });
    }
    this.inFrame = false;
    if (moving || this.interacting || this.flight || controlsChanged) this.frame = requestAnimationFrame(this.tick);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.disposers.forEach(dispose => dispose());
    this.controls.dispose();
    for (const child of [...this.linkGroup.children]) { (child as THREE.Line).geometry?.dispose(); this.linkGroup.remove(child); }
    this.lineMaterial.dispose(); this.hierarchyMaterial.dispose();
    disposeTree(this.content); disposeTree(this.orbitGroup); disposeTree(this.coreGroup);
    this.selectionRing.geometry.dispose(); (this.selectionRing.material as THREE.Material).dispose();
    this.stellarField.dispose();
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove(); this.labelLayer.remove();
    this.graph = null; this.positions.clear(); this.projected = [];
  }
}
