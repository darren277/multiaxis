export type CityBuilding = {
    id: string
    label: string
    block: string
    amounts: number[] // added in each year, from start to end
    examples?: { label: string; year?: number }[]
}
export type CityData = {
    version: 1
    title?: string
    unit?: string
    start: number
    end: number
    districts: { id: string; label: string }[]
    blocks: { id: string; label: string; district: string }[]
    buildings: CityBuilding[]
}
export type Rect = { x: number; z: number; w: number; d: number } // from a corner
export type Placed = {
    x: number // centre
    z: number
    w: number
    d: number
    front: 1 | -1 // the street lies towards +z or -z
    lot: Rect
}

export const FLOOR = 3.2
export const AVENUE = 14
export const STREET = 7
const LANE = 5
const PAVEMENT = 1.6
const RECENT = 3 // years

export function validateCity(input: unknown): CityData {
    const data = input as CityData
    if (
        data?.version !== 1 ||
        !Number.isInteger(data.start) ||
        !Number.isInteger(data.end) ||
        data.end < data.start ||
        !Array.isArray(data.districts) ||
        !Array.isArray(data.blocks) ||
        !data.buildings?.length
    )
        throw new Error(
            'Expected version 1, "start", "end", "districts", "blocks" and "buildings".',
        )
    const districts = new Set(data.districts.map((d) => d.id))
    const blocks = new Set(data.blocks.map((b) => b.id))
    for (const block of data.blocks)
        if (!districts.has(block.district))
            throw new Error(`${block.id} is in an unknown district.`)
    const ids = new Set<string>()
    for (const b of data.buildings) {
        if (ids.has(b.id)) throw new Error(`Two buildings are called ${b.id}.`)
        ids.add(b.id)
        if (!blocks.has(b.block))
            throw new Error(`${b.id} is on an unknown block.`)
        if (
            b.amounts?.length !== data.end - data.start + 1 ||
            !b.amounts.every((n) => Number.isFinite(n) && n >= 0)
        )
            throw new Error(`${b.id} needs one amount per year.`)
    }
    return data
}

/** What there was at the end of a year. Between years, it grows evenly. */
export function amountAt(amounts: number[], start: number, year: number) {
    let sum = 0
    for (let i = 0; i < amounts.length; i++) {
        const part = Math.min(1, Math.max(0, year - start - i + 1))
        sum += amounts[i] * part
    }
    return sum
}

/** The part that was added in the last three years: the lit windows. */
export function litAt(amounts: number[], start: number, year: number) {
    const now = amountAt(amounts, start, year)
    if (!now) return 0
    return (now - amountAt(amounts, start, year - RECENT)) / now
}

// Compressed, or a single tower would dwarf the rest.
export const heightOf = (amount: number) =>
    amount > 0 ? FLOOR * Math.max(1, 1.5 * amount ** 0.37) : 0
const weightOf = (b: CityBuilding) =>
    1.5 + b.amounts.reduce((sum, n) => sum + n, 0) ** 0.4

/** A treemap with rectangles as square as possible, in the given order. */
export function squarify(weights: number[], area: Rect): Rect[] {
    const total = weights.reduce((sum, n) => sum + n, 0)
    const scale = (area.w * area.d) / total
    const order = weights
        .map((n, i) => ({ i, size: n * scale }))
        .sort((a, b) => b.size - a.size)
    const out: Rect[] = Array(weights.length)
    let { x, z, w, d } = area
    while (order.length) {
        const side = Math.min(w, d)
        let row: typeof order = []
        let best = Infinity
        while (order.length) {
            const next = [...row, order[0]]
            const sum = next.reduce((s, r) => s + r.size, 0)
            const worst = Math.max(
                ...next.map((r) =>
                    Math.max(
                        (side * side * r.size) / (sum * sum),
                        (sum * sum) / (side * side * r.size),
                    ),
                ),
            )
            if (worst > best) break
            best = worst
            row = next
            order.shift()
        }
        const deep = row.reduce((s, r) => s + r.size, 0) / side
        let along = 0
        for (const { i, size } of row) {
            const long = size / deep
            out[i] =
                w < d
                    ? { x: x + along, z, w: long, d: deep }
                    : { x, z: z + along, w: deep, d: long }
            along += long
        }
        if (w < d) {
            z += deep
            d -= deep
        } else {
            x += deep
            w -= deep
        }
    }
    return out
}

const inset = (r: Rect, by: number): Rect => ({
    x: r.x + by,
    z: r.z + by,
    w: Math.max(1, r.w - by * 2),
    d: Math.max(1, r.d - by * 2),
})

/** Lots in rows back to back, so that every building faces a street. */
export function layoutLots(
    weights: number[],
    area: Rect,
): { lot: Rect; front: 1 | -1 }[] {
    const plan = (rows: number) => {
        const strips = Math.ceil(rows / 2)
        const deep = (area.d - (strips - 1) * LANE) / rows
        const lists = Array.from({ length: rows }, () => ({
            sum: 0,
            list: [] as number[],
        }))
        const order = weights
            .map((_, i) => i)
            .sort((a, b) => weights[b] - weights[a])
        for (const i of order) {
            const row = lists.reduce((a, b) => (b.sum < a.sum ? b : a))
            row.sum += weights[i]
            row.list.push(i)
        }
        const out: { lot: Rect; front: 1 | -1 }[] = Array(weights.length)
        let bad = 0
        lists.forEach(({ list, sum }, r) => {
            let x = area.x
            for (const i of list) {
                const w = (weights[i] / sum) * area.w
                const z = area.z + r * deep + Math.floor(r / 2) * LANE
                out[i] = {
                    lot: { x, z, w, d: deep },
                    front: rows === 1 || r % 2 ? 1 : -1,
                }
                bad += Math.max(w / deep, deep / w)
                x += w
            }
        })
        return { out, bad: deep < 4 ? Infinity : bad }
    }
    let best = plan(1)
    for (let rows = 2; rows <= Math.min(12, weights.length); rows += 2) {
        const next = plan(rows)
        if (next.bad < best.bad) best = next
    }
    return best.out
}

