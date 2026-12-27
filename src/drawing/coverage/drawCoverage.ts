import * as THREE from 'three'
import * as TWEEN from '@tweenjs/tween.js'

import { hideOverlay, showOverlay } from '../chart/chartOverlay'
import { mountLegend } from '../reusables/legend'
import {
    heapRadius,
    layoutHeaps,
    layoutLand,
    PLOT,
    stonePosition,
    validateCoverage,
} from './layout'
import type { Coverage, Heap, Loose, Plot } from './layout'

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
const STONE = '#c3c8d0'
const TALLEST = 24
const FOOT = 6.4 // width of a block on its plot

type Measure = 'amount' | 'parts'
type Block = {
    plot: Plot
    mesh: THREE.Mesh
    label: THREE.Sprite
    split: THREE.Group
    suggested: Loose[]
    cubes?: THREE.InstancedMesh
}
type Hit =
    | { kind: 'block'; block: Block; part?: number }
    | { kind: 'suggested'; block: Block; item: Loose }
    | {
          kind: 'stone'
          heap: Heap
          item: Heap['items'][number]
          at: THREE.Vector3
      }
    | { kind: 'heap'; heap: Heap }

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

// Long names go on two lines, split near the middle.
function wrap(text: string) {
    if (text.length < 15) return [text]
    const spaces = [...text.matchAll(/ /g)].map((m) => m.index!)
    if (!spaces.length) return [text]
    const at = spaces.reduce((a, b) =>
        Math.abs(a - text.length / 2) <= Math.abs(b - text.length / 2) ? a : b,
    )
    return [text.slice(0, at), text.slice(at + 1)]
}

function textTexture(lines: string[], color: string) {
    const canvas = document.createElement('canvas')
    const c = canvas.getContext('2d')!
    const font = '600 56px system-ui'
    c.font = font
    canvas.width =
        Math.ceil(Math.max(...lines.map((l) => c.measureText(l).width))) + 24
    canvas.height = 14 + 62 * lines.length
    c.font = font
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineWidth = 10
    c.lineJoin = 'round'
    c.strokeStyle = '#0b1423'
    c.fillStyle = color
    lines.forEach((line, i) => {
        c.strokeText(line, canvas.width / 2, 40 + 62 * i)
        c.fillText(line, canvas.width / 2, 40 + 62 * i)
    })
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    return { map, ratio: canvas.width / canvas.height }
}

function sprite(text: string, color: string, line: number, widest = Infinity) {
    const lines = wrap(text)
    const height = line * lines.length
    const { map, ratio } = textTexture(lines, color)
    const label = new THREE.Sprite(
        new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }),
    )
    const size = Math.min(height, widest / ratio)
    label.scale.set(size * ratio, size, 1)
    return label
}

