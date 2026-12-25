import type { Resource } from './types'

export async function loadCollection(): Promise<Resource[]> {
    const response = await fetch('./data/library.json', { cache: 'no-store' })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    return validateCollection(await response.json())
}

export function validateCollection(books: unknown): Resource[] {
    if (!Array.isArray(books)) throw new Error('Expected an array of books.')
    books.forEach((book, i) => {
        const prefix = 'Book ' + (i + 1) + ': '
        if (typeof book?.name !== 'string' || !book.name.trim())
            throw new Error(prefix + 'a title is required in "name".')
        if (
            book.physicalLocation?.room != null &&
            typeof book.physicalLocation.room !== 'string'
        )
            throw new Error(prefix + 'physicalLocation.room must be text.')
        if (
            'markerColor' in book &&
            (typeof book.markerColor !== 'string' ||
                !/^#[0-9a-f]{6}$/i.test(book.markerColor))
        )
            throw new Error(prefix + 'markerColor must use #RRGGBB.')
        for (const key of ['author', 'description', 'dewey', 'lcc']) {
            if (key in book && typeof book[key] !== 'string')
                throw new Error(prefix + key + ' must be text.')
        }
        for (const key of ['year', 'personal_rating', 'word_count']) {
            if (key in book && !Number.isFinite(book[key]))
                throw new Error(prefix + key + ' must be a number.')
        }
    })
    return books
}
