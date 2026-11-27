// `figure` drawing: spec-driven article figures, embedded by iframe.
//   embed.html?fig=<slug>/<id>[&theme=light|dark|auto]
// Kinds:
//   scatter3d  - points in a 3D "embedding space", recolourable by view.
//   layered3d  - a 2D SVG figure split on <g data-layer="n"> and painted onto
//                stacked planes, so orbiting separates the layers slightly.
import * as THREE from 'three'
import { ThreeJSDrawing } from '../../threejsDrawing'
import {
    FigureSpec,
    LayeredSpec,
    ScatterSpec,
    ThemeColors,
    figureUrlFromLocation,
    nearest,
    themeFromLocation,
} from './figureSpec'

const STYLE = `
.fig-ui{position:fixed;inset:0;pointer-events:none;font:13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
.fig-ui *{pointer-events:auto}
.fig-views{position:absolute;top:10px;left:10px;display:flex;gap:6px;flex-wrap:wrap}
.fig-views button{font:inherit;padding:4px 10px;border-radius:14px;cursor:pointer;border:1px solid var(--fig-grid);background:var(--fig-surface);color:var(--fig-text)}
.fig-views button[aria-pressed="true"]{border-color:var(--fig-text);font-weight:600}
.fig-note{position:absolute;top:44px;left:12px;color:var(--fig-muted);max-width:70%}
.fig-legend{position:absolute;bottom:10px;left:12px;display:flex;gap:14px;flex-wrap:wrap;color:var(--fig-text)}
.fig-legend span{display:inline-flex;align-items:center;gap:6px}
.fig-legend i{display:inline-block;width:10px;height:10px;border-radius:50%}
.fig-legend i.ring{background:transparent!important;border:2px solid}
.fig-hint{position:absolute;bottom:10px;right:12px;color:var(--fig-muted)}
.fig-tip{position:absolute;padding:6px 8px;border-radius:6px;background:var(--fig-surface);color:var(--fig-text);border:1px solid var(--fig-grid);max-width:260px;display:none;pointer-events:none}
.fig-tip b{display:block}
.fig-qlabel{position:absolute;transform:translate(10px,-50%);color:var(--fig-text);font-weight:600;white-space:nowrap;pointer-events:none}
.fig-error{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--fig-muted)}
`

type Ctx = {
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    renderer: THREE.WebGLRenderer
    controls: any
    colors: ThemeColors
    ui: HTMLElement
}

type PointHandle = {
    id: string
    group: string
    outcome?: 'worked' | 'failed'
    label: string
    solid: THREE.Mesh
    ring: THREE.Mesh
}

const state: {
    ctx?: Ctx
    points: PointHandle[]
    rings: THREE.Mesh[]
    halos: THREE.Mesh[]
    qLabels: { el: HTMLElement; pos: THREE.Vector3 }[]
    hoverTargets: THREE.Object3D[]
    spec?: FigureSpec
    view?: string
} = { points: [], rings: [], halos: [], qLabels: [], hoverTargets: [] }

function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    cls?: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (text) e.textContent = text
    return e
}

function setupUi(colors: ThemeColors): HTMLElement {
    const style = el('style')
    style.textContent = STYLE
    document.head.appendChild(style)
    const root = document.documentElement.style
    root.setProperty('--fig-surface', colors.surface)
    root.setProperty('--fig-text', colors.text)
    root.setProperty('--fig-muted', colors.muted)
    root.setProperty('--fig-grid', colors.grid)
    document.body.style.background = colors.surface
    const ui = el('div', 'fig-ui')
    document.body.appendChild(ui)
    return ui
}

/** Scroll-to-zoom only after the reader clicks in, so the iframe never steals page scroll. */
function guardZoom(ctx: Ctx) {
    const hint = el('div', 'fig-hint', 'Drag to orbit · click, then scroll to zoom')
    ctx.ui.appendChild(hint)
    if (!ctx.controls) return
    ctx.controls.enableZoom = false
    ctx.controls.enableDamping = true
    const canvas = ctx.renderer.domElement
    canvas.addEventListener('pointerdown', () => {
        ctx.controls.enableZoom = true
        hint.textContent = 'Drag to orbit · scroll to zoom · right-drag to pan'
    })
    document.addEventListener('mouseleave', () => {
        ctx.controls.enableZoom = false
        hint.textContent = 'Drag to orbit · click, then scroll to zoom'
    })
}

