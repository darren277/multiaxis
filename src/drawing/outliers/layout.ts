export type Company = { label: string; place?: string; weight?: number }
export type OutlierItem = {
    id: string
    label: string
    group?: string | null
    year?: number | null
    near: number // likeness to its closest others, from 0 to 1
    kind?: string // only for the items that are looked at further
    text?: string
    relatives?: { item: string; weight?: number }[]
    company?: Company[] // what resembles it outside this collection
}
export type OutlierKind = {
    id: string
    label: string
    note?: string
    color?: string
}
export type OutlierData = {
    version: 1
    title?: string
    kinds: OutlierKind[]
    groups: { id: string; label: string }[]
    items: OutlierItem[]
}
export type Spot = { x: number; z: number; angle: number; radius: number }

export const CORE = 4 // radius within which nothing lies
export const RIM = 46

export function validateOutliers(input: unknown): OutlierData {
    const data = input as OutlierData
    if (
        data?.version !== 1 ||
        !Array.isArray(data.kinds) ||
        !Array.isArray(data.groups) ||
        !data.items?.length
    )
        throw new Error('Expected version 1, "kinds", "groups" and "items".')
    const ids = new Set(data.items.map((i) => i.id))
    if (ids.size !== data.items.length)
        throw new Error('Two items have the same id.')
    const kinds = new Set(data.kinds.map((k) => k.id))
    const groups = new Set(data.groups.map((g) => g.id))
    for (const item of data.items) {
        const name = item.label || item.id
        if (typeof item.label !== 'string' || !Number.isFinite(item.near))
            throw new Error(`${name} needs a "label" and a number "near".`)
        if (item.kind != null && !kinds.has(item.kind))
            throw new Error(`${name} has an unknown kind: ${item.kind}.`)
        if (item.group != null && !groups.has(item.group))
            throw new Error(`${name} is in an unknown group: ${item.group}.`)
        for (const { item: other } of item.relatives ?? [])
            if (!ids.has(other))
                throw new Error(`${name} has an unknown relative: ${other}.`)
    }
    return data
}

/** Indices of the items with a kind, the loneliest first. */
export const outliersOf = (data: OutlierData) =>
    data.items
        .flatMap((item, i) => (item.kind != null ? [i] : []))
        .sort((a, b) => data.items[a].near - data.items[b].near)

// The same id always gives the same number, from 0 to 1.
function noise(id: string, salt: number) {
    let h = 2166136261 ^ salt
    for (let i = 0; i < id.length; i++)
        h = Math.imul(h ^ id.charCodeAt(i), 16777619)
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/**
 * Groups are directions, and loneliness is the distance from the middle. Larger
 * groups get a wider slice. Outliers of a slice are spread evenly over it, so
 * that their names have room.
 */
export function arrange(data: OutlierData): {
    spots: Spot[]
    slices: { id: string; middle: number; count: number }[]
} {
    const values = data.items.map((i) => i.near)
    const [low, high] = [Math.min(...values), Math.max(...values)]
    const names = [...data.groups.map((g) => g.id), '']
    const members = names.map((id) =>
        data.items.flatMap((item, i) => ((item.group ?? '') === id ? [i] : [])),
    )
    const share = (list: number[]) =>
        list.length &&
        Math.sqrt(list.length) +
            1.5 * list.filter((i) => data.items[i].kind != null).length
    const total = members.reduce((sum, list) => sum + share(list), 0)
    const spots: Spot[] = Array(data.items.length)
    const slices: { id: string; middle: number; count: number }[] = []
    let start = -Math.PI / 2
    members.forEach((list, g) => {
        if (!list.length) return
        const width = (share(list) / total) * Math.PI * 2
        const inner = start + width * 0.06
        const room = width * 0.88
        slices.push({
            id: names[g],
            middle: start + width / 2,
            count: list.length,
        })
        const place = (i: number, angle: number) => {
            const lonely =
                high > low ? (high - data.items[i].near) / (high - low) : 0
            const radius = CORE + (RIM - CORE) * lonely
            spots[i] = {
                x: Math.cos(angle) * radius,
                z: Math.sin(angle) * radius,
                angle,
                radius,
            }
        }
        const far = list
            .filter((i) => data.items[i].kind != null)
            .sort((a, b) => data.items[a].near - data.items[b].near)
        // Neighbours in loneliness get slots far apart.
        const step = coprimeStep(far.length)
        far.forEach((i, k) =>
            place(
                i,
                inner + (room * (((k * step) % far.length) + 0.5)) / far.length,
            ),
        )
        for (const i of list)
            if (data.items[i].kind == null)
                place(i, inner + room * noise(data.items[i].id, 1))
        start += width
    })
    return { spots, slices }
}

export function coprimeStep(n: number) {
    const divides = (a: number, b: number): number =>
        b ? divides(b, a % b) : a
    let step = Math.max(1, Math.round(n * 0.382))
    while (divides(n, step) > 1) step++
    return step
}

/** Which labels can be shown without covering an earlier one. */
export function uncrowded(
    boxes: { x: number; y: number; width: number; height: number }[],
): boolean[] {
    const kept: typeof boxes = []
    return boxes.map((b) => {
        const free = kept.every(
            (k) =>
                Math.abs(k.x - b.x) > (k.width + b.width) / 2 ||
                Math.abs(k.y - b.y) > (k.height + b.height) / 2,
        )
        if (free) kept.push(b)
        return free
    })
}