export function planCity(data: CityData) {
    const onBlock = data.blocks.map((b) =>
        data.buildings.flatMap((x, i) => (x.block === b.id ? [i] : [])),
    )
    const weights = data.buildings.map(weightOf)
    const UNIT = 24 // ground per unit of weight
    // Streets take room as well, more of it on small blocks.
    const size = (area: number, street: number) =>
        (Math.sqrt(area) + street) ** 2
    const blockSize = onBlock.map((list) =>
        list.length
            ? size(
                  list.reduce((s, i) => s + weights[i], 0) * UNIT,
                  STREET + PAVEMENT * 2,
              )
            : 0,
    )
    const inDistrict = data.districts.map((d) =>
        data.blocks.flatMap((b, i) =>
            b.district === d.id && blockSize[i] ? [i] : [],
        ),
    )
    const shown = data.districts.flatMap((_, i) =>
        inDistrict[i].length ? [i] : [],
    )
    const districtSize = shown.map((d) =>
        size(
            inDistrict[d].reduce((s, b) => s + blockSize[b], 0),
            AVENUE - STREET,
        ),
    )
    const total = districtSize.reduce((s, n) => s + n, 0)
    const width = Math.sqrt(total * 1.6)
    const depth = total / width
    const districts: { index: number; rect: Rect }[] = []
    const blocks: { index: number; rect: Rect }[] = []
    const buildings: Placed[] = Array(data.buildings.length)
    squarify(districtSize, {
        x: -width / 2,
        z: -depth / 2,
        w: width,
        d: depth,
    }).forEach((outer, k) => {
        const index = shown[k]
        const rect = inset(outer, (AVENUE - STREET) / 2)
        districts.push({ index, rect })
        const list = inDistrict[index]
        squarify(
            list.map((b) => blockSize[b]),
            rect,
        ).forEach((r, j) => {
            const block = list[j]
            const slab = inset(r, STREET / 2)
            blocks.push({ index: block, rect: slab })
            const members = onBlock[block]
            layoutLots(
                members.map((i) => weights[i]),
                inset(slab, PAVEMENT),
            ).forEach(({ lot, front }, m) => {
                // Not much deeper than wide or the reverse, at the street.
                const w = Math.min(lot.w * 0.86, lot.d * 1.7)
                const d = Math.min(lot.d * 0.9, lot.w * 1.7)
                const edge = front > 0 ? lot.z + lot.d : lot.z
                buildings[members[m]] = {
                    x: lot.x + lot.w / 2,
                    z: edge - (front * d) / 2,
                    w,
                    d,
                    front,
                    lot,
                }
            })
        })
    })
    return { width, depth, districts, blocks, buildings }
}

/** The same text always gives the same numbers, from 0 to 1. */
export function noise(text: string, salt: number) {
    let h = 2166136261 ^ salt
    for (let i = 0; i < text.length; i++)
        h = Math.imul(h ^ text.charCodeAt(i), 16777619)
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/** The boxes that a building is made of, as parts of its height and width. */
export function shapeOf(b: CityBuilding): {
    tiers: [number, number][]
    roof: boolean
} {
    const floors = heightOf(b.amounts.reduce((sum, n) => sum + n, 0)) / FLOOR
    const pick = noise(b.id, 1)
    if (floors <= 2) return { tiers: [[1, 1]], roof: true }
    if (floors > 9 && pick < 0.6)
        return {
            tiers: [
                [0.45, 1],
                [0.8, 0.78],
                [1, 0.5],
            ],
            roof: false,
        }
    if (floors > 5 && pick < 0.7)
        return {
            tiers: [
                [0.6 + noise(b.id, 2) * 0.25, 1],
                [1, 0.72],
            ],
            roof: false,
        }
    return { tiers: [[1, 1]], roof: false }
}

/** Moves a walker past the walls that stand. Slides along them. */
export function walk(
    position: { x: number; z: number },
    step: { x: number; z: number },
    walls: Rect[],
    edge: { width: number; depth: number },
    radius = 0.7,
) {
    const inside = (x: number, z: number) =>
        walls.some(
            (r) =>
                x > r.x - radius &&
                x < r.x + r.w + radius &&
                z > r.z - radius &&
                z < r.z + r.d + radius,
        )
    const [w, d] = [edge.width / 2 + 20, edge.depth / 2 + 20]
    // A building may have risen around the walker: then every step is allowed.
    const stuck = inside(position.x, position.z)
    const x = Math.min(w, Math.max(-w, position.x + step.x))
    if (stuck || !inside(x, position.z)) position.x = x
    const z = Math.min(d, Math.max(-d, position.z + step.z))
    if (stuck || !inside(position.x, z)) position.z = z
}
