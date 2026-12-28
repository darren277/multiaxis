import { worldMap, annotate, pin, coordinates, yearText } from './geography'
import { periodIndex, periodSpan } from './definition'
import { hierarchyScene, comparisonColor } from './hierarchy'
import type { LinkFilter } from './hierarchy'
import { ancestry } from './definition'
import * as T from 'three'
import { Tween, Group, Easing } from '@tweenjs/tween.js'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { compileDefinition, validId, navigate3D, select } from './definition'
import type { Chart, Item, View } from './definition'

type Context = {
    camera: T.PerspectiveCamera
    controls: OrbitControls
    tweenGroup: Group
}
const navy = '#0b1423'
function label(
    title: string,
    color: string,
    w: number,
    h: number,
    subtitle = '',
) {
    const canvas = document.createElement('canvas')
    canvas.width = 768
    canvas.height = Math.round((768 * h) / w)
    const c = canvas.getContext('2d')!
    if (subtitle) {
        c.fillStyle = '#182c42'
        c.beginPath()
        c.roundRect(1, 1, 766, canvas.height - 2, 22)
        c.fill()
        c.strokeStyle = color
        c.lineWidth = 4
        c.stroke()
        c.fillStyle = color
        c.font = 'bold 66px system-ui'
        c.fillText(subtitle, 32, 77, 705)
        c.fillStyle = '#f6f9ff'
        c.font = '600 96px system-ui'
        c.fillText(title, 32, canvas.height - 30, 705)
    } else {
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillStyle = color
        c.font = 'bold ' + Math.floor(canvas.height * 0.72) + 'px system-ui'
        c.fillText(title, 384, canvas.height / 2, 760)
    }
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    const sprite = new T.Sprite(
        new T.SpriteMaterial({ map, transparent: true, depthWrite: false }),
    )
    sprite.scale.set(w, h, 1)
    return sprite
}
function element<K extends keyof HTMLElementTagNameMap>(
    parent: HTMLElement,
    tag: K,
    text = '',
    css = '',
) {
    const child = document.createElement(tag)
    child.textContent = text
    child.style.cssText = css
    parent.append(child)
    return child
}
export async function loadInfographic(
    id: string,
    scene: T.Scene,
    context: Context,
    file?: string, // a definition outside data/infographics, such as a private one
) {
    try {
        if (!file && !validId(id))
            throw Error(
                'Use a lowercase identifier with letters, digits and hyphens.',
            )
        const response = await fetch(
            file ?? './data/infographics/' + id + '.json',
        )
        if (!response.ok)
            throw Error(
                'Unable to load ' + id + ' (HTTP ' + response.status + ')',
            )
        const input = await response.json()
        const chart = compileDefinition(input, file ? input.id : id)
        return presentChart(chart, scene, context)
    } catch (error) {
        element(
            document.body,
            'div',
            'Infographic unavailable · ' + String(error),
            'position:fixed;inset:35% 12% auto;background:#17283d;color:white;padding:2rem;z-index:10000;font:18px system-ui',
        )
        return { keydown: () => {}, resize: () => {} }
    }
}
export function presentChart(
    chart: Chart,
    scene: T.Scene,
    { camera, controls, tweenGroup }: Context,
) {
    const { items, definition: d } = chart
    const { x, y, z } = d.axes
    const timeline = d.layout === 'timeline'
    const hierarchical = d.layout === 'hierarchy'
    const geo = d.layout === 'geographic'
    const canvas = controls.domElement!
    const host = canvas.parentElement!
    const params = new URLSearchParams(location.search)
    const byId = new Map(items.map((i) => [i.id, i]))
    const first = (p: number) =>
        items
            .filter((i) => i.plane === p)
            .sort((a, b) => a.row - b.row || a.col - b.col)[0]
    const deep = byId.get(params.get('entity') || '')
    const year = Number(params.get('year'))
    const layer =
        (geo || timeline) && Number.isSafeInteger(year) && year !== 0
            ? periodIndex(z.starts!, year)
            : z.values.indexOf(params.get('plane') || '')
    let view: View = deep
        ? select(deep)
        : layer >= 0
          ? select(first(layer), 'plane')
          : select(
                first(0),
                (geo || hierarchical || timeline) &&
                    params.get('view') !== 'overview'
                    ? 'plane'
                    : 'overview',
            )
    document.title = d.title + ' · Multiaxis'
    scene.background = new T.Color(navy)
    camera.fov = 13
    const low = timeline ? 0 : Math.min(...items.map((i) => i.row)),
        high = timeline
            ? periodSpan(z.starts!) / y.step - 1
            : Math.max(...items.map((i) => i.row))
    const width = geo ? 360 * x.spacing : x.spacing * x.values.length,
        height = geo ? width / 2 : y.spacing * (high - low + 1)
    const offset = (p: number) => -p * z.spacing
    const column = (c: number) => (c - (x.values.length - 1) / 2) * x.spacing
    const level = (r: number) => ((high + low) / 2 - r) * y.spacing
    const rowLabel = (i: Item) =>
        geo ? 'c. ' + yearText(i.value) : (y.labels?.[i.row] ?? String(i.value))
    const subject = (i: Item) => (geo ? coordinates(i) : x.values[i.col])
    const position = (i: Item) =>
        geo
            ? new T.Vector3(
                  i.col * x.spacing,
                  -i.row * y.spacing,
                  offset(i.plane),
              )
            : new T.Vector3(column(i.col), level(i.row), offset(i.plane))
    const cards = new Map<Item, T.Sprite>()
    const axes: T.Group[] = []
    const headers: T.Sprite[] = []
    const picks = new Map<T.Object3D, View>()
    const cardW = geo
            ? width * 0.26
            : Math.min(x.spacing * 0.81, y.spacing * 2.3),
        cardH = geo ? width * 0.158 : Math.min(y.spacing * 0.72, cardW * 0.34)
    const base = geo ? worldMap(width) : null
    const notes: ReturnType<typeof annotate> = []
    z.values.forEach((name, p) => {
        const color = z.colors[p]
        const grid = new T.Group()
        grid.position.z = offset(p)
        scene.add(grid)
        axes.push(grid)
        const heading = label(p + 1 + '   ' + name, color, width * 0.85, 2.5)
        heading.position.set(0, height / 2 + 3.4, offset(p))
        scene.add(heading)
        headers.push(heading)
        picks.set(heading, select(first(p), 'plane'))
        if (base) {
            const map = base.clone()
            map.position.z = -0.08
            grid.add(map)
            picks.set(map, select(first(p), 'plane'))
            for (const note of annotate(
                items.filter((i) => i.plane === p),
                position,
                width,
                color,
            )) {
                notes.push(note)
                scene.add(note.label, note.line)
                picks.set(note.label, select(note.item))
            }
            return
        }
        const lines: T.Vector3[] = []
        x.values.forEach((name, col) => {
            const title = label(
                timeline ? col + 1 + ' · ' + name : name,
                color,
                x.spacing * 0.94,
                1.4,
            )
            title.position.set(column(col), height / 2 + 1, 0)
            grid.add(title)
            if (timeline)
                grid.add(
                    new T.Line(
                        new T.BufferGeometry().setFromPoints([
                            new T.Vector3(column(col), height / 2, -0.1),
                            new T.Vector3(column(col), -height / 2, -0.1),
                        ]),
                        new T.LineBasicMaterial({
                            color,
                            transparent: true,
                            opacity: 0.35,
                        }),
                    ),
                )
        })
        const rows = timeline
            ? Array.from({ length: high + 1 }, (_, r) => r)
            : [...new Set(items.map((i) => i.row))]
        for (const row of rows) {
            const year = label(
                y.labels?.[row] ??
                    String((timeline ? z.starts![p] : y.origin) + row * y.step),
                '#a5bed2',
                3.7,
                1.2,
            )
            year.position.set(-width / 2 - 1.9, level(row), 0)
            grid.add(year)
            lines.push(
                new T.Vector3(-width / 2, level(row), 0),
                new T.Vector3(width / 2, level(row), 0),
            )
        }
        grid.add(
            new T.LineSegments(
                new T.BufferGeometry().setFromPoints(lines),
                new T.LineBasicMaterial({ color: 0x233950 }),
            ),
        )
    })
    items.forEach((i) => {
        const card = geo
            ? pin(z.colors[i.plane])
            : label(
                  i.caption ?? i.title,
                  z.colors[i.plane],
                  cardW,
                  cardH,
                  rowLabel(i),
              )
        card.position.copy(position(i))
        card.renderOrder = 2
        scene.add(card)
        cards.set(i, card)
        picks.set(card, select(i))
    })
    const tree = hierarchical
        ? hierarchyScene(chart, scene, cards, picks)
        : undefined
    let filter: LinkFilter = 'Both'
    const linkColors = { influence: '#ffcc73', comparison: '#c09aff' }
    let linkKind: keyof typeof linkColors | 'all' = 'all'
    const links = d.links.map((link) => {
        const a = byId.get(link.from)!,
            b = byId.get(link.to)!
        const start = position(a),
            end = position(b)
        const bend = start.clone().lerp(end, 0.5)
        bend.y += y.spacing * (a.row === b.row ? 0.86 : 0.4)
        bend.z += y.spacing * 0.6
        if (timeline && a.col === b.col) bend.x += x.spacing * 0.8
        if (link.inverse) {
            bend.y += y.spacing * (0.32 + 0.48 * Math.abs(a.plane - b.plane))
        }
        const points =
            tree || timeline
                ? new T.QuadraticBezierCurve3(start, bend, end).getPoints(36)
                : [start, end]
        const line = new T.Line(
            new T.BufferGeometry().setFromPoints(points),
            new T.LineBasicMaterial({
                color: timeline
                    ? linkColors[link.kind!]
                    : tree
                      ? comparisonColor
                      : z.colors[a.plane],
                transparent: true,
                opacity: 0.45,
                depthWrite: false,
            }),
        )
        scene.add(line)
        if (link.inverse) {
            const head = new T.Mesh(
                new T.ConeGeometry(0.31, 0.92, 12),
                new T.MeshBasicMaterial({
                    color: comparisonColor,
                    transparent: true,
                    depthWrite: false,
                }),
            )
            const mid = Math.floor(points.length / 2)
            head.position.copy(points[mid])
            head.quaternion.setFromUnitVectors(
                new T.Vector3(0, 1, 0),
                points[mid + 1]
                    .clone()
                    .sub(points[mid - 1])
                    .normalize(),
            )
            line.add(head)
            return { a, b, line, link, head }
        }
        return { a, b, line, link, head: undefined }
    })
    const panel =
        'position:absolute;left:50%;transform:translateX(-50%);z-index:50;max-width:95%;width:max-content;text-align:center;color:#eaf2fc;background:#101e31ed;font:14px/1.4 system-ui;border:1px solid #30445c;border-radius:12px;padding:8px 13px;box-sizing:border-box;'
    const hint = element(
        host,
        'div',
        '',
        panel +
            'display:none;pointer-events:none;z-index:55;text-align:left;max-width:300px;transform:none',
    )
    function highlight(item?: Item) {
        tree?.highlight(item)
        if (tree || timeline) {
            const path = item ? ancestry(chart, item) : []
            const related = new Set(
                links
                    .filter(
                        (l) =>
                            (linkKind === 'all' || linkKind === l.link.kind) &&
                            (l.a === item || l.b === item),
                    )
                    .flatMap((l) => [l.a, l.b]),
            )
            for (const [node, card] of cards) {
                card.material.opacity =
                    !item ||
                    path.includes(node) ||
                    node.parent === item.id ||
                    related.has(node)
                        ? 1
                        : 0.3
            }
        }
        hint.style.display = 'none'
        for (const { a, b, line, head } of links) {
            line.material.opacity = !item
                ? 0.45
                : a === item || b === item
                  ? 1
                  : 0.07
            if (head) head.material.opacity = item ? line.material.opacity : 1
        }
    }
    const top = element(host, 'div', '', panel + 'top:6px')
    const bottom = element(
        host,
        'div',
        '',
        panel + 'bottom:6px;max-height:32%;overflow:auto',
    )
    function button(
        parent: HTMLElement,
        title: string,
        action: () => void,
        color = '#d2e1f2',
        active = false,
    ) {
        const b = element(
            parent,
            'button',
            title,
            'background:' +
                (active ? '#334b67' : 'transparent') +
                ';border:none;color:' +
                color +
                ';border-radius:6px;font:600 14px system-ui;padding:5px 8px;cursor:pointer',
        )
        b.onclick = action
        return b
    }
    const stackAngle = Math.atan2(width + (geo ? width * 0.4 : 6), z.spacing)
    let flight: Tween<{ t: number }> | undefined
    const past: View[] = []
    function change(next: View, record = true) {
        if (next === view) return
        if (record) past.push(view)
        view = next
        const url = new URL(location.href)
        if (geo || hierarchical || timeline) {
            url.searchParams.delete('year')
            url.searchParams.delete('view')
            if (view.kind === 'overview')
                url.searchParams.set('view', 'overview')
        }
        url.searchParams.delete('entity')
        url.searchParams.delete('plane')
        if (view.kind === 'entity') url.searchParams.set('entity', view.item.id)
        if (view.kind === 'plane')
            url.searchParams.set('plane', z.values[view.item.plane])
        if (location.protocol !== 'file:') history.replaceState(null, '', url)
        focus(true)
    }
    function visibility() {
        const { kind, item } = view
        const all = kind === 'overview'
        axes.forEach((grid, p) => {
            grid.visible = geo
                ? all || p === item.plane
                : kind === 'plane' && p === item.plane
            headers[p].visible = all || (kind === 'plane' && grid.visible)
        })
        for (const note of notes) {
            note.label.visible = note.line.visible =
                (kind === 'plane' && note.item.plane === item.plane) ||
                (kind === 'entity' && note.item === item)
        }
        cards.forEach((card, i) => {
            if (geo) {
                card.visible = all || i.plane === item.plane
                const size =
                    width *
                    (all
                        ? 0.028
                        : kind === 'plane'
                          ? 0.015
                          : i === item
                            ? 0.018
                            : 0.008)
                card.scale.set(size, size, 1)
                return
            }
            card.visible =
                all || (kind === 'plane' ? i.plane === item.plane : i === item)
            card.scale.x = all
                ? Math.min(cardW, x.spacing * Math.cos(stackAngle) * 0.79)
                : cardW
        })
        tree?.show(view, filter)
        links.forEach(
            ({ a, b, line, link }) =>
                (line.visible =
                    (linkKind !== 'all' && linkKind !== link.kind) ||
                    geo ||
                    filter === 'Hierarchy'
                        ? false
                        : all ||
                          (kind === 'plane' &&
                              a.plane === item.plane &&
                              b.plane === item.plane)),
        )
    }
    function info() {
        const { kind, item } = view
        top.replaceChildren()
        bottom.replaceChildren()
        button(
            top,
            d.title,
            () => change(select(first(0), 'overview')),
            '#ffffff',
            kind === 'overview',
        )
        z.values.forEach((name, p) =>
            button(
                top,
                p + 1 + ' · ' + name,
                () =>
                    change(
                        geo
                            ? {
                                  ...navigate3D(chart, view, 'Shift' + (p + 1)),
                                  kind: 'plane',
                              }
                            : select(first(p), 'plane'),
                    ),
                z.colors[p],
                kind !== 'overview' && item.plane === p,
            ),
        )
        if (geo) {
            const timeline = element(
                bottom,
                'div',
                '',
                'display:flex;gap:8px;align-items:center;justify-content:center',
            )
            const current = element(
                timeline,
                'strong',
                kind === 'entity' ? item.title : allTitle(),
                'color:' + z.colors[item.plane],
            )
            function allTitle() {
                return kind === 'overview'
                    ? 'Select a period'
                    : z.values[item.plane]
            }
            const slider = element(
                timeline,
                'input',
                '',
                'width:min(32vw,320px);accent-color:' + z.colors[item.plane],
            )
            slider.type = 'range'
            slider.min = '0'
            slider.max = String(z.values.length - 1)
            slider.value = String(item.plane)
            slider.setAttribute('aria-label', 'Historical period')
            slider.setAttribute('aria-valuetext', z.values[item.plane])
            slider.oninput = () => {
                current.textContent = z.values[Number(slider.value)]
            }
            slider.onchange = () =>
                change(
                    navigate3D(
                        chart,
                        view,
                        'Shift' + (Number(slider.value) + 1),
                    ),
                )
            button(timeline, 'All periods', () =>
                change({ ...view, kind: 'overview' }),
            )
        }
        // The filter only helps when there are two kinds of links.
        const kinds = new Set(d.links.map((link) => link.kind))
        if (timeline && kind !== 'entity' && kinds.size > 1) {
            const modes = element(top, 'div')
            for (const mode of ['all', 'influence', 'comparison'] as const) {
                const control = button(
                    modes,
                    mode === 'all'
                        ? 'All links'
                        : mode === 'influence'
                          ? 'Influence'
                          : 'Comparisons',
                    () => {
                        linkKind = mode
                        visibility()
                        info()
                    },
                    mode === 'all' ? '#d2e1f2' : linkColors[mode],
                    linkKind === mode,
                )
                control.setAttribute('aria-pressed', String(linkKind === mode))
            }
        }
        if (tree && kind !== 'entity') {
            const modes = element(top, 'div')
            for (const mode of ['Both', 'Hierarchy', 'Cross-fields'] as const) {
                const control = button(
                    modes,
                    mode === 'Cross-fields' ? (d.linkLabel ?? mode) : mode,
                    () => {
                        filter = mode
                        visibility()
                        info()
                    },
                    mode === 'Cross-fields' ? comparisonColor : '#d2e1f2',
                    filter === mode,
                )
                control.setAttribute('aria-pressed', String(filter === mode))
            }
        }
        if (kind === 'entity') {
            if (tree) {
                const trail = element(bottom, 'div')
                ancestry(chart, item).forEach((ancestor, index) => {
                    if (index) element(trail, 'span', ' › ')
                    if (ancestor === item)
                        element(trail, 'strong', ancestor.title)
                    else
                        button(
                            trail,
                            ancestor.title,
                            () => change(select(ancestor)),
                            z.colors[ancestor.plane],
                        )
                })
            }
            element(
                bottom,
                'strong',
                [rowLabel(item), subject(item), z.values[item.plane]].join(
                    '   ·   ',
                ),
                'color:' + z.colors[item.plane],
            )
            element(
                bottom,
                'div',
                item.description,
                'max-width:650px;margin:5px auto',
            )
            if (tree) {
                const children = items.filter((i) => i.parent === item.id)
                if (children.length) {
                    const branches = element(bottom, 'div')
                    element(branches, 'span', 'Explore ↓ ')
                    children.forEach((child) =>
                        button(
                            branches,
                            child.title,
                            () => change(select(child)),
                            z.colors[child.plane],
                        ),
                    )
                }
            }
            if (timeline) {
                const lane = element(bottom, 'div')
                for (const key of ['ArrowUp', 'ArrowDown']) {
                    const next = navigate3D(chart, view, key)
                    if (next !== view)
                        button(
                            lane,
                            (key === 'ArrowUp' ? '↑ ' : '↓ ') +
                                next.item.value +
                                ' · ' +
                                next.item.title,
                            () => change(next),
                            z.colors[next.item.plane],
                        )
                }
            }
            const nav = element(bottom, 'div')
            links.forEach(({ a, b, link }) => {
                if (item !== a && item !== b) return
                const other = item === a ? b : a
                button(
                    nav,
                    timeline
                        ? (link.kind === 'comparison'
                              ? 'Compare'
                              : item === a
                                ? 'Influenced'
                                : 'Influenced by') +
                              ' · ' +
                              other.value +
                              ' ' +
                              other.title +
                              ' — ' +
                              link.relation
                        : geo || tree
                          ? (item === a
                                ? link.relation
                                : (link.inverse ?? link.relation)) +
                            ' · ' +
                            other.title
                          : item === a
                            ? link.relation + ' → ' + b.title
                            : a.title + ' → ' + link.relation + ' ' + b.title,
                    () => change(select(other)),
                    timeline
                        ? linkColors[link.kind!]
                        : tree
                          ? comparisonColor
                          : z.colors[other.plane],
                )
            })
            if (item.source) {
                const source = element(
                    bottom,
                    'a',
                    'Source ↗',
                    'color:#b3cadf;margin:0 10px',
                )
                source.href = d.sources![item.source]
                source.target = '_blank'
                source.rel = 'noopener noreferrer'
            }
            button(bottom, 'Esc · Plane', () =>
                change({ ...view, kind: 'plane' }),
            )
        } else {
            const intro = d.intro
            if ((kind === 'overview' || hierarchical || timeline) && intro) {
                const guide = element(bottom, 'div', intro.text)
                button(
                    guide,
                    'Start →',
                    () => change(select(byId.get(intro.start)!)),
                    z.colors[0],
                )
            }
            element(
                bottom,
                'strong',
                geo
                    ? 'Modern coastlines · Dates are approximate · Natural Earth / UNESCO'
                    : kind === 'overview'
                      ? x.label +
                        ' →     ·     ' +
                        y.label +
                        ' ↓     ·     ' +
                        z.label +
                        ' in depth'
                      : z.values[item.plane] +
                        '   ·   ' +
                        y.label +
                        ' ↓   ·   ' +
                        x.label +
                        ' →',
            )
            element(
                bottom,
                'div',
                timeline
                    ? 'Click a card · ↑ ↓ Follow a ' +
                          x.label.toLowerCase() +
                          ' · ← → Find contemporaries · PgUp / PgDn Change ' +
                          z.label.toLowerCase() +
                          ' · Home Show all'
                    : tree
                      ? 'Home · All planes   ·   ↑ ↓ Follow hierarchy   ·   ← → Change ' +
                        x.label.toLowerCase() +
                        '   ·   PgUp / PgDn Change ' +
                        z.label.toLowerCase() +
                        '   ·   Gold links · ' +
                        (d.linkLabel ?? 'Compare fields')
                      : geo
                        ? 'Click a site · Arrows move geographically · PgUp / PgDn change period · Home shows all'
                        : 'Click to focus   ·   Arrows to move   ·   PgUp / PgDn for planes   ·   Esc to step out   ·   Drag to orbit',
                'color:#b3cadf;margin-top:3px',
            )
        }
    }
    function stop() {
        flight?.stop()
        flight?.remove()
    }
    function focus(animate: boolean) {
        stop()
        highlight()
        canvas.style.cursor = ''
        info()
        visibility()
        const { kind, item } = view
        const all = kind === 'overview',
            single = kind === 'entity'
        const depth = (z.values.length - 1) * z.spacing
        const angle = all ? stackAngle : 0
        const target = single
            ? position(item)
            : new T.Vector3(
                  all || geo ? 0 : -1.8,
                  2,
                  all ? -depth / 2 : offset(item.plane),
              )
        const w = single
            ? cardW
            : all
              ? width * Math.cos(angle) + depth * Math.sin(angle) + 5
              : width + 4
        const h = single ? cardH : height + 6
        const extra = all
            ? (width * Math.sin(angle) + depth * Math.cos(angle)) / 2
            : 0
        const clear = Math.max(
            0.35,
            1 -
                (top.offsetHeight + bottom.offsetHeight + 32) /
                    Math.max(1, canvas.clientHeight),
        )
        const distance =
            extra +
            (Math.max(w / camera.aspect, h / clear) * (single ? 0.86 : 0.54)) /
                Math.tan(T.MathUtils.degToRad(camera.fov / 2))
        camera.far = Math.max(1000, 4 * (distance + depth))
        camera.updateProjectionMatrix()
        const from = controls.target.clone()
        const start = new T.Spherical().setFromVector3(
            camera.position.clone().sub(from),
        )
        const delta = Math.atan2(
            Math.sin(angle - start.theta),
            Math.cos(angle - start.theta),
        )
        function move({ t }: { t: number }) {
            controls.target.lerpVectors(from, target, t)
            camera.position
                .setFromSphericalCoords(
                    T.MathUtils.lerp(start.radius, distance, t),
                    T.MathUtils.lerp(start.phi, Math.PI / 2, t),
                    start.theta + delta * t,
                )
                .add(controls.target)
            controls.update()
        }
        if (
            !animate ||
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        )
            move({ t: 1 })
        else
            flight = new Tween({ t: 0 }, tweenGroup)
                .to({ t: 1 }, 550)
                .easing(Easing.Cubic.InOut)
                .onUpdate(move)
                .start()
    }
    controls.addEventListener('start', stop)
    const ray = new T.Raycaster()
    function pick(e: PointerEvent) {
        const rect = canvas.getBoundingClientRect()
        camera.updateMatrixWorld()
        ray.setFromCamera(
            new T.Vector2(
                (2 * (e.clientX - rect.left)) / rect.width - 1,
                1 - (2 * (e.clientY - rect.top)) / rect.height,
            ),
            camera,
        )
        const hit = ray.intersectObjects(
            [...picks.keys()].filter(
                (s) =>
                    s.visible &&
                    (!(s instanceof T.Mesh) || view.kind === 'overview'),
            ),
            false,
        )[0]
        return hit && picks.get(hit.object)
    }
    let press: PointerEvent | undefined
    const moved = (e: PointerEvent) =>
        !press ||
        press.pointerId !== e.pointerId ||
        Math.hypot(press.clientX - e.clientX, press.clientY - e.clientY) > 5
    canvas.addEventListener('pointerdown', (e) => {
        press = e.button === 0 && e.isPrimary ? e : undefined
    })
    canvas.addEventListener('pointermove', (e) => {
        if (moved(e)) press = undefined
        const hover =
            !e.buttons && (geo || view.kind !== 'entity') ? pick(e) : undefined
        canvas.style.cursor = hover ? 'pointer' : ''
        highlight(hover?.kind === 'entity' ? hover.item : undefined)
        if (
            hover?.kind === 'entity' &&
            (view.kind !== 'entity' || hover.item !== view.item)
        ) {
            const i = hover.item
            hint.replaceChildren()
            element(
                hint,
                'strong',
                rowLabel(i) + ' · ' + i.title,
                'color:' + z.colors[i.plane],
            )
            element(hint, 'div', subject(i) + ' · ' + z.values[i.plane])
            if (timeline) {
                for (const { a, b, link } of links) {
                    if (
                        (a !== i && b !== i) ||
                        (linkKind !== 'all' && linkKind !== link.kind)
                    )
                        continue
                    const other = a === i ? b : a
                    element(
                        hint,
                        'div',
                        (link.kind === 'comparison'
                            ? '≈ '
                            : a === i
                              ? '→ '
                              : '← ') +
                            other.value +
                            ' · ' +
                            other.title,
                        'color:' + linkColors[link.kind!],
                    )
                }
            }
            if (tree) {
                const neighbors = links
                    .filter((l) => l.a === i || l.b === i)
                    .map(({ a, b, link }) => {
                        const relation =
                            a === i
                                ? link.relation
                                : (link.inverse ?? link.relation)
                        return relation + ' · ' + (a === i ? b : a).title
                    })
                if (neighbors.length)
                    element(
                        hint,
                        'div',
                        neighbors.join('  •  '),
                        'color:' + comparisonColor,
                    )
            }
            const bounds = host.getBoundingClientRect()
            hint.style.display = 'block'
            hint.style.left =
                Math.max(
                    0,
                    Math.min(
                        e.clientX - bounds.left + 16,
                        bounds.width - hint.offsetWidth,
                    ),
                ) + 'px'
            hint.style.top =
                Math.max(0, e.clientY - bounds.top - hint.offsetHeight - 12) +
                'px'
        }
    })
    canvas.addEventListener('pointerleave', () => highlight())
    canvas.addEventListener('pointercancel', () => {
        press = undefined
    })
    canvas.addEventListener('pointerup', (e) => {
        const next = (geo || view.kind !== 'entity') && !moved(e) && pick(e)
        press = undefined
        if (next && !(geo && view.kind === 'entity' && next.item === view.item))
            change(next)
    })
    focus(false)
    return {
        resize: () => focus(false),
        keydown(e: KeyboardEvent) {
            if (
                e.ctrlKey ||
                e.metaKey ||
                e.altKey ||
                e.defaultPrevented ||
                (e.target instanceof HTMLElement &&
                    (e.target.isContentEditable ||
                        e.target.closest('input,textarea,select,button,a')))
            )
                return
            const key =
                e.shiftKey && /^Digit[1-9]$/.test(e.code)
                    ? 'Shift' + e.code.slice(-1)
                    : e.key
            if (
                !/^(Arrow(Up|Down|Left|Right)|PageUp|PageDown|Home|Escape|Enter|Backspace|(Shift)?[1-9])$/.test(
                    key,
                )
            )
                return
            e.preventDefault()
            if (key === 'Backspace') {
                const last = past.pop()
                if (last) change(last, false)
            } else change(navigate3D(chart, view, key))
        },
    }
}
