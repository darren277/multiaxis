export type PairCard = {
    title: string
    text: string
    group?: string
    year?: number
}
export type Pair = {
    a: number
    b: number
    texts?: [string, string] // the passages that meet; else the cards' own texts
}
export type PairingsData = {
    version: 1
    title?: string
    decks: [Deck, Deck]
    pairs: Pair[]
    questions?: string[]
}
export type Deck = { label: string; cards: PairCard[] }
/** A drawn pair, complete in itself, so that kept ones survive a new data file. */
export type Hand = {
    cards: [PairCard, PairCard]
    question: string
    chance: boolean
}

export const QUESTIONS = [
    'What does one explain that the other only claims?',
    'Where would these two disagree?',
    'What would you try this week if both were right?',
    'Is this the same idea twice, or do they only share a word?',
    'What is missing between them?',
    'Which one would you explain to a friend by using the other?',
]

export function validatePairings(input: unknown): PairingsData {
    const data = input as PairingsData
    if (
        data?.version !== 1 ||
        data.decks?.length !== 2 ||
        !data.decks.every(
            (d) =>
                typeof d?.label === 'string' &&
                d.cards?.length &&
                d.cards.every(
                    (c) =>
                        typeof c?.title === 'string' &&
                        typeof c.text === 'string',
                ),
        ) ||
        !Array.isArray(data.pairs)
    )
        throw new Error(
            'Expected version 1, two "decks" with cards that have a title and a text, and "pairs".',
        )
    for (const { a, b } of data.pairs)
        if (!data.decks[0].cards[a] || !data.decks[1].cards[b])
            throw new Error(`There is no card for the pair ${a}, ${b}.`)
    return data
}

export function shuffled(count: number, random = Math.random): number[] {
    const order = Array.from({ length: count }, (_, i) => i)
    for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[order[i], order[j]] = [order[j], order[i]]
    }
    return order
}

/** Draws hands. Nothing comes back before its whole deck has been seen. */
export function dealer(data: PairingsData, random = Math.random) {
    const pile = (count: number) => {
        let left: number[] = []
        return () => {
            if (!left.length) left = shuffled(count, random)
            return left.pop()!
        }
    }
    const pair = pile(data.pairs.length)
    const single = data.decks.map((d) => pile(d.cards.length))
    const questions = data.questions?.length ? data.questions : QUESTIONS
    const question = pile(questions.length)
    return (chance: boolean): Hand => {
        const [left, right] = data.decks
        if (chance || !data.pairs.length)
            return {
                cards: [left.cards[single[0]()], right.cards[single[1]()]],
                question: questions[question()],
                chance: true,
            }
        const { a, b, texts } = data.pairs[pair()]
        const [one, two] = [left.cards[a], right.cards[b]]
        return {
            cards: [
                { ...one, text: texts?.[0] ?? one.text },
                { ...two, text: texts?.[1] ?? two.text },
            ],
            question: questions[question()],
            chance: false,
        }
    }
}

export function wrap(
    text: string,
    width: number,
    measure: (text: string) => number,
): string[] {
    const lines: string[] = []
    let line = ''
    for (let word of text.split(/\s+/).filter(Boolean)) {
        const longer = line ? line + ' ' + word : word
        if (measure(longer) <= width) {
            line = longer
            continue
        }
        if (line) lines.push(line)
        // A word that is wider than the card is cut.
        while (measure(word) > width && word.length > 1) {
            let n = word.length - 1
            while (n > 1 && measure(word.slice(0, n)) > width) n--
            lines.push(word.slice(0, n))
            word = word.slice(n)
        }
        line = word
    }
    if (line) lines.push(line)
    return lines
}

export const sameHand = (x: Hand, y: Hand) =>
    x.cards.every(
        (c, i) => c.title === y.cards[i].title && c.text === y.cards[i].text,
    )

export const source = (card: PairCard) =>
    [card.group, card.year].filter((v) => v != null && v !== '').join(' · ')

/** Kept pairs as Markdown, for a note. */
export function asMarkdown(kept: Hand[], labels: [string, string]): string {
    return kept
        .map(({ cards, question }) =>
            [
                `## ${cards[0].title} × ${cards[1].title}`,
                ...cards.map((c, i) => {
                    const from = source(c)
                    return `**${labels[i]}:** ${c.title}${from ? ` (${from})` : ''}\n\n> ${c.text.replace(/\s*\n\s*/g, ' ')}`
                }),
                `*${question}*`,
            ].join('\n\n'),
        )
        .join('\n\n')
}
