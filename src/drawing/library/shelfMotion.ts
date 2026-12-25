import { Group, Tween } from '@tweenjs/tween.js'
import { MathUtils, Object3D, Vector3 } from 'three'

type Move = { from: Vector3; to: Vector3; delay: number; clearance: number }

// A single tween drives all moving nodes in the scene's existing render loop.
export function shelfMotion(group: Group | undefined, caseHeight: number) {
    const moves = new Map<Object3D, Move>()
    let flight: Tween<{ progress: number }> | undefined

    function cancel() {
        flight?.stop().remove()
        flight = undefined
        moves.clear()
    }

    function arrive(node: Object3D, target: Vector3) {
        node.position.copy(target)
        node.updateMatrixWorld()
        moves.delete(node)
    }

    function update({ progress }: { progress: number }) {
        for (const [node, move] of moves) {
            const { from, to, delay, clearance } = move
            const t = (progress - delay) / (1 - delay)
            if (t <= 0) continue
            if (t >= 1) {
                arrive(node, to)
                continue
            }
            const step = (a: number, b: number) => MathUtils.smoothstep(t, a, b)
            const across = clearance ? step(0.3, 0.7) : step(0.14, 0.86)
            const p = node.position.lerpVectors(from, to, across)
            // Pull into the aisle before travelling, then slide back in.
            p.z += 1.4 * (step(0, 0.14) - step(0.86, 1))
            if (clearance) {
                p.y =
                    from.y +
                    (clearance - from.y) * step(0.14, 0.3) +
                    (to.y - clearance) * step(0.7, 0.86)
            } else {
                p.y += 0.45 * Math.sin(Math.PI * across)
            }
        }
    }

    function arrange(
        destinations: Map<Object3D, Vector3>,
        animate: boolean,
        settled?: () => void,
    ) {
        cancel()
        const instant =
            !animate ||
            !group ||
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        for (const [node, to] of destinations) {
            if (instant) {
                arrive(node, to)
                continue
            }
            if (node.position.equals(to)) continue
            const from = node.position.clone()
            const lane = moves.size % 6
            const clearance =
                from.z === to.z
                    ? 0
                    : Math.max(caseHeight + 1.1 + lane * 0.42, from.y)
            moves.set(node, { from, to, delay: lane * 0.018, clearance })
        }
        if (!group || !moves.size) {
            settled?.()
            return
        }
        flight = new Tween({ progress: 0 }, group)
            .to({ progress: 1 }, 1550)
            .onUpdate(update)
            .onComplete(() => {
                cancel()
                settled?.()
            })
            .start()
    }

    function finish(node: Object3D) {
        const move = moves.get(node)
        if (move) arrive(node, move.to)
    }
    return { arrange, finish, cancel }
}
