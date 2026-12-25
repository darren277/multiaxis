import type { Resource } from './types'

const suffixOrder = new Intl.Collator('en', { numeric: true })

// Standard monograph labels, e.g. QA76.76.D47 M3652 2009 v.2.
// Class numbers have a whole part, but Cutter digits are fractional.
function shelfKey(value = '') {
    const match = value
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase()
        .match(/^([A-Z]{1,3})\s*(\d+(?:\.\d+)?)(.*)$/)
    if (!match) return undefined
    const [, letters, number, remainder] = match
    let rest = remainder.trim()
    const cutters: string[] = []
    while (rest) {
        const cutter = rest.match(/^\.?\s*([A-Z])\s*(\d+)/)
        if (!cutter) break
        // Compare digit strings left to right so .A12 precedes .A2.
        cutters.push(cutter[1] + cutter[2])
        rest = rest.slice(cutter[0].length).trim()
    }
    return { letters, number: Number(number), cutters, suffix: rest }
}

function compareKeys(
    a: ReturnType<typeof shelfKey>,
    b: ReturnType<typeof shelfKey>,
) {
    if (!a || !b) return Number(!!b) - Number(!!a)
    const byClass =
        a.letters.localeCompare(b.letters, 'en') || a.number - b.number
    if (byClass) return byClass
    for (let i = 0; i < Math.max(a.cutters.length, b.cutters.length); i++) {
        const left = a.cutters[i] ?? ''
        const right = b.cutters[i] ?? ''
        if (left !== right) return left < right ? -1 : 1
    }
    return suffixOrder.compare(a.suffix, b.suffix)
}

export function sortByLcc(resources: Resource[]) {
    return resources
        .map((book) => ({ book, key: shelfKey(book.lcc) }))
        .sort(
            (a, b) =>
                compareKeys(a.key, b.key) ||
                a.book.name.localeCompare(b.book.name),
        )
        .map(({ book }) => book)
}
