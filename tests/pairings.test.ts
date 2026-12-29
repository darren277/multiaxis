import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
    asMarkdown,
    dealer,
    QUESTIONS,
    sameHand,
    validatePairings,
    wrap,
} from '../src/drawing/pairings/layout'

const sample = () =>
    validatePairings(
        JSON.parse(readFileSync('data/ideas_pairings.json', 'utf8')),
    )

describe('pairings', () => {
    it('shows every pair once before any returns', () => {
        const data = sample()
        const deal = dealer(data)
        const seen = data.pairs.map(() => deal(false).cards[0].title)
        expect(new Set(seen).size).toBe(data.pairs.length)
    })

    it('combines any two cards by chance, also without pairs', () => {
        const data = { ...sample(), pairs: [] }
        const hand = dealer(data)(false)
        expect(hand.chance).toBe(true)
        expect(data.decks[0].cards).toContain(hand.cards[0])
        expect(data.decks[1].cards).toContain(hand.cards[1])
        expect(QUESTIONS).toContain(hand.question)
    })

    it('shows the passages that meet instead of the cards own text', () => {
        const data = sample()
        data.pairs = [{ a: 0, b: 1, texts: ['this', 'that'] }]
        data.questions = ['Why?']
        const hand = dealer(data)(false)
        expect(hand.cards.map((c) => c.text)).toEqual(['this', 'that'])
        expect(hand.question).toBe('Why?')
        expect(data.decks[0].cards[0].text).not.toBe('this')
        expect(sameHand(hand, dealer(data)(false))).toBe(true)
        expect(sameHand(hand, dealer(data)(true))).toBe(false)
    })

    it('wraps text and cuts words that are too wide', () => {
        const length = (t: string) => t.length
        expect(wrap('one two three', 7, length)).toEqual(['one two', 'three'])
        expect(wrap('abcdefgh ij', 3, length)).toEqual([
            'abc',
            'def',
            'gh',
            'ij',
        ])
        expect(wrap('', 5, length)).toEqual([])
    })

    it('writes kept pairs as Markdown', () => {
        const text = asMarkdown(
            [
                {
                    cards: [
                        { title: 'A', text: 'first\nline', year: 2009 },
                        { title: 'B', text: 'second' },
                    ],
                    question: 'Why?',
                    chance: false,
                },
            ],
            ['Then', 'Now'],
        )
        expect(text).toContain('## A × B')
        expect(text).toContain('**Then:** A (2009)\n\n> first line')
        expect(text).toContain('**Now:** B\n\n> second')
    })

    it('rejects files it cannot draw', () => {
        expect(() => validatePairings({ version: 1 })).toThrow('two "decks"')
        const data = sample()
        data.pairs = [{ a: 99, b: 0 }]
        expect(() => validatePairings(data)).toThrow('no card')
    })
})
