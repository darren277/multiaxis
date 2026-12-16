import * as T from 'three'
import { rings } from './land'
import type { Item } from './definition'

export const yearText = (year: number) =>
    Math.abs(year) + (year < 0 ? ' BCE' : ' CE')
export const coordinates = (i: Item) =>
    Math.abs(i.row).toFixed(2) +
    '°' +
    (i.row > 0 ? 'S' : 'N') +
    '  ' +
    Math.abs(i.col).toFixed(2) +
    '°' +
    (i.col < 0 ? 'W' : 'E')

export function worldMap(width: number) {
    const canvas = document.createElement('canvas')
    canvas.width = 3072
    canvas.height = 1536
    const c = canvas.getContext('2d')!
    c.fillStyle = '#10253a'
    c.fillRect(0, 0, 3072, 1536)
    c.beginPath()
    for (const ring of rings) {
        ring.forEach(([lon, lat], i) => {
            const x = ((180 + lon) * 3072) / 360,
                y = ((90 - lat) * 1536) / 180
            if (i) c.lineTo(x, y)
            else c.moveTo(x, y)
        })
        c.closePath()
    }
    c.fillStyle = '#28516a'
    c.fill('evenodd')
    c.strokeStyle = '#598497'
    c.lineWidth = 1.5
    c.stroke()
    for (let i = 0; i <= 12; i++) {
        c.strokeStyle = i === 6 ? '#b1d7e544' : '#b1d7e51a'
        c.beginPath()
        c.moveTo(i * 256, 0)
        c.lineTo(i * 256, 1536)
        c.stroke()
        if (i <= 6) {
            c.strokeStyle = i === 3 ? '#b1d7e577' : '#b1d7e51a'
            c.beginPath()
            c.moveTo(0, i * 256)
            c.lineTo(3072, i * 256)
            c.stroke()
        }
    }
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    return new T.Mesh(
        new T.PlaneGeometry(width, width / 2),
        new T.MeshBasicMaterial({ map, side: T.DoubleSide }),
    )
}
export function pin(color: string) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const c = canvas.getContext('2d')!
    for (const [radius, fill] of [
        [63, color],
        [52, '#0b1423'],
        [37, color],
        [14, 'white'],
    ] as const) {
        c.beginPath()
        c.arc(64, 64, radius, 0, Math.PI * 2)
        c.fillStyle = fill
        c.fill()
    }
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    return new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }))
}
// Keep annotations off nearby sites. A short leader joins each label to its pin.
export function annotate(
    items: Item[],
    position: (i: Item) => T.Vector3,
    width: number,
    color: string,
) {
    const spots = items.map(position)
    const used: T.Vector3[] = []
    return items.map((item, index) => {
        const origin = spots[index]
        const w = width * 0.134,
            h = width * 0.032
        const candidates = []
        for (const distance of [1, 2, 3, 4, 5, 6])
            for (const x of [0, 1, -1, 0.5, -0.5])
                for (const y of [1, -1]) {
                    const p = origin
                        .clone()
                        .add(new T.Vector3(x * w, h * distance * y, 0))
                    p.x = T.MathUtils.clamp(
                        p.x,
                        -width / 2 + w / 2,
                        width / 2 - w / 2,
                    )
                    p.y = T.MathUtils.clamp(
                        p.y,
                        -width / 4 + h / 2,
                        width / 4 - h / 2,
                    )
                    const overlap = used.some(
                        (q) =>
                            Math.abs(q.x - p.x) < w * 1.03 &&
                            Math.abs(q.y - p.y) < h * 1.1,
                    )
                    const blocked = spots.some(
                        (q) =>
                            Math.abs(q.x - p.x) < w * 0.58 &&
                            Math.abs(q.y - p.y) < h * 0.82,
                    )
                    candidates.push({
                        p,
                        score:
                            p.distanceTo(origin) +
                            (overlap ? 100 : 0) +
                            (blocked ? 80 : 0),
                    })
                }
        const at = candidates.sort((a, b) => a.score - b.score)[0].p
        used.push(at)
        const canvas = document.createElement('canvas')
        canvas.width = 640
        canvas.height = 152
        const c = canvas.getContext('2d')!
        c.fillStyle = '#091524f5'
        c.beginPath()
        c.roundRect(0, 0, 640, 152, 18)
        c.fill()
        c.textAlign = 'center'
        c.fillStyle = '#ffffff'
        c.font = '600 68px system-ui'
        c.fillText(item.title, 320, 69, 610)
        c.fillStyle = color
        c.font = 'bold 50px system-ui'
        c.fillText('c. ' + yearText(item.value), 320, 133, 610)
        const map = new T.CanvasTexture(canvas)
        map.colorSpace = T.SRGBColorSpace
        const label = new T.Sprite(
            new T.SpriteMaterial({ map, depthWrite: false }),
        )
        label.scale.set(w, h, 1)
        label.position.copy(at)
        label.renderOrder = 3
        const line = new T.Line(
            new T.BufferGeometry().setFromPoints([origin, at]),
            new T.LineBasicMaterial({ color }),
        )
        return { item, label, line }
    })
}
