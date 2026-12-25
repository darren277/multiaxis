import { Chess, type Move, type Square, type PieceSymbol } from 'chess.js'

export const names: Record<PieceSymbol, string> = {
    k: 'King',
    q: 'Queen',
    r: 'Rook',
    b: 'Bishop',
    n: 'Knight',
    p: 'Pawn',
}
export const promotions = ['q', 'r', 'b', 'n'] as const
export class ChessGame {
    readonly chess: Chess
    selected?: Square
    targets: Move[] = []
    promotion?: Square
    moves: Move[] = []
    future: Move[] = []
    message = ''
    constructor(fen?: string) {
        this.chess = new Chess(fen)
    }
    get turn() {
        return this.chess.turn() === 'w' ? 'White' : 'Black'
    }
    get status() {
        const c = this.chess
        if (c.isCheckmate())
            return (
                'Checkmate · ' +
                (c.turn() === 'w' ? 'Black' : 'White') +
                ' wins'
            )
        if (c.isStalemate()) return 'Draw · Stalemate'
        if (c.isInsufficientMaterial()) return 'Draw · Insufficient material'
        if (c.isThreefoldRepetition()) return 'Draw · Threefold repetition'
        if (c.isDrawByFiftyMoves()) return 'Draw · Fifty-move rule'
        return this.turn + ' to move' + (c.isCheck() ? ' · Check' : '')
    }
    clear() {
        this.targets = []
        this.selected = undefined
        this.promotion = undefined
        this.message = ''
    }
    select(square: Square) {
        this.clear()
        if (
            this.chess.isGameOver() ||
            this.chess.get(square)?.color !== this.chess.turn()
        )
            return
        this.selected = square
        this.targets = this.chess.moves({ square, verbose: true })
        if (!this.targets.length)
            this.message = 'No legal moves from ' + square + '.'
    }
    destination(to: Square) {
        const move = this.targets.find((m) => m.to === to)
        if (!move) {
            this.message = 'That move is not legal. Choose a marked square.'
            return
        }
        if (move.isPromotion()) {
            this.promotion = to
            return
        }
        return this.play(move.san)
    }
    promote(piece: (typeof promotions)[number]) {
        const move = this.targets.find(
            (m) => m.to === this.promotion && m.promotion === piece,
        )
        if (move) return this.play(move.san)
    }
    play(notation: string) {
        if (this.chess.isGameOver()) return
        // Restrict input to legal game moves. The general parser also accepts
        // a null move ("--") to pass the turn when analysing a position.
        const text = notation.trim().replace(/0/g, 'O')
        const legal = this.chess
            .moves({ verbose: true })
            .find(
                (m) =>
                    m.san === text ||
                    m.san.replace(/[+#]$/, '') === text ||
                    m.lan === text,
            )
        if (!legal) {
            this.message = 'Illegal or ambiguous move. Try e4, Nf3 or e2e4.'
            return
        }
        const move = this.chess.move(legal.san)
        this.clear()
        this.moves.push(move)
        this.future = []
        return move
    }
    undo() {
        this.clear()
        const move = this.chess.undo()
        if (move) {
            this.moves.pop()
            this.future.push(move)
        }
    }
    redo() {
        this.clear()
        const next = this.future.pop()
        if (!next) return
        const move = this.chess.move(next.san)
        this.moves.push(move)
        return move
    }
    reset() {
        this.chess.reset()
        this.clear()
        this.moves = []
        this.future = []
    }
    pgn() {
        const c = this.chess
        c.setHeader(
            'Result',
            c.isCheckmate()
                ? c.turn() === 'w'
                    ? '0-1'
                    : '1-0'
                : c.isDraw()
                  ? '1/2-1/2'
                  : '*',
        )
        return c.pgn()
    }
}