function placeCamera(ctx: Ctx, spec: FigureSpec) {
    const { position, target, fov } = spec.camera
    ctx.camera.fov = fov ?? 40
    ctx.camera.position.set(...position)
    ctx.camera.updateProjectionMatrix()
    if (ctx.controls?.target) {
        ctx.controls.target.set(...target)
        ctx.controls.update()
    } else {
        ctx.camera.lookAt(...target)
    }
}

// ── scatter3d ───────────────────────────────────────────────────────────

function groupColor(spec: ScatterSpec, colors: ThemeColors, group: string) {
    const i = spec.groups.findIndex((g) => g.id === group)
    return colors.series[Math.max(0, i) % colors.series.length]
}

function drawScatter(ctx: Ctx, spec: ScatterSpec) {
    const { scene, colors } = ctx
    const r = spec.pointRadius ?? 0.12

    // Faint reference box instead of numbered axes: the dimensions mean nothing on their own.
    const box = new THREE.Box3()
    spec.points.forEach((p) => box.expandByPoint(new THREE.Vector3(p.x, p.y, p.z)))
    box.expandByScalar(0.6)
    const helper = new THREE.Box3Helper(box, new THREE.Color(colors.grid))
    scene.add(helper)

    scene.add(new THREE.AmbientLight(0xffffff, 1.6))
    const dir = new THREE.DirectionalLight(0xffffff, 1.4)
    dir.position.set(5, 8, 6)
    scene.add(dir)

    const sphere = new THREE.SphereGeometry(r, 20, 14)
    const ringGeo = new THREE.RingGeometry(r * 0.72, r * 1.05, 28)

    spec.points.forEach((p) => {
        const solid = new THREE.Mesh(
            sphere,
            new THREE.MeshStandardMaterial({ color: colors.neutral, roughness: 0.6 }),
        )
        solid.position.set(p.x, p.y, p.z)
        solid.userData = { pointId: p.id }
        const ring = new THREE.Mesh(
            ringGeo,
            new THREE.MeshBasicMaterial({ color: colors.critical, side: THREE.DoubleSide }),
        )
        ring.position.copy(solid.position)
        ring.visible = false
        ring.userData = { pointId: p.id }
        scene.add(solid, ring)
        state.points.push({ id: p.id, group: p.group, outcome: p.outcome, label: p.label, solid, ring })
        state.rings.push(ring)
        state.hoverTargets.push(solid, ring)
    })

    // Queries: a larger dark marker, lines to the k nearest notes, and a halo
    // on each retrieved note so the retrieved set reads in every view.
    const haloGeo = new THREE.RingGeometry(r * 1.55, r * 1.8, 32)
    const haloMat = new THREE.MeshBasicMaterial({ color: colors.text, side: THREE.DoubleSide })
    spec.queries.forEach((q) => {
        const qPos = new THREE.Vector3(q.x, q.y, q.z)
        const marker = new THREE.Mesh(
            new THREE.OctahedronGeometry(r * 1.9),
            new THREE.MeshStandardMaterial({ color: colors.text, roughness: 0.4 }),
        )
        marker.position.copy(qPos)
        scene.add(marker)
        const pts: THREE.Vector3[] = []
        nearest(spec.points, q).forEach((p) => {
            const at = new THREE.Vector3(p.x, p.y, p.z)
            pts.push(qPos.clone(), at)
            const halo = new THREE.Mesh(haloGeo, haloMat)
            halo.position.copy(at)
            scene.add(halo)
            state.halos.push(halo)
        })
        const lines = new THREE.LineSegments(
            new THREE.BufferGeometry().setFromPoints(pts),
            new THREE.LineBasicMaterial({ color: colors.text, transparent: true, opacity: 0.9 }),
        )
        scene.add(lines)
        const label = el('div', 'fig-qlabel', q.label)
        ctx.ui.appendChild(label)
        state.qLabels.push({ el: label, pos: qPos })
    })

    // View toggle, note line, legend.
    const views = el('div', 'fig-views')
    views.setAttribute('role', 'group')
    views.setAttribute('aria-label', 'Colour the notes by')
    const note = el('div', 'fig-note')
    const legend = el('div', 'fig-legend')
    ctx.ui.append(views, note, legend)

    const buttons: HTMLButtonElement[] = []
    const apply = (viewId: string) => {
        const view = spec.views.find((v) => v.id === viewId) ?? spec.views[0]
        state.view = view.id
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view.id)))
        note.textContent = view.note ?? ''
        legend.replaceChildren()
        state.points.forEach((h) => {
            const mat = h.solid.material as THREE.MeshStandardMaterial
            h.solid.visible = true
            h.ring.visible = false
            if (view.colorBy === 'group') {
                mat.color.set(groupColor(spec, colors, h.group))
            } else if (view.colorBy === 'outcome') {
                if (h.outcome === 'failed') {
                    h.solid.visible = false
                    h.ring.visible = true
                } else {
                    mat.color.set(h.outcome === 'worked' ? colors.good : colors.neutral)
                }
            } else {
                mat.color.set(colors.neutral)
            }
        })
        const item = (color: string, text: string, ring = false) => {
            const s = el('span')
            const dot = el('i', ring ? 'ring' : undefined)
            dot.style.background = color
            dot.style.borderColor = color
            s.append(dot, document.createTextNode(text))
            legend.appendChild(s)
        }
        const queryItem = () => {
            const s = el('span', undefined, '◆ Query · ◯ a retrieved neighbour')
            legend.appendChild(s)
        }
        if (view.colorBy === 'group')
            spec.groups.forEach((g) => item(groupColor(spec, colors, g.id), g.label))
        else if (view.colorBy === 'outcome') {
            item(colors.good, 'Worked last time')
            item(colors.critical, 'Failed last time', true)
        } else item(colors.neutral, 'A stored note (all look alike to cosine distance)')
        queryItem()
    }
    spec.views.forEach((v) => {
        const b = el('button', undefined, v.label)
        b.type = 'button'
        b.dataset.view = v.id
        b.addEventListener('click', () => apply(v.id))
        buttons.push(b)
        views.appendChild(b)
    })
    apply(spec.views[0].id)

    // Hover tooltip.
    const tip = el('div', 'fig-tip')
    ctx.ui.appendChild(tip)
    const ray = new THREE.Raycaster()
    const ptr = new THREE.Vector2()
    ctx.renderer.domElement.addEventListener('pointermove', (e) => {
        const rect = ctx.renderer.domElement.getBoundingClientRect()
        ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
        ray.setFromCamera(ptr, ctx.camera)
        const hit = ray.intersectObjects(state.hoverTargets.filter((o) => o.visible), false)[0]
        const h = hit && state.points.find((p) => p.id === hit.object.userData.pointId)
        if (!h) {
            tip.style.display = 'none'
            return
        }
        const view = spec.views.find((v) => v.id === state.view)
        const g = spec.groups.find((x) => x.id === h.group)?.label ?? h.group
        const meta =
            view?.colorBy === 'group' ? g : view?.colorBy === 'outcome' ? (h.outcome === 'failed' ? 'Failed last time' : 'Worked last time') : ''
        tip.replaceChildren(el('b', undefined, h.label), document.createTextNode(meta))
        tip.style.display = 'block'
        tip.style.left = `${e.clientX + 12}px`
        tip.style.top = `${e.clientY + 12}px`
    })
}

