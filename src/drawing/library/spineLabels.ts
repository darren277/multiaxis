import * as THREE from 'three'
import type { Resource } from './types'

// Fit once per texture. Keep whole words together, shrinking a single long
// word horizontally only when even the smallest type would not fit.
function lettering(
    ctx: CanvasRenderingContext2D,
    text: string,
    center: number,
    height: number,
    maxSize: number,
    title: boolean,
) {
    const words = text.trim().split(/\s+/)
    for (let size = maxSize; size >= 10; size -= 2) {
        ctx.font = (title ? 'bold ' : '') + size + 'px Georgia, serif'
        const lines: string[] = []
        let line = ''
        for (const word of words) {
            const next = line ? line + ' ' + word : word
            if (line && ctx.measureText(next).width > 166) {
                lines.push(line)
                line = word
            } else line = next
        }
        lines.push(line)
        const spacing = size * 1.16
        if (
            size > 10 &&
            (lines.length * spacing > height ||
                lines.some((value) => ctx.measureText(value).width > 166))
        )
            continue
        ctx.fillStyle = title ? '#fff6d9' : '#f6ce87'
        const limit = Math.floor(height / spacing)
        if (lines.length > limit) {
            lines.length = limit
            lines[limit - 1] += '…'
        }
        lines.forEach((value, i) =>
            ctx.fillText(
                value,
                96,
                center + (i - (lines.length - 1) / 2) * spacing,
                166,
            ),
        )
        return
    }
}

function spineMaterial(book: Resource) {
    const canvas = document.createElement('canvas')
    canvas.width = 192
    canvas.height = 480
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#16222a'
    ctx.fillRect(0, 0, 192, 480)
    ctx.strokeStyle = '#deb979'
    ctx.lineWidth = 3
    ctx.strokeRect(5, 5, 182, 470)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const author = book.author?.trim()
    lettering(ctx, book.name, author ? 158 : 240, author ? 278 : 440, 52, true)
    if (author) {
        ctx.fillStyle = '#deb979'
        ctx.fillRect(48, 310, 96, 3)
        lettering(ctx, author, 391, 138, 36, false)
    }
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    return new THREE.MeshBasicMaterial({ map })
}

// Only nearby, in-frame books need print. Both faces share one texture.
export function spineLabels(
    scene: THREE.Scene,
    books: Map<Resource, THREE.Mesh>,
    depth: number,
) {
    const geometry = new THREE.PlaneGeometry(0.438, 1.08)
    const cache = new Map<
        THREE.Mesh,
        THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[]
    >()
    const frustum = new THREE.Frustum()
    const projection = new THREE.Matrix4()
    const previous = scene.onBeforeRender
    let nextUpdate = 0
    function release(book: THREE.Mesh) {
        const faces = cache.get(book)!
        for (const face of faces) face.removeFromParent()
        faces[0].material.map?.dispose()
        faces[0].material.dispose()
        cache.delete(book)
    }
    function update(camera: THREE.Camera) {
        const now = performance.now()
        if (now < nextUpdate) return
        nextUpdate = now + 100
        frustum.setFromProjectionMatrix(
            projection.multiplyMatrices(
                camera.projectionMatrix,
                camera.matrixWorldInverse,
            ),
        )
        const nearby: { book: THREE.Mesh; distance: number }[] = []
        for (const book of books.values()) {
            const distance = book.position.distanceToSquared(camera.position)
            if (distance < 18 * 18 && frustum.intersectsObject(book))
                nearby.push({ book, distance })
        }
        nearby.sort((a, b) => a.distance - b.distance)
        const visible = new Set(nearby.slice(0, 32).map((item) => item.book))
        for (const book of cache.keys()) if (!visible.has(book)) release(book)
        let budget = 4
        for (const book of visible) {
            if (cache.has(book)) continue
            const material = spineMaterial(book.userData.resource)
            const faces = [1, -1].map((side) => {
                const face = new THREE.Mesh(geometry, material)
                face.position.set(0, -0.07, -depth / 2 + side * (depth + 0.17))
                if (side < 0) face.rotation.y = Math.PI
                book.add(face)
                face.updateMatrixWorld()
                return face
            })
            cache.set(book, faces)
            if (--budget === 0) break
        }
    }
    const render: typeof scene.onBeforeRender = function (...args) {
        previous.apply(scene, args)
        update(args[2])
    }
    function enable(on: boolean) {
        if (on) {
            nextUpdate = 0
            scene.onBeforeRender = render
        } else {
            if (scene.onBeforeRender === render) scene.onBeforeRender = previous
            for (const book of cache.keys()) release(book)
        }
    }
    return {
        enable,
        dispose() {
            enable(false)
            geometry.dispose()
        },
    }
}
