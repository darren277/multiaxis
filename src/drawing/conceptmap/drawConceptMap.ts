import * as THREE from 'three'
import * as TWEEN from '@tweenjs/tween.js'

import { hideOverlay, showOverlay } from '../chart/chartOverlay'
import { mountLegend } from '../reusables/legend'
import {
    byAxes,
    byGroup,
    bySimilarity,
    DEPTH,
    heartOf,
    HEIGHT,
    outOfPlace,
    relatives,
    scaled,
    validateConceptMap,
    WIDTH,
} from './layout'
import type { Point } from './layout'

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
const RADIUS = 0.72
const NAMED = 7 // relatives that get their name in the scene

type Arrangement = 'similarity' | 'group' | 'axes'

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

// Later groups get a lighter or darker version of the first eight colours.
function groupColor(index: number) {
    if (index < 0) return new THREE.Color('#a3a8b0')
    const color = new THREE.Color(COLORS[index % COLORS.length])
    const round = Math.floor(index / COLORS.length)
    if (round)
        color.lerp(new THREE.Color(round % 2 ? '#ffffff' : '#000000'), 0.4)
    return color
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

function clear(group: THREE.Group) {
    group.traverse((o: any) => {
        o.geometry?.dispose()
        o.material?.map?.dispose()
        o.material?.dispose()
    })
    group.clear()
}

const shorten = (text: string, length: number) =>
    text.length > length ? text.slice(0, length - 1).trimEnd() + '…' : text

function drawConceptMap(scene: THREE.Scene, input: any, drawing: any) {
    const map = validateConceptMap(input)
    const { camera, controls, renderer, tweenGroup } = drawing.data
    const { items, groups, dimensions } = map
    const near = relatives(map)
    const misfits = outOfPlace(map, near)
    const groupIndex = new Map(groups.map((g, i) => [g.id, i]))
    const groupName = new Map(groups.map((g) => [g.id, g.label]))
    const colorOf = (id?: string | null) =>
        groupColor(id == null ? -1 : (groupIndex.get(id) ?? -1))
    const colors = items.map((item) => colorOf(item.group))

    scene.background = new THREE.Color(NIGHT)
    scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 2.6))
    const sun = new THREE.DirectionalLight(0xffffff, 1.4)
    sun.position.set(-40, 100, 60)
    scene.add(sun)
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(WIDTH + 24, DEPTH + 20),
        new THREE.MeshBasicMaterial({ color: '#101c2e' }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -0.9
    scene.add(floor)

    const dots = new THREE.InstancedMesh(
        new THREE.SphereGeometry(RADIUS, 18, 14),
        new THREE.MeshLambertMaterial(),
        items.length,
    )
    dots.frustumCulled = false
    scene.add(dots)
    // Thin stems tie raised points to their place on the map.
    const stems = new THREE.LineSegments(
        new THREE.BufferGeometry().setAttribute(
            'position',
            new THREE.BufferAttribute(new Float32Array(items.length * 6), 3),
        ),
        new THREE.LineBasicMaterial({
            color: '#7f93ad',
            transparent: true,
            opacity: 0.4,
        }),
    )
    stems.frustumCulled = false
    scene.add(stems)
    const ground = new THREE.Group() // discs, axes and group names
    const marks = new THREE.Group() // lines and names around the selection
    scene.add(ground, marks)

    // --- State ---
    let arrangement: Arrangement = 'similarity'
    const usable = dimensions.filter((d) => scaled(map, d.id))
    let across = usable[0]?.id ?? ''
    let along = usable[1]?.id ?? across
    let height = ''
    let selected: number | undefined
    let showMisfits = false
    let query = ''
    const similar = bySimilarity(map)
    const grouped = byGroup(map)
    const now = similar.map((p) => new THREE.Vector3(p.x, 0, p.z))
    let flight: TWEEN.Tween<{ t: number }> | undefined

    const flat = (): Point[] =>
        arrangement === 'similarity'
            ? similar
            : arrangement === 'group'
              ? grouped.points
              : byAxes(map, across, along)

    // --- Drawing the points ---
    const place = new THREE.Matrix4()
    const size = new THREE.Vector3()
    const upright = new THREE.Quaternion()
    function lit(i: number) {
        const words = query.toLowerCase().split(/\s+/).filter(Boolean)
        if (words.length) {
            const text = items[i].label.toLowerCase()
            return words.every((w) => text.includes(w))
        }
        if (showMisfits) return misfits.some((m) => m.index === i)
        if (selected !== undefined)
            return i === selected || near[selected].some((r) => r.index === i)
        return true
    }
    function paint() {
        const shade = new THREE.Color(NIGHT)
        const color = new THREE.Color()
        for (let i = 0; i < items.length; i++) {
            color.copy(colors[i])
            if (!lit(i)) color.lerp(shade, 0.78)
            if (i === selected) color.lerp(new THREE.Color('#ffffff'), 0.5)
            dots.setColorAt(i, color)
        }
        dots.instanceColor!.needsUpdate = true
        settle()
    }
    function settle() {
        const stem = stems.geometry.attributes.position as THREE.BufferAttribute
        now.forEach((p, i) => {
            size.setScalar(i === selected ? 1.7 : lit(i) ? 1 : 0.75)
            dots.setMatrixAt(i, place.compose(p, upright, size))
            stem.setXYZ(i * 2, p.x, -0.8, p.z)
            stem.setXYZ(i * 2 + 1, p.x, height ? p.y : -0.8, p.z)
        })
        dots.instanceMatrix.needsUpdate = true
        dots.computeBoundingSphere()
        stem.needsUpdate = true
    }

    // --- Lines from the selected point to its relatives ---
    function mark() {
        clear(marks)
        if (selected === undefined) return
        const from = now[selected]
        const close = near[selected]
        const strongest = close[0]?.weight ?? 1
        close.forEach(({ index, weight, kind }, rank) => {
            const to = now[index]
            const bend = from.clone().lerp(to, 0.5)
            bend.y += 2 + from.distanceTo(to) * 0.18
            marks.add(
                new THREE.Mesh(
                    new THREE.TubeGeometry(
                        new THREE.QuadraticBezierCurve3(from, bend, to),
                        24,
                        0.07 + 0.13 * (weight / strongest) ** 2,
                        6,
                    ),
                    new THREE.MeshBasicMaterial({
                        color: kind === 'copy' ? '#ffb000' : colors[index],
                        transparent: true,
                        opacity: 0.85,
                    }),
                ),
            )
            if (rank < NAMED) name(index, 1.7, '#dbe5f1', 30)
        })
        name(selected, 2.2, '#ffffff', 60)
    }
    function name(i: number, tall: number, color: string, length: number) {
        const label = textSprite(shorten(items[i].label, length), color, tall)
        label.position.copy(now[i]).add(new THREE.Vector3(0, 2.1, 0))
        marks.add(label)
    }

    // --- What lies on the ground in each arrangement ---
    function lay(
        text: string,
        color: string,
        tall: number,
        at: THREE.Vector3,
        align = 0,
    ) {
        const label = textSprite(text, color, tall)
        label.position.copy(at)
        label.position.x += (align * label.scale.x) / 2
        ground.add(label)
    }
    function dress() {
        clear(ground)
        const points = flat()
        if (arrangement === 'group') {
            for (const disc of grouped.discs) {
                const color = colorOf(disc.id)
                const plate = new THREE.Mesh(
                    new THREE.CircleGeometry(disc.radius, 48),
                    new THREE.MeshBasicMaterial({
                        color: color.clone().lerp(new THREE.Color(NIGHT), 0.75),
                    }),
                )
                plate.rotation.x = -Math.PI / 2
                plate.position.set(disc.x, -0.85, disc.z)
                ground.add(plate)
                lay(
                    groupName.get(disc.id) ?? 'No group',
                    '#' + color.getHexString(),
                    2.2,
                    new THREE.Vector3(disc.x, 0, disc.z + disc.radius + 1),
                )
            }
        } else if (arrangement === 'similarity') {
            // Names of the larger groups, where each is densest.
            const members = groups
                .map((g) => ({
                    g,
                    list: items.flatMap((item, i) =>
                        item.group === g.id ? [i] : [],
                    ),
                }))
                .filter(({ list }) => list.length >= 3)
                .sort((a, b) => b.list.length - a.list.length)
                .slice(0, 12)
            for (const { g, list } of members) {
                const heart = heartOf(points, list)
                lay(
                    g.label,
                    '#' + colorOf(g.id).getHexString(),
                    2.4,
                    new THREE.Vector3(heart.x, 0, heart.z - 2.4),
                )
            }
        } else {
            const [x, z] = [scaled(map, across), scaled(map, along)]
            const [w, d] = [WIDTH / 2, DEPTH / 2]
            ground.add(
                new THREE.Line(
                    new THREE.BufferGeometry().setFromPoints([
                        new THREE.Vector3(-w, -0.8, -d),
                        new THREE.Vector3(-w, -0.8, d),
                        new THREE.Vector3(w, -0.8, d),
                    ]),
                    new THREE.LineBasicMaterial({ color: '#8fa6c2' }),
                ),
            )
            if (x) {
                const y = d + 3
                lay(x.low, '#a9bdd6', 2, new THREE.Vector3(-w, 0, y), 1)
                lay(x.high, '#a9bdd6', 2, new THREE.Vector3(w, 0, y), -1)
                lay(
                    x.dimension.label + ' →',
                    '#ffffff',
                    2.4,
                    new THREE.Vector3(0, 0, y),
                )
            }
            if (z) {
                const at = -w - 1.5
                lay(z.low, '#a9bdd6', 2, new THREE.Vector3(at, 0, d - 1), -1)
                lay(z.high, '#a9bdd6', 2, new THREE.Vector3(at, 0, 1 - d), -1)
                lay(
                    '↑ ' + z.dimension.label,
                    '#ffffff',
                    2.4,
                    new THREE.Vector3(-w, 0, -d - 3),
                    1,
                )
            }
        }
    }

    function arrange(animate = true) {
        const rise = height ? scaled(map, height) : undefined
        const to = flat().map(
            (p, i) =>
                new THREE.Vector3(p.x, (rise?.values[i] ?? 0) * HEIGHT, p.z),
        )
        const from = now.map((p) => p.clone())
        flight?.stop()
        clear(ground)
        clear(marks)
        const finish = () => {
            now.forEach((p, i) => p.copy(to[i]))
            settle()
            dress()
            mark()
        }
        if (
            !animate ||
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        )
            return finish()
        flight = new TWEEN.Tween({ t: 0 }, tweenGroup)
            .to({ t: 1 }, 1600)
            .easing(TWEEN.Easing.Cubic.InOut)
            .onUpdate(({ t }) => {
                now.forEach((p, i) => p.lerpVectors(from[i], to[i], t))
                settle()
            })
            .onComplete(finish)
            .start()
    }

    // --- Details ---
    const row = (i: number, note: string) =>
        `<li style="margin:4px 0"><button type="button" data-item="${i}" style="padding:0;border:0;background:none;color:#9fd0ff;font:inherit;text-align:left;cursor:pointer">${escapeHtml(items[i].label)}</button> <span style="color:#a9bdd6">${escapeHtml(note)}</span></li>`
    const list = (rows: string[]) =>
        `<ul style="list-style:none;padding:0;margin:6px 0">${rows.join('')}</ul>`
    const paragraph = (text?: string) =>
        text ? `<p style="margin:6px 0">${escapeHtml(text)}</p>` : ''
    function details(i: number) {
        const item = items[i]
        const values = dimensions
            .filter((d) => item.values?.[d.id] != null)
            .map((d) => {
                const v = item.values![d.id]
                const text =
                    d.unit === 'year'
                        ? String(Math.round(v))
                        : v.toLocaleString('en', { maximumFractionDigits: 2 })
                return `${d.label}: ${text}`
            })
        const misfit = misfits.find((m) => m.index === i)
        showOverlay(
            `<h3 style="margin:0 0 6px">${escapeHtml(item.label)}</h3>` +
                paragraph(groupName.get(item.group ?? '')) +
                (misfit
                    ? paragraph(
                          `Out of place? ${misfit.there} of its ${misfit.of} closest relatives are in ${groupName.get(misfit.group)}.`,
                      )
                    : '') +
                paragraph(item.description) +
                paragraph(values.join(' · ')) +
                (near[i].length
                    ? paragraph('Closest relatives:') +
                      list(
                          near[i]
                              .slice(0, 12)
                              .map((r) =>
                                  row(
                                      r.index,
                                      [
                                          r.kind === 'copy' ? 'same text' : '',
                                          groupName.get(
                                              items[r.index].group ?? '',
                                          ) ?? '',
                                      ]
                                          .filter(Boolean)
                                          .join(' · '),
                                  ),
                              ),
                      )
                    : '') +
                paragraph(item.source),
        )
    }
    function select(i?: number) {
        selected = i
        if (i !== undefined && !lit(i)) {
            // Following a relative leaves the highlighting behind.
            query = search.value = ''
            showMisfits = false
            marked()
        }
        paint()
        mark()
        if (i === undefined) hideOverlay()
        else details(i)
    }
    document.addEventListener('click', (e) => {
        const button = (e.target as Element).closest?.(
            '#info-overlay [data-item]',
        )
        if (button) select(Number((button as HTMLElement).dataset.item))
    })

    // --- Controls ---
    const bar = document.createElement('div')
    bar.id = 'conceptmap-controls'
    bar.style.cssText =
        'position:fixed;left:12px;top:76px;z-index:10000;width:250px;padding:10px 12px;border-radius:6px;background:rgba(16,24,38,.88);color:#fff;font:13px/1.5 system-ui'
    for (const type of ['keydown', 'keyup', 'pointerdown'])
        bar.addEventListener(type, (e) => e.stopPropagation())
    const line = (text: string) => {
        const div = document.createElement('div')
        div.style.cssText = 'margin:0 0 7px'
        div.textContent = text
        bar.append(div)
        return div
    }
    const style =
        'padding:4px 8px;margin:3px 5px 0 0;border:0;border-radius:4px;color:#fff;font:inherit;cursor:pointer'
    const makeButton = (parent: HTMLElement, text: string, act: () => void) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = text
        button.style.cssText = style
        button.addEventListener('click', act)
        parent.append(button)
        return button
    }
    const makeSelect = (
        parent: HTMLElement,
        text: string,
        value: string,
        none: string | undefined,
        act: (id: string) => void,
    ) => {
        const label = document.createElement('label')
        label.style.cssText =
            'display:flex;justify-content:space-between;gap:8px;margin:4px 0'
        label.textContent = text
        const box = document.createElement('select')
        box.style.cssText = 'width:165px;font:inherit'
        if (none !== undefined) box.add(new Option(none, ''))
        for (const d of usable) box.add(new Option(d.label, d.id))
        box.value = value
        box.addEventListener('change', () => act(box.value))
        label.append(box)
        parent.append(label)
        return label
    }
    line(`${map.title ? map.title + ' · ' : ''}${items.length} items`)
    const choices = line('Arrange by')
    choices.append(document.createElement('br'))
    const buttons = (
        [
            ['similarity', 'Similarity'],
            ['group', 'Group'],
            ['axes', 'Axes'],
        ] as [Arrangement, string][]
    )
        .filter(([kind]) => kind !== 'axes' || usable.length > 1)
        .map(([kind, text]) => ({
            kind,
            button: makeButton(choices, text, () => {
                arrangement = kind
                marked()
                arrange()
            }),
        }))
    const trust = line('')
    trust.style.color = '#a9bdd6'
    const axes = line('')
    makeSelect(axes, 'Across', across, undefined, (id) => {
        across = id
        arrange()
    })
    makeSelect(axes, 'Along', along, undefined, (id) => {
        along = id
        arrange()
    })
    if (usable.length)
        makeSelect(line(''), 'Height', '', 'flat', (id) => {
            height = id
            arrange()
        })
    const odd = makeButton(line(''), `Out of place · ${misfits.length}`, () => {
        showMisfits = !showMisfits
        query = search.value = ''
        selected = undefined
        marked()
        paint()
        mark()
        if (!showMisfits) return hideOverlay()
        showOverlay(
            '<h3 style="margin:0 0 6px">Out of place?</h3>' +
                paragraph(
                    misfits.length
                        ? 'Their closest relatives are mostly in one other group:'
                        : 'Every item is among its own kind.',
                ) +
                list(
                    misfits
                        .slice(0, 60)
                        .map((m) =>
                            row(
                                m.index,
                                `${groupName.get(items[m.index].group ?? '') ?? 'No group'} → ${groupName.get(m.group)} (${m.there} of ${m.of})`,
                            ),
                        ),
                ),
        )
    })
    const search = document.createElement('input')
    search.type = 'search'
    search.placeholder = 'Search titles'
    search.setAttribute('aria-label', 'Search titles')
    search.style.cssText =
        'width:100%;box-sizing:border-box;padding:6px;border:0;border-radius:4px;font:inherit'
    const found = document.createElement('div')
    found.style.cssText = 'margin-top:4px;color:#a9bdd6'
    search.addEventListener('input', () => {
        query = search.value
        showMisfits = false
        marked()
        paint()
        mark()
    })
    search.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return
        const first = items.findIndex((_, i) => lit(i))
        if (query.trim() && first >= 0) select(first)
    })
    bar.append(search, found)
    document.body.append(bar)
    function marked() {
        for (const { kind, button } of buttons) {
            button.style.background =
                kind === arrangement ? '#3d5f8a' : '#24344c'
            button.setAttribute('aria-pressed', String(kind === arrangement))
        }
        odd.style.background = showMisfits ? '#3d5f8a' : '#24344c'
        odd.setAttribute('aria-pressed', String(showMisfits))
        axes.style.display = arrangement === 'axes' ? '' : 'none'
        const kept = map.layouts?.similarity?.kept
        trust.textContent =
            arrangement === 'similarity' && kept != null
                ? `About ${Math.round(kept * 100)}% of true neighbours are close here. Click a point for the real ones.`
                : ''
        trust.style.display = trust.textContent ? '' : 'none'
        found.textContent = query.trim()
            ? `${items.filter((_, i) => lit(i)).length} found`
            : ''
    }

    mountLegend(
        groups.length <= 14
            ? groups.map((g) => ({
                  label: g.label,
                  color: '#' + colorOf(g.id).getHexString(),
              }))
            : [],
    )

    // --- Pointer ---
    const canvas = renderer.domElement as HTMLCanvasElement
    const tooltip = document.createElement('div')
    tooltip.id = 'conceptmap-tooltip'
    tooltip.style.cssText =
        'position:fixed;display:none;z-index:10001;max-width:340px;padding:4px 8px;border-radius:4px;background:#172134;color:#fff;font:13px system-ui;pointer-events:none'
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
        return ray.intersectObject(dots, false)[0]?.instanceId
    }
    let press: { x: number; y: number } | undefined
    canvas.addEventListener('pointerdown', (e) => {
        press = { x: e.clientX, y: e.clientY }
    })
    canvas.addEventListener('pointermove', (e) => {
        const i = e.buttons ? undefined : pick(e)
        canvas.style.cursor = i === undefined ? '' : 'pointer'
        tooltip.style.display = i === undefined ? 'none' : 'block'
        if (i === undefined) return
        const group = groupName.get(items[i].group ?? '')
        tooltip.textContent = items[i].label + (group ? ' · ' + group : '')
        tooltip.style.left =
            Math.min(e.clientX + 14, window.innerWidth - 350) + 'px'
        tooltip.style.top = e.clientY + 14 + 'px'
    })
    canvas.addEventListener('pointerleave', () => {
        tooltip.style.display = 'none'
    })
    canvas.addEventListener('pointerup', (e) => {
        const still =
            press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5
        press = undefined
        if (!still) return
        const i = pick(e)
        if (i !== undefined || selected !== undefined)
            select(i === selected ? undefined : i)
    })

    camera.fov = 35
    camera.far = 3000
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const distance =
        Math.max((WIDTH + 26) / camera.aspect, DEPTH + 16) / 2 / half
    // Leave room for the controls on the left.
    const centre = new THREE.Vector3(-8, 0, 2)
    camera.position.set(-8, distance * 0.92, 2 + distance * 0.48)
    camera.updateProjectionMatrix()
    controls?.target?.copy(centre)
    controls?.update?.()
    marked()
    paint()
    arrange(false)
}

const conceptMapDrawing = {
    sceneElements: [],
    drawFuncs: [
        { func: drawConceptMap, dataSrc: 'books_conceptmap', dataType: 'json' },
    ],
    eventListeners: null,
    animationCallback: () => {},
    data: {},
    sceneConfig: {
        startPosition: { x: 0, y: 120, z: 60 },
        clippingPlane: 3000,
    },
}

export { conceptMapDrawing }