// ── layered3d ───────────────────────────────────────────────────────────

function svgToTexture(svgText: string, w: number, h: number, scale = 3): Promise<THREE.CanvasTexture> {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => {
            const canvas = document.createElement('canvas')
            canvas.width = Math.round(w * scale)
            canvas.height = Math.round(h * scale)
            const c2d = canvas.getContext('2d')
            if (!c2d) return reject(new Error('no 2d context'))
            c2d.drawImage(img, 0, 0, canvas.width, canvas.height)
            const tex = new THREE.CanvasTexture(canvas)
            tex.colorSpace = THREE.SRGBColorSpace
            tex.anisotropy = 8
            resolve(tex)
        }
        img.onerror = () => reject(new Error('svg image failed to load'))
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText)
    })
}

async function drawLayered(ctx: Ctx, spec: LayeredSpec, baseUrl: string) {
    const res = await fetch(new URL(spec.svg, baseUrl))
    if (!res.ok) throw new Error(`svg ${res.status}`)
    const doc = new DOMParser().parseFromString(await res.text(), 'image/svg+xml')
    const svg = doc.documentElement
    const vb = (svg.getAttribute('viewBox') ?? '0 0 800 600').split(/[\s,]+/).map(Number)
    const [vw, vh] = [vb[2], vb[3]]
    const layers = Array.from(svg.querySelectorAll(':scope > g[data-layer]'))
        .map((g) => Number(g.getAttribute('data-layer')))
        .filter((n, i, a) => a.indexOf(n) === i)
        .sort((a, b) => a - b)
    if (!layers.length) layers.push(0)

    const width = spec.width ?? 10
    const height = (width * vh) / vw
    const spacing = spec.layerSpacing ?? 0.35
    const ser = new XMLSerializer()

    for (let i = 0; i < layers.length; i++) {
        const n = layers[i]
        const copy = svg.cloneNode(true) as Element
        copy.setAttribute('width', String(vw))
        copy.setAttribute('height', String(vh))
        copy.querySelectorAll(':scope > g[data-layer]').forEach((g) => {
            if (Number(g.getAttribute('data-layer')) !== n) g.remove()
        })
        // Non-layer children (background rect, defs) render on the bottom layer only.
        if (i > 0)
            Array.from(copy.children).forEach((c) => {
                if (c.tagName !== 'defs' && c.tagName !== 'style' && !c.hasAttribute('data-layer')) c.remove()
            })
        const tex = await svgToTexture(ser.serializeToString(copy), vw, vh)
        const plane = new THREE.Mesh(
            new THREE.PlaneGeometry(width, height),
            new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
        )
        plane.position.z = i * spacing
        plane.renderOrder = i
        ctx.scene.add(plane)
    }
}

