import * as T from 'three'
import { ancestry, select } from './definition'
import type { Chart, Item, View } from './definition'

export const comparisonColor = '#ffcc73'
export type LinkFilter = 'Both' | 'Hierarchy' | 'Cross-fields'

/** Context copies let an isolated plane show its parents without duplicating entities. */
export function hierarchyScene(
    chart: Chart,
    scene: T.Scene,
    cards: Map<Item, T.Sprite>,
    picks: Map<T.Object3D, View>,
) {
    const {
        items,
        definition: { axes },
    } = chart
    const index = new Map(items.map((i) => [i.id, i]))
    const branches = items
        .filter((i) => i.parent)
        .map((child) => {
            const parent = index.get(child.parent!)!
            const a = cards.get(parent)!,
                b = cards.get(child)!
            const proxy = parent.plane === child.plane ? undefined : a.clone()
            if (proxy) {
                proxy.position.z = b.position.z
                proxy.material = a.material.clone()
                proxy.material.opacity = 0.8
                scene.add(proxy)
                picks.set(proxy, select(parent))
            }
            const line = new T.Line(
                new T.BufferGeometry(),
                new T.LineBasicMaterial({
                    color: axes.z.colors[child.plane],
                    transparent: true,
                    depthWrite: false,
                }),
            )
            scene.add(line)
            return { line, proxy, parent, child, a, b }
        })
    function show(view: View, filter: LinkFilter) {
        for (const { line, proxy, child, a, b } of branches) {
            const local =
                view.kind === 'plane' && child.plane === view.item.plane
            if (proxy) proxy.visible = local
            line.visible =
                filter !== 'Cross-fields' && (local || view.kind === 'overview')
            if (!line.visible) continue
            const start = (local && proxy ? proxy : a).position
            const end = b.position
            // A shallow bow separates links between planes from adjacent rows.
            const mid = start.clone().lerp(end, 0.5)
            if (start.z !== end.z) mid.y += axes.y.spacing
            line.geometry.setFromPoints(
                new T.QuadraticBezierCurve3(start, mid, end).getPoints(24),
            )
            line.geometry.computeBoundingSphere()
        }
    }
    function highlight(item?: Item) {
        const path = item ? new Set(ancestry(chart, item)) : undefined
        for (const { parent, child, line } of branches) {
            line.material.opacity = !path
                ? 0.8
                : path.has(child) || parent === item
                  ? 1
                  : 0.08
        }
    }
    return { show, highlight }
}
