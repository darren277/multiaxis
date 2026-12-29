import * as THREE from 'three'
import * as TWEEN from '@tweenjs/tween.js'

import { hideOverlay, showOverlay } from '../chart/chartOverlay'
import {
    smooth,
    stack,
    streamsOf,
    validateRiver,
    widest,
    yearTotal,
} from './layout'

const COLORS = [
    '#56b4e9',
    '#e69f00',
    '#2fc79a',
    '#f0e442',
    '#d98bc0',
    '#ff7a45',
    '#9d9bff',
    '#b5d334',
]
const NIGHT = '#0b1423'
const LENGTH = 150
const WIDTH = 62
const ACROSS = 6 // steps over the width of a band, for its rounded back

function escapeHtml(text: string) {
    const codes: Record<string, number> = {
        '&': 38,
        '<': 60,
        '>': 62,
        '"': 34,
        "'": 39,
    }
    return text.replace(/[&<>"']/g, (c) => `&#${codes[c]};`)
}

function textSprite(text: string, color: string, height: number) {
    const canvas = document.createElement('canvas')
    const c = canvas.getContext('2d')!
    const font = '600 52px system-ui'
    c.font = font
    canvas.width = Math.ceil(c.measureText(text).width) + 24
    canvas.height = 72
    c.font = font
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.lineWidth = 10
    c.strokeStyle = NIGHT
    c.strokeText(text, 12, 38)
    c.fillStyle = color
    c.fillText(text, 12, 38)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map,
            transparent: true,
            depthTest: false,
            depthWrite: false,
        }),
    )
    sprite.scale.set((height * canvas.width) / canvas.height, height, 1)
    sprite.renderOrder = 5
    return sprite
}