// ── entry ───────────────────────────────────────────────────────────────

async function drawFigure(scene: THREE.Scene, threejsDrawing: ThreeJSDrawing) {
    const d: any = threejsDrawing.data
    const url = figureUrlFromLocation(window.location.search)
    const mode = themeFromLocation(window.location.search)
    if (!url) {
        document.body.textContent = 'No figure selected (?fig=<slug>/<id>).'
        return
    }
    let spec: FigureSpec
    try {
        const res = await fetch(url)
        if (!res.ok) throw new Error(String(res.status))
        spec = await res.json()
    } catch (err) {
        console.error('figure spec failed to load', err)
        document.body.textContent = 'Figure unavailable.'
        return
    }
    state.spec = spec
    const colors = spec.theme[mode]
    scene.background = new THREE.Color(colors.surface)
    document.title = spec.title
    d.renderer.domElement.setAttribute('role', 'img')
    d.renderer.domElement.setAttribute('aria-label', spec.alt)

    const ctx: Ctx = { scene, camera: d.camera, renderer: d.renderer, controls: d.controls, colors, ui: setupUi(colors) }
    state.ctx = ctx
    placeCamera(ctx, spec)
    guardZoom(ctx)
    try {
        if (spec.kind === 'scatter3d') drawScatter(ctx, spec)
        else {
            // A flat figure should tilt, not turn edge-on.
            if (ctx.controls) {
                ctx.controls.minAzimuthAngle = -0.6
                ctx.controls.maxAzimuthAngle = 0.6
                ctx.controls.minPolarAngle = Math.PI / 2 - 0.4
                ctx.controls.maxPolarAngle = Math.PI / 2 + 0.4
                ctx.controls.rotateSpeed = 0.5
            }
            await drawLayered(ctx, spec, new URL(url, window.location.href).href)
        }
    } catch (err) {
        console.error('figure draw failed', err)
        ctx.ui.appendChild(el('div', 'fig-error', 'Figure unavailable.'))
    }
}

function animate(_r: unknown, _t: number, _d: ThreeJSDrawing, camera: THREE.Camera) {
    state.rings.forEach((ring) => ring.visible && ring.quaternion.copy(camera.quaternion))
    state.halos.forEach((halo) => halo.quaternion.copy(camera.quaternion))
    const ctx = state.ctx
    if (!ctx) return
    const rect = ctx.renderer.domElement.getBoundingClientRect()
    const v = new THREE.Vector3()
    state.qLabels.forEach(({ el: label, pos }) => {
        v.copy(pos).project(camera)
        label.style.left = `${rect.left + ((v.x + 1) / 2) * rect.width}px`
        label.style.top = `${rect.top + ((1 - v.y) / 2) * rect.height}px`
        label.style.display = v.z < 1 ? 'block' : 'none'
    })
}

const figureDrawing = {
    sceneElements: [],
    drawFuncs: [{ func: drawFigure, dataSrc: null }],
    eventListeners: null,
    animationCallback: animate,
    data: {},
    sceneConfig: {
        startPosition: { x: 0, y: 0, z: 10 },
        lookAt: { x: 0, y: 0, z: 0 },
        background: 0xffffff,
        controller: 'orbital',
        clippingPlane: 500,
    },
}

export { figureDrawing }
