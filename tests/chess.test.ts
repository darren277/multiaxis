import { expect, it } from 'vitest'
import { SQUARES } from 'chess.js'
import { ChessGame } from '../src/drawing/chess/game'
import { point, squareAt } from '../src/drawing/chess/board'

it('maps all chess coordinates with White at positive Z', () => {
    for (const square of SQUARES) {
        const p = point(square)
        expect(squareAt(p.x, p.z)).toBe(square)
    }
    expect(point('a1').toArray()).toEqual([-3.5, 0, 3.5])
    expect(squareAt(4, 0)).toBeUndefined()
})

it('only selects the current side and rejects illegal destinations', () => {
    const g = new ChessGame()
    g.select('e7')
    expect(g.selected).toBeUndefined()
    g.select('e2')
    expect(g.targets.map((m) => m.to).sort()).toEqual(['e3', 'e4'])
    expect(g.destination('e5')).toBeUndefined()
    expect(g.turn).toBe('White')
    expect(g.destination('e4')?.san).toBe('e4')
    expect(g.turn).toBe('Black')
    expect(g.play('e2e3')).toBeUndefined()
})

it('replays castling, clears future on branching and resets', () => {
    const g = new ChessGame()
    for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O']) g.play(m)
    expect(g.chess.get('f1')?.type).toBe('r')
    g.undo()
    expect(g.chess.get('h1')?.type).toBe('r')
    expect(g.redo()?.isKingsideCastle()).toBe(true)
    g.undo()
    g.play('d3')
    expect(g.redo()).toBeUndefined()
    g.reset()
    expect(g.moves).toHaveLength(0)
})
it('marks a legal en passant capture and removes the captured pawn', () => {
    const g = new ChessGame()
    for (const m of ['e4', 'a6', 'e5', 'd5']) g.play(m)
    g.select('e5')
    expect(g.destination('d6')?.isEnPassant()).toBe(true)
    expect(g.chess.get('d5')).toBeUndefined()
})
it.each(['q', 'r', 'b', 'n'] as const)(
    'waits for a promotion choice of %s',
    (piece) => {
        const g = new ChessGame('7k/P7/8/8/8/8/8/7K w - - 0 1')
        g.select('a7')
        g.destination('a8')
        expect(g.promotion).toBe('a8')
        expect(g.moves.length).toBe(0)
        g.promote(piece)
        expect(g.chess.get('a8')?.type).toBe(piece)
    },
)
it('announces mate, exports the result, and allows takeback', () => {
    const g = new ChessGame()
    for (const m of ['f3', 'e5', 'g4', 'Qh4#']) g.play(m)
    expect(g.status).toContain('Black wins')
    expect(g.pgn()).toContain('Qh4# 0-1')
    g.undo()
    expect(g.status).toBe('Black to move')
    expect(g.pgn()).not.toContain('0-1')
})
it('recognizes stalemate and threefold repetition', () => {
    expect(new ChessGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status).toContain(
        'Stalemate',
    )
    const g = new ChessGame()
    for (let i = 0; i < 2; i++)
        for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8']) g.play(m)
    expect(g.status).toContain('Threefold')
})

it('accepts coordinate notation and prevents passing the turn', () => {
    const game = new ChessGame()
    expect(game.play('--')).toBeUndefined()
    expect(game.play('e2e4')?.san).toBe('e4')
    expect(game.play('e7e5')?.san).toBe('e5')
    expect(game.play('g1f3')?.san).toBe('Nf3')
})