function drawRiver(scene: THREE.Scene, input: any, drawing: any) {
    const data = validateRiver(input)
    const { camera, controls, renderer, tweenGroup } = drawing.data
    const { branches, streams } = streamsOf(data.topics)
    const [firstYear, firstMonth] = data.start.split('-').map(Number)
    const months = Object.values(streams[0].topic.series!)[0].length
    const xOf = (month: number) => (month / (months - 1) - 0.5) * LENGTH
    const yearOf = (month: number) =>
        firstYear + Math.floor((firstMonth - 1 + month) / 12)

    scene.background = new THREE.Color(NIGHT)
    scene.add(new THREE.HemisphereLight(0xffffff, 0x3c4a60, 2.1))
    const sun = new THREE.DirectionalLight(0xffffff, 1.9)
    sun.position.set(-30, 60, -70)
    scene.add(sun)

    // --- Bands ---
    const members = branches.map((_, b) =>
        streams.flatMap((s, i) => (s.branch === b ? [i] : [])),
    )
    const colors = streams.map(({ branch, rank }) => {
        // Topics of one branch share a colour, from darker to lighter.
        const color = new THREE.Color(COLORS[branch % COLORS.length])
        const count = members[branch].length
        const shade = count > 1 ? rank / (count - 1) - 0.5 : 0
        return color.lerp(
            new THREE.Color(shade < 0 ? '#000000' : '#ffffff'),
            Math.abs(shade) * 0.55,
        )
    })
    const index: number[] = []
    for (let i = 0; i < months - 1; i++)
        for (let k = 0; k < ACROSS; k++) {
            const a = i * (ACROSS + 1) + k
            const b = a + ACROSS + 1
            index.push(a, a + 1, b, b, a + 1, b + 1)
        }
    const bands = streams.map((_, s) => {
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute(
            'position',
            new THREE.BufferAttribute(
                new Float32Array(months * (ACROSS + 1) * 3),
                3,
            ),
        )
        geometry.setIndex(index)
        const mesh = new THREE.Mesh(
            geometry,
            new THREE.MeshLambertMaterial({
                color: colors[s],
                side: THREE.DoubleSide,
            }),
        )
        mesh.frustumCulled = false
        mesh.userData.stream = s
        scene.add(mesh)
        return mesh
    })

    // --- State ---
    let measure = data.measures[0].id
    let shares = false
    let open: number | undefined // the branch that is shown on its own
    const flowsFor = (id: string) =>
        streams.map((s) => smooth(s.topic.series![id]))
    const cache = new Map([[measure, flowsFor(measure)]])
    let flows = cache.get(measure)!
    let weights = streams.map(() => 1)
    let share = 0
    let edges = stack(flows, weights, WIDTH, share)
    const labels = new THREE.Group()
    scene.add(labels)

    function shape() {
        edges = stack(flows, weights, WIDTH, share)
        bands.forEach((band, s) => {
            const { low, high } = edges[s]
            const at = band.geometry.attributes
                .position as THREE.BufferAttribute
            for (let i = 0; i < months; i++) {
                const wide = high[i] - low[i]
                // The back of a band is an arch, higher where it is wider.
                const rise = Math.sqrt(wide) * 0.85
                for (let k = 0; k <= ACROSS; k++) {
                    const t = k / ACROSS
                    at.setXYZ(
                        i * (ACROSS + 1) + k,
                        xOf(i),
                        rise * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)),
                        low[i] + wide * t,
                    )
                }
            }
            at.needsUpdate = true
            band.geometry.computeVertexNormals()
            band.geometry.computeBoundingSphere()
            band.visible = weights[s] > 0.001
        })
    }
    function name() {
        for (const sprite of labels.children as THREE.Sprite[]) {
            sprite.material.map?.dispose()
            sprite.material.dispose()
        }
        labels.clear()
        const add = (text: string, first: number, last: number) => {
            const at = widest(edges, first, last)
            if (at.width < 1.1) return
            const label = textSprite(
                text,
                '#ffffff',
                Math.min(4, 1.5 + at.width * 0.16),
            )
            label.position.set(xOf(at.month), 4.5, at.middle)
            labels.add(label)
        }
        if (open === undefined)
            members.forEach((list, b) =>
                add(branches[b].label, list[0], list[list.length - 1]),
            )
        else for (const s of members[open]) add(streams[s].topic.label, s, s)
    }
    let flight: TWEEN.Tween<{ t: number }> | undefined
    function flow() {
        if (!cache.has(measure)) cache.set(measure, flowsFor(measure))
        const from = { flows, weights, share }
        const to = {
            flows: cache.get(measure)!,
            weights: streams.map((s) =>
                open === undefined || s.branch === open ? 1 : 0,
            ),
            share: shares ? 1 : 0,
        }
        flight?.stop()
        labels.visible = false
        const set = (t: number) => {
            const mix = (a: number, b: number) => a + (b - a) * t
            // Measures have different sizes: compare them as parts of their peak.
            flows =
                t === 1 || from.flows === to.flows
                    ? to.flows
                    : from.flows.map((f, s) =>
                          f.map((v, i) =>
                              mix(
                                  v / peak(from.flows),
                                  to.flows[s][i] / peak(to.flows),
                              ),
                          ),
                      )
            weights = from.weights.map((w, s) => mix(w, to.weights[s]))
            share = mix(from.share, to.share)
            shape()
        }
        const finish = () => {
            set(1)
            name()
            labels.visible = true
        }
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
            return finish()
        flight = new TWEEN.Tween({ t: 0 }, tweenGroup)
            .to({ t: 1 }, 1100)
            .easing(TWEEN.Easing.Cubic.InOut)
            .onUpdate(({ t }) => set(t))
            .onComplete(finish)
            .start()
    }
    const peaks = new Map<number[][], number>()
    function peak(all: number[][]) {
        if (!peaks.has(all))
            peaks.set(
                all,
                Math.max(
                    1e-9,
                    ...all[0].map((_, i) =>
                        all.reduce((sum, f) => sum + f[i], 0),
                    ),
                ),
            )
        return peaks.get(all)!
    }

    // --- Years along the bank ---
    const years = Math.ceil((months + firstMonth - 1) / 12)
    const every = years > 60 ? 10 : years > 30 ? 5 : years > 14 ? 2 : 1
    const marks: THREE.Vector3[] = []
    for (let y = 0; y < years; y++) {
        const month = y * 12 - (firstMonth - 1)
        if (month < 0 || month > months - 1) continue
        const x = xOf(month)
        marks.push(
            new THREE.Vector3(x, -0.4, -WIDTH / 2 - 2),
            new THREE.Vector3(x, -0.4, WIDTH / 2 + 2),
        )
        if (y % every) continue
        const label = textSprite(String(firstYear + y), '#a9bdd6', 2.5)
        label.position.set(x, 0, WIDTH / 2 + 5)
        scene.add(label)
    }
    scene.add(
        new THREE.LineSegments(
            new THREE.BufferGeometry().setFromPoints(marks),
            new THREE.LineBasicMaterial({
                color: '#5b7290',
                transparent: true,
                opacity: 0.35,
            }),
        ),
    )
    const cursor = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, -WIDTH / 2 - 2),
            new THREE.Vector3(0, 0, WIDTH / 2 + 2),
        ]),
        new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false }),
    )
    cursor.renderOrder = 4
    cursor.visible = false
    scene.add(cursor)

    // --- Details ---
    const number = (n: number) => n.toLocaleString('en')
    const measureLabel = () =>
        data.measures.find((m) => m.id === measure)!.label.toLowerCase()
    const total = (s: number, year: number) =>
        yearTotal(streams[s].topic.series![measure], data.start, year)
    const list = (rows: string[]) =>
        `<ul style="padding-left:18px;margin:6px 0">${rows.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>`
    const paragraph = (text: string) =>
        `<p style="margin:6px 0">${escapeHtml(text)}</p>`
    function details(s: number, year: number, whole: boolean) {
        const { topic, branch } = streams[s]
        const among = whole ? members[branch] : [s]
        const sum = among.reduce((a, i) => a + total(i, year), 0)
        const all = streams.reduce((a, _, i) => a + total(i, year), 0)
        const parts = topic.years?.[String(year)] ?? []
        showOverlay(
            `<h3 style="margin:0 0 6px">${escapeHtml(whole ? branches[branch].label : topic.label)}, ${year}</h3>` +
                paragraph(
                    `${number(sum)} ${measureLabel()}${whole ? ', added up over its topics' : ''}` +
                        (all
                            ? `, ${Math.round((sum / all) * 100)}% of that year`
                            : ''),
                ) +
                (whole
                    ? list(
                          among
                              .map((i) => ({ i, n: total(i, year) }))
                              .filter(({ n }) => n)
                              .sort((a, b) => b.n - a.n)
                              .map(
                                  ({ i, n }) =>
                                      `${streams[i].topic.label}: ${number(n)}`,
                              ),
                      ) + paragraph('Click a stream to look inside it.')
                    : parts.length
                      ? list(
                            parts.map((p) =>
                                [
                                    p.label,
                                    [
                                        p.days != null && `${p.days} days`,
                                        p.amount != null &&
                                            `${number(p.amount)} in all`,
                                    ]
                                        .filter(Boolean)
                                        .join(', '),
                                ].join(': '),
                            ),
                        )
                      : ''),
        )
    }

    // --- Controls ---
    const bar = document.createElement('div')
    bar.id = 'river-controls'
    bar.style.cssText =
        'position:fixed;left:12px;top:76px;z-index:10000;padding:9px 12px;border-radius:6px;background:rgba(16,24,38,.85);color:#fff;font:13px/1.6 system-ui'
    const title = document.createElement('div')
    title.textContent = data.title ?? 'River'
    bar.append(title)
    const redraw: (() => void)[] = []
    const row = (text: string) => {
        const div = document.createElement('div')
        div.style.marginTop = '4px'
        div.textContent = text + ' '
        bar.append(div)
        return div
    }
    const button = (
        parent: HTMLElement,
        text: string,
        on: () => boolean,
        act: () => void,
    ) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.textContent = text
        b.style.cssText =
            'margin-left:5px;padding:3px 9px;border:0;border-radius:4px;color:#fff;font:inherit;cursor:pointer'
        b.addEventListener('click', () => {
            act()
            update()
            flow()
        })
        redraw.push(() => {
            b.style.background = on() ? '#3d5f8a' : '#24344c'
            b.setAttribute('aria-pressed', String(on()))
        })
        parent.append(b)
        return b
    }
    const width = row('Width:')
    for (const m of data.measures)
        button(
            width,
            m.label,
            () => measure === m.id,
            () => (measure = m.id),
        )
    const size = row('Show:')
    button(
        size,
        'Amount',
        () => !shares,
        () => (shares = false),
    )
    button(
        size,
        'Share',
        () => shares,
        () => (shares = true),
    )
    const back = row('')
    const whole = button(
        back,
        '← Whole river',
        () => false,
        () => {
            open = undefined
            hideOverlay()
        },
    )
    whole.style.marginLeft = '0'
    const where = document.createElement('span')
    where.style.marginLeft = '8px'
    back.append(where)
    function update() {
        redraw.forEach((r) => r())
        back.style.display = open === undefined ? 'none' : ''
        where.textContent = open === undefined ? '' : branches[open].label
    }
    document.body.append(bar)

    // --- Pointer ---
    const canvas = renderer.domElement as HTMLCanvasElement
    const tooltip = document.createElement('div')
    tooltip.id = 'river-tooltip'
    tooltip.style.cssText =
        'position:fixed;display:none;z-index:10001;padding:4px 8px;border-radius:4px;background:#172134;color:#fff;font:13px system-ui;pointer-events:none'
    document.body.append(tooltip)
    const ray = new THREE.Raycaster()
    function pick(e: PointerEvent) {
        const rect = canvas.getBoundingClientRect()
        ray.setFromCamera(
            new THREE.Vector2(
                ((e.clientX - rect.left) / rect.width) * 2 - 1,
                -((e.clientY - rect.top) / rect.height) * 2 + 1,
            ),
            camera,
        )
        const hit = ray.intersectObjects(
            bands.filter((b) => b.visible),
            false,
        )[0]
        if (!hit) return undefined
        const month = Math.round((hit.point.x / LENGTH + 0.5) * (months - 1))
        return {
            stream: hit.object.userData.stream as number,
            year: yearOf(Math.min(months - 1, Math.max(0, month))),
            x: hit.point.x,
        }
    }
    let press: { x: number; y: number } | undefined
    canvas.addEventListener('pointerdown', (e) => {
        press = { x: e.clientX, y: e.clientY }
    })
    canvas.addEventListener('pointermove', (e) => {
        const hit = e.buttons ? undefined : pick(e)
        canvas.style.cursor = hit ? 'pointer' : ''
        tooltip.style.display = hit ? 'block' : 'none'
        cursor.visible = !!hit
        if (!hit) return
        cursor.position.set(hit.x, 5, 0)
        const { topic, branch } = streams[hit.stream]
        tooltip.textContent = `${branches[branch].label === topic.label ? '' : branches[branch].label + ' / '}${topic.label} · ${hit.year}: ${number(total(hit.stream, hit.year))} ${measureLabel()}`
        tooltip.style.left =
            Math.min(e.clientX + 14, window.innerWidth - 360) + 'px'
        tooltip.style.top = e.clientY + 14 + 'px'
    })
    canvas.addEventListener('pointerleave', () => {
        tooltip.style.display = 'none'
        cursor.visible = false
    })
    canvas.addEventListener('pointerup', (e) => {
        const still =
            press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5
        press = undefined
        const hit = still && pick(e)
        if (!hit) return
        const { branch } = streams[hit.stream]
        if (open === undefined && members[branch].length > 1) {
            open = branch
            update()
            flow()
            details(hit.stream, hit.year, true)
        } else details(hit.stream, hit.year, false)
    })

    camera.fov = 35
    camera.far = 3000
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const distance = Math.max(
        (LENGTH + 34) / camera.aspect / 2 / half,
        (WIDTH + 22) / 2 / half,
    )
    const centre = new THREE.Vector3(0, 0, 1)
    camera.position.set(0, distance * 0.86, 1 + distance * 0.6)
    camera.updateProjectionMatrix()
    controls?.target?.copy(centre)
    controls?.update?.()
    update()
    shape()
    name()
}

const riverDrawing = {
    sceneElements: [],
    drawFuncs: [{ func: drawRiver, dataSrc: 'npm_river', dataType: 'json' }],
    eventListeners: null,
    animationCallback: () => {},
    data: {},
    sceneConfig: {
        startPosition: { x: 0, y: 130, z: 90 },
        clippingPlane: 3000,
    },
}

export { riverDrawing }