function drawCoverage(scene: THREE.Scene, input: any, drawing: any) {
    const data: Coverage = validateCoverage(input)
    const { camera, controls, renderer, tweenGroup } = drawing.data
    const unit = data.unit ?? 'items'
    const land = layoutLand(data.topics)
    const heaps = layoutHeaps(data, land.depth)
    const plain = new Map(data.topics.map((t) => [t.id, t.label]))
    const topicLabel = new Map(
        data.topics.map((t) => [
            t.id,
            t.parent ? `${t.label} (${plain.get(t.parent)})` : t.label,
        ]),
    )

    scene.background = new THREE.Color('#0b1423')
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334055, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 1.6)
    sun.position.set(-60, 120, 80)
    scene.add(sun)

    const color = (district: number) => COLORS[district % COLORS.length]
    land.districts.forEach((d, i) => {
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(d.width, d.depth),
            new THREE.MeshLambertMaterial({
                color: new THREE.Color(color(i)).lerp(
                    new THREE.Color('#0b1423'),
                    0.78,
                ),
            }),
        )
        ground.rotation.x = -Math.PI / 2
        ground.position.set(d.x, 0, d.z)
        scene.add(ground)
        const { map, ratio } = textTexture([d.label], color(i))
        const height = Math.min(4.4, (d.width - 3) / ratio)
        const name = new THREE.Mesh(
            new THREE.PlaneGeometry(height * ratio, height),
            new THREE.MeshBasicMaterial({ map, transparent: true }),
        )
        name.rotation.x = -Math.PI / 2
        name.position.set(d.x, 0.05, d.z + d.depth / 2 - 2.6)
        scene.add(name)
    })

    // --- Blocks: how much there is on each topic ---
    let measure: Measure = 'amount'
    const most = {
        amount: Math.max(1, ...land.plots.map((p) => p.topic.amount ?? 0)),
        parts: Math.max(
            1,
            ...land.plots.map((p) => p.topic.parts?.length ?? 0),
        ),
    }
    // Square root: a tenth of the amount is a third of the height.
    const rise = (amount: number) =>
        amount
            ? Math.max(0.25, Math.sqrt(amount / most.amount) * TALLEST)
            : 0.06
    const heightOf = ({ topic }: Plot) =>
        measure === 'amount'
            ? rise(topic.amount ?? 0)
            : Math.max(
                  0.06,
                  ((topic.parts?.length ?? 0) / most.parts) * TALLEST,
              )
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const hits = new Map<THREE.Object3D, (instance?: number) => Hit>()

    const blocks: Block[] = land.plots.map((plot) => {
        const material = new THREE.MeshLambertMaterial({
            color: color(plot.district),
        })
        const mesh = new THREE.Mesh(box, material)
        mesh.position.set(plot.x, 0, plot.z)
        const label = sprite(plot.topic.label, '#f4f7fb', 2.4, PLOT + 1)
        const split = new THREE.Group()
        split.position.copy(mesh.position)
        split.visible = false
        scene.add(mesh, label, split)
        const block: Block = {
            plot,
            mesh,
            label,
            split,
            suggested: (data.suggested ?? []).filter(
                (s) => s.topic === plot.topic.id,
            ),
        }
        const shown = (plot.topic.parts ?? []).slice(0, 16)
        const side = Math.ceil(Math.sqrt(shown.length))
        shown.forEach((part, i) => {
            const cell = (PLOT - 1) / side
            const piece = new THREE.Mesh(box, material)
            piece.scale.set(cell * 0.82, rise(part.amount), cell * 0.82)
            piece.position.set(
                ((i % side) + 0.5) * cell - (PLOT - 1) / 2,
                0,
                (Math.floor(i / side) + 0.5) * cell - (PLOT - 1) / 2,
            )
            split.add(piece)
            hits.set(piece, () => ({ kind: 'block', block, part: i }))
        })
        hits.set(mesh, () => ({ kind: 'block', block }))
        if (block.suggested.length) {
            const cubes = new THREE.InstancedMesh(
                new THREE.BoxGeometry(0.85, 0.85, 0.85),
                new THREE.MeshLambertMaterial({
                    color: new THREE.Color(color(plot.district)).lerp(
                        new THREE.Color('#ffffff'),
                        0.55,
                    ),
                    transparent: true,
                    opacity: 0.72,
                }),
                block.suggested.length,
            )
            const place = new THREE.Matrix4()
            block.suggested.forEach((_, i) => {
                const layer = Math.floor(i / 25)
                place.setPosition(
                    ((i % 5) - 2) * 1.2,
                    0.6 + layer * 1.1,
                    ((Math.floor(i / 5) % 5) - 2) * 1.2,
                )
                cubes.setMatrixAt(i, place)
            })
            cubes.computeBoundingSphere()
            block.cubes = cubes
            scene.add(cubes)
            hits.set(cubes, (i = 0) => ({
                kind: 'suggested',
                block,
                item: block.suggested[i],
            }))
        }
        return block
    })

    let selected: Block | undefined
    const topOf = (block: Block) =>
        block.split.visible
            ? Math.max(...block.split.children.map((c) => c.scale.y))
            : block.mesh.scale.y
    function settle(block: Block) {
        const top = topOf(block)
        block.cubes?.position.set(block.plot.x, top, block.plot.z)
        const layers = Math.ceil(block.suggested.length / 25)
        block.label.position.set(
            block.plot.x,
            top + 0.6 + block.label.scale.y / 2 + layers * 1.1,
            block.plot.z,
        )
    }
    function setHeights(animate: boolean) {
        for (const block of blocks) {
            const to = heightOf(block.plot)
            if (!animate) {
                block.mesh.scale.set(FOOT, to, FOOT)
                settle(block)
                continue
            }
            const step = { y: block.mesh.scale.y }
            new TWEEN.Tween(step, tweenGroup)
                .to({ y: to }, 700)
                .easing(TWEEN.Easing.Cubic.InOut)
                .onUpdate(() => {
                    block.mesh.scale.y = step.y
                    settle(block)
                })
                .start()
        }
    }
    function split(block?: Block) {
        for (const other of [selected, block]) {
            if (!other) continue
            const open = other === block && other.split.children.length > 1
            other.split.visible = open
            other.mesh.visible = !open
            settle(other)
        }
        selected = block
    }
    setHeights(false)

    // --- Stones: what has no clear topic ---
    for (const heap of heaps) {
        const stones = new THREE.InstancedMesh(
            new THREE.IcosahedronGeometry(0.55, 0),
            new THREE.MeshLambertMaterial({ color: STONE, flatShading: true }),
            heap.items.length,
        )
        const place = new THREE.Matrix4()
        const spots = heap.items.map((_, i) => {
            const p = stonePosition(i, heap.items.length)
            place.makeRotationFromEuler(new THREE.Euler(i, i * 2, i * 3))
            place.setPosition(p.x, p.y, p.z)
            stones.setMatrixAt(i, place)
            return new THREE.Vector3(heap.x + p.x, p.y, heap.z + p.z)
        })
        stones.computeBoundingSphere()
        stones.position.set(heap.x, 0, heap.z)
        const radius = heapRadius(heap.items.length)
        const name = sprite(
            `${heap.label} · ${heap.items.length}`,
            '#f4f7fb',
            2.6,
            2 * radius + 9,
        )
        name.position.set(heap.x, 0.9, heap.z + radius + 3.4)
        scene.add(stones, name)
        hits.set(stones, (i = 0) => ({
            kind: 'stone',
            heap,
            item: heap.items[i],
            at: spots[i],
        }))
        hits.set(name, () => ({ kind: 'heap', heap }))
    }

    // --- Lines from a stone or a heap to its topics ---
    const lines = new THREE.Group()
    scene.add(lines)
    const byTopic = new Map(blocks.map((b) => [b.plot.topic.id, b]))
    function connect(from: THREE.Vector3, topics: [string, number][]) {
        for (const line of lines.children as THREE.Mesh[]) {
            line.geometry.dispose()
            ;(line.material as THREE.Material).dispose()
        }
        lines.clear()
        const strongest = Math.max(1, ...topics.map(([, n]) => n))
        for (const [id, strength] of topics) {
            const block = byTopic.get(id)
            if (!block) continue
            const to = new THREE.Vector3(
                block.plot.x,
                topOf(block) + 0.4,
                block.plot.z,
            )
            const bend = from.clone().lerp(to, 0.5)
            bend.y = Math.max(from.y, to.y) + from.distanceTo(to) * 0.22
            lines.add(
                new THREE.Mesh(
                    new THREE.TubeGeometry(
                        new THREE.QuadraticBezierCurve3(from, bend, to),
                        30,
                        0.08 + 0.32 * (strength / strongest),
                        6,
                    ),
                    new THREE.MeshBasicMaterial({
                        color: color(block.plot.district),
                        transparent: true,
                        opacity: 0.85,
                    }),
                ),
            )
        }
    }
    function spread(heap: Heap): [string, number][] {
        const count = new Map<string, number>()
        for (const { maybe } of heap.items)
            if (maybe[0]) count.set(maybe[0], (count.get(maybe[0]) ?? 0) + 1)
        return [...count].sort((a, b) => b[1] - a[1])
    }

    // --- Details ---
    const list = (rows: string[], limit = 40) =>
        '<ul style="padding-left:18px;margin:6px 0">' +
        rows
            .slice(0, limit)
            .map((r) => `<li>${escapeHtml(r)}</li>`)
            .join('') +
        '</ul>' +
        (rows.length > limit ? `<p>and ${rows.length - limit} more</p>` : '')
    const number = (n: number) => n.toLocaleString('en')
    const heading = (text: string) => `<h3>${escapeHtml(text)}</h3>`
    const paragraph = (text?: string) =>
        text ? `<p>${escapeHtml(text)}</p>` : ''

    function show(hit: Hit) {
        split(hit.kind === 'block' ? hit.block : undefined)
        connect(new THREE.Vector3(), [])
        if (hit.kind === 'block') {
            const { topic } = hit.block.plot
            const parts = topic.parts ?? []
            showOverlay(
                heading(topic.label) +
                    paragraph(`${number(topic.amount ?? 0)} ${unit}`) +
                    paragraph(topic.description) +
                    (parts.length
                        ? list(
                              parts.map(
                                  (p) => `${p.label}: ${number(p.amount)}`,
                              ),
                          )
                        : '') +
                    (hit.block.suggested.length
                        ? paragraph('Unsorted, probably belongs here:') +
                          list(hit.block.suggested.map((s) => s.label))
                        : ''),
            )
        } else if (hit.kind === 'suggested') {
            showOverlay(
                heading(hit.item.label) +
                    paragraph(
                        'Probably belongs in ' +
                            topicLabel.get(hit.block.plot.topic.id),
                    ) +
                    paragraph(hit.item.source),
            )
        } else if (hit.kind === 'stone') {
            connect(
                hit.at,
                hit.item.maybe.map((id, i) => [id, 3 - i]),
            )
            showOverlay(
                heading(hit.item.label) +
                    paragraph('No clear topic. Closest:') +
                    list(hit.item.maybe.map((id) => topicLabel.get(id)!)) +
                    paragraph(hit.item.source),
            )
        } else {
            const topics = spread(hit.heap)
            connect(
                new THREE.Vector3(hit.heap.x, 2, hit.heap.z),
                topics.slice(0, 12),
            )
            showOverlay(
                heading(hit.heap.label) +
                    paragraph(
                        `${hit.heap.items.length} without a clear topic, closest to ${topics.length} different ones:`,
                    ) +
                    list(
                        topics.map(([id, n]) => `${topicLabel.get(id)}: ${n}`),
                        12,
                    ) +
                    list(hit.heap.items.map((i) => i.label)),
            )
        }
    }
    function titleOf(hit: Hit) {
        if (hit.kind === 'heap')
            return hit.heap.label + ' · click to see where it could belong'
        if (hit.kind !== 'block') return hit.item.label
        const { topic } = hit.block.plot
        const part = hit.part === undefined ? topic : topic.parts![hit.part]
        return `${part.label} · ${number(part.amount ?? 0)} ${unit}`
    }

    // --- Pointer ---
    const canvas = renderer.domElement as HTMLCanvasElement
    const tooltip = document.createElement('div')
    tooltip.style.cssText =
        'position:fixed;display:none;z-index:10001;max-width:340px;padding:4px 8px;border-radius:4px;background:#172134;color:#fff;font:13px system-ui;pointer-events:none'
    document.body.append(tooltip)
    const ray = new THREE.Raycaster()
    function pick(event: PointerEvent): Hit | undefined {
        const rect = canvas.getBoundingClientRect()
        ray.setFromCamera(
            new THREE.Vector2(
                ((event.clientX - rect.left) / rect.width) * 2 - 1,
                -((event.clientY - rect.top) / rect.height) * 2 + 1,
            ),
            camera,
        )
        const found = ray.intersectObjects(
            [...hits.keys()].filter((o) => o.visible && o.parent!.visible),
            false,
        )[0]
        return found && hits.get(found.object)!(found.instanceId)
    }
    let press: { x: number; y: number } | undefined
    canvas.addEventListener('pointerdown', (e) => {
        press = { x: e.clientX, y: e.clientY }
    })
    canvas.addEventListener('pointermove', (e) => {
        const hit = e.buttons ? undefined : pick(e)
        canvas.style.cursor = hit ? 'pointer' : ''
        tooltip.style.display = hit ? 'block' : 'none'
        if (!hit) return
        tooltip.textContent = titleOf(hit)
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
        const hit = pick(e)
        if (hit && !(hit.kind === 'block' && hit.block === selected))
            return show(hit)
        split()
        connect(new THREE.Vector3(), [])
        hideOverlay()
    })

    // --- Key and height switch ---
    mountLegend([
        ...((data.suggested ?? []).length
            ? [
                  {
                      label: 'Pale cube: unsorted, probably belongs here',
                      color: '#f4f7fb',
                  },
              ]
            : []),
        ...(heaps.length
            ? [{ label: 'Stone: no clear topic', color: STONE }]
            : []),
    ])
    const bar = document.createElement('div')
    bar.style.cssText =
        'position:fixed;left:12px;top:76px;z-index:10000;padding:8px 12px;border-radius:6px;background:rgba(16,24,38,.85);color:#fff;font:13px/1.6 system-ui'
    const caption = document.createElement('div')
    caption.textContent =
        (data.title ? data.title + ' · ' : '') + 'Height shows'
    bar.append(caption)
    const buttons = (
        [
            ['amount', 'Number of ' + unit],
            ['parts', 'Number of subtopics'],
        ] as [Measure, string][]
    ).map(([value, text]) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = text
        button.style.cssText =
            'margin-right:6px;padding:4px 9px;border:0;border-radius:4px;color:#fff;font:inherit;cursor:pointer'
        button.addEventListener('click', () => {
            measure = value
            split()
            setHeights(true)
            mark()
        })
        bar.append(button)
        return { value, button }
    })
    function mark() {
        for (const { value, button } of buttons) {
            button.style.background = value === measure ? '#3d5f8a' : '#24344c'
            button.setAttribute('aria-pressed', String(value === measure))
        }
    }
    mark()
    document.body.append(bar)

    // Look down on the land and the heaps, close enough to fill the view.
    const front = heaps.length ? 24 : 4
    const row = heaps.length ? heaps[heaps.length - 1].x - heaps[0].x + 24 : 0
    const wide = Math.max(land.width, row) + 8
    const centre = new THREE.Vector3(0, 0, front / 2 + 3)
    camera.fov = 35
    camera.far = 3000
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const distance =
        Math.max(wide / camera.aspect / 2, (land.depth + front) * 0.45) / half +
        land.depth * 0.3
    camera.position
        .set(0, Math.sin(0.92), Math.cos(0.92))
        .multiplyScalar(distance)
        .add(centre)
    camera.updateProjectionMatrix()
    controls?.target?.copy(centre)
    controls?.update?.()
}

const coverageDrawing = {
    sceneElements: [],
    drawFuncs: [
        {
            func: drawCoverage,
            dataSrc: 'philpapers_coverage',
            dataType: 'json',
        },
    ],
    eventListeners: null,
    animationCallback: () => {},
    data: {},
    sceneConfig: {
        startPosition: { x: 0, y: 120, z: 150 },
        clippingPlane: 2000,
    },
}

export { coverageDrawing }
