export type YearPart = { label: string; days?: number; amount?: number }
export type RiverTopic = {
    id: string
    label: string
    parent: string | null
    series?: Record<string, number[]> // one value per month, for each measure
    years?: Record<string, YearPart[]>
}
export type RiverData = {
    version: 1
    title?: string
    start: string // the first month, as YYYY-MM
    measures: { id: string; label: string }[]
    topics: RiverTopic[]
}
export type Stream = { topic: RiverTopic; branch: number; rank: number }

export function validateRiver(input: unknown): RiverData {
    const data = input as RiverData
    if (
        data?.version !== 1 ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(data.start) ||
        !Array.isArray(data.topics) ||
        !data.measures?.length
    )
        throw new Error(
            'Expected version 1, a "start" month, "measures" and "topics".',
        )
    const ids = new Set(data.topics.map((t) => t.id))
    if (ids.size !== data.topics.length)
        throw new Error('Two topics have the same id.')
    let length: number | undefined
    for (const topic of data.topics) {
        if (topic.parent != null && !ids.has(topic.parent))
            throw new Error('Unknown parent of ' + topic.id + '.')
        if (!topic.series) continue
        for (const { id } of data.measures) {
            const values = topic.series[id]
            length ??= values?.length
            if (
                !values?.length ||
                values.length !== length ||
                values.some((v) => !(v >= 0))
            )
                throw new Error(
                    `${topic.id}: "${id}" needs one number for every month.`,
                )
        }
    }
    if (!length) throw new Error('No topic has a series.')
    return data
}

/** Topics with a series, next to the others of their branch. A branch is the
 *  highest level with at least three members. */
export function streamsOf(topics: RiverTopic[]) {
    const byId = new Map(topics.map((t) => [t.id, t]))
    const path = (topic: RiverTopic) => {
        const steps = [topic]
        while (steps[0].parent != null && steps.length <= topics.length)
            steps.unshift(byId.get(steps[0].parent)!)
        return steps
    }
    const leaves = topics.filter((t) => t.series).map(path)
    const deepest = Math.max(1, ...leaves.map((p) => p.length - 1))
    const at = (p: RiverTopic[], level: number) =>
        p[Math.min(level, p.length - 1)]
    let level = 0
    while (
        level < deepest - 1 &&
        new Set(leaves.map((p) => at(p, level))).size < 3
    )
        level++
    const branches: RiverTopic[] = []
    for (const p of leaves)
        if (!branches.includes(at(p, level))) branches.push(at(p, level))
    const streams: Stream[] = branches.flatMap((head, branch) =>
        leaves
            .filter((p) => at(p, level) === head)
            .map((p, rank) => ({ topic: p[p.length - 1], branch, rank })),
    )
    return { branches, streams }
}

/** The amount per year around each month. The bell-shaped window spans about a
 *  year, and is cut off at the ends so that the river doesn't taper there. */
export function smooth(values: number[], spread = 4) {
    const reach = Math.ceil(spread * 3)
    const bell = Array.from({ length: reach + 1 }, (_, k) =>
        Math.exp(-(k * k) / (2 * spread * spread)),
    )
    return values.map((_, i) => {
        let sum = 0
        let weight = 0
        for (
            let j = Math.max(0, i - reach);
            j <= Math.min(values.length - 1, i + reach);
            j++
        ) {
            sum += values[j] * bell[Math.abs(i - j)]
            weight += bell[Math.abs(i - j)]
        }
        return (sum / weight) * 12
    })
}

/** Stacked bands around the middle line. weights fade streams in or out.
 *  Returns the upper and lower edge of every band for every month. */
export function stack(
    flows: number[][],
    weights: number[],
    width: number,
    share: number, // 0: actual size, 1: every month fills the whole width
) {
    const months = flows[0].length
    const totals = Array.from({ length: months }, (_, i) =>
        flows.reduce((sum, f, k) => sum + f[i] * weights[k], 0),
    )
    const most = Math.max(...totals) || 1
    const edges = flows.map(() => ({
        low: new Float32Array(months),
        high: new Float32Array(months),
    }))
    for (let i = 0; i < months; i++) {
        // In shares, a nearly empty month stays narrow: it says little.
        const full = totals[i] / Math.max(totals[i], most * 0.04)
        const total = (1 - share) * (totals[i] / most) + share * full
        const scale = totals[i] ? (total * width) / totals[i] : 0
        let at = (-total * width) / 2
        flows.forEach((f, k) => {
            edges[k].low[i] = at
            at += f[i] * weights[k] * scale
            edges[k].high[i] = at
        })
    }
    return edges
}

/** Where a set of neighbouring bands is widest, away from both ends. */
export function widest(
    edges: { low: Float32Array; high: Float32Array }[],
    first: number,
    last: number,
) {
    const months = edges[0].low.length
    const margin = Math.min(Math.floor(months * 0.04), 12)
    let best = { month: margin, middle: 0, width: -1 }
    for (let i = margin; i < months - margin; i++) {
        const width = edges[last].high[i] - edges[first].low[i]
        if (width > best.width)
            best = {
                month: i,
                middle: (edges[last].high[i] + edges[first].low[i]) / 2,
                width,
            }
    }
    return best
}

/** The total of a calendar year, not smoothed. */
export function yearTotal(values: number[], start: string, year: number) {
    const [y, m] = start.split('-').map(Number)
    const from = (year - y) * 12 - (m - 1)
    return values
        .slice(Math.max(0, from), Math.max(0, from + 12))
        .reduce((a, b) => a + b, 0)
}
