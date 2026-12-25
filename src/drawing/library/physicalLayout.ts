import { calculatePositionOfResource } from './calculatePosition'
import { sortAlphabeticallyByName } from './sortResources'
import type { Library, Resource } from './types'

// Matches the six shelves in calculatePosition.ts. One slot per marker diameter.
export const shelvesPerCase = 6

export function physicalLayout(
    resources: Resource[],
    library: Library,
    startX: number,
    startZ: number,
) {
    const shelves =
        library.numberOfRows * library.numberOfCases * shelvesPerCase
    const across = Math.max(1, Math.floor(library.bookcase.width))
    const capacity = shelves * across
    const occupied = new Set<number>()
    const layout = new Map<
        Resource,
        { x: number; y: number; z: number; address: string }
    >()
    const pending: Resource[] = []
    const inRange = (n: number, max: number) =>
        Number.isInteger(n) && n >= 1 && n <= max

    function place(book: Resource, slot: number, address: string) {
        occupied.add(slot)
        // Asking for one marker per shelf makes the existing helper return
        // the exact shelf centre. Only the within-shelf offset is new.
        const point = calculatePositionOfResource(
            book,
            library,
            startX,
            startZ,
            Math.floor(slot / across),
            shelves,
        )
        const offset =
            (((slot % across) + 0.5) / across - 0.5) * library.bookcase.width
        layout.set(book, { ...point, x: point.x + offset, address })
    }

    // Reserve recorded locations first. The first entry wins a duplicate.
    for (const book of resources) {
        const location = book.physicalLocation
        if (location) {
            const { room, row = 1, bookcase, shelf, position } = location
            if (
                inRange(row, library.numberOfRows) &&
                inRange(bookcase, library.numberOfCases) &&
                inRange(shelf, shelvesPerCase) &&
                inRange(position, across)
            ) {
                const caseIndex =
                    (row - 1) * library.numberOfCases + bookcase - 1
                const slot =
                    (caseIndex * shelvesPerCase + shelf - 1) * across +
                    position -
                    1
                if (!occupied.has(slot)) {
                    place(
                        book,
                        slot,
                        [
                            room,
                            'Row ' + row,
                            'Bookcase ' + bookcase,
                            'Shelf ' + shelf,
                            'Position ' + position,
                        ]
                            .filter(Boolean)
                            .join(' · '),
                    )
                    continue
                }
            }
        }
        pending.push(book)
    }

    // Spread unassigned books over free shelves before filling gaps.
    if (!pending.length) return layout
    const free: number[] = []
    const middle = Math.floor(across / 2)
    for (let slot = middle; slot < capacity; slot += across) {
        if (!occupied.has(slot)) free.push(slot)
    }
    let gap = 0
    sortAlphabeticallyByName(pending).forEach((book, i) => {
        let slot: number
        if (i < free.length) {
            const count = Math.min(pending.length, free.length)
            slot = free[Math.floor((i * free.length) / count)]
        } else {
            while (occupied.has(gap)) gap++
            slot = gap++
        }
        if (slot >= capacity) return
        place(
            book,
            slot,
            book.physicalLocation
                ? 'Invalid or duplicate address · Automatically placed'
                : 'Unassigned · Automatically placed',
        )
    })
    return layout
}
