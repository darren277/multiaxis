import { Library, Resource } from './types'

function sortAlphabeticallyByName(resources: Resource[]) {
    return resources.sort((a, b) => {
        const nameA = a.name.toLowerCase()
        const nameB = b.name.toLowerCase()

        if (nameA < nameB) {
            return -1
        }
        if (nameA > nameB) {
            return 1
        }
        return 0
    })
}

function sortAlphabeticallyByAuthorSurname(resources: Resource[]) {
    const surname = (author: string) =>
        author
            .split(/,| and | & /)[0]
            .trim()
            .split(/\s+/)
            .pop() || ''
    return resources.sort((a, b) =>
        surname(a.author).localeCompare(surname(b.author)),
    )
}

function sortByYear(resources: Resource[]) {
    return resources.sort((a, b) => {
        return a.year - b.year
    })
}

function sortByWordCount(resources: Resource[]) {
    return resources.sort((a, b) => {
        return a.word_count - b.word_count
    })
}

function sortByPersonalRating(resources: Resource[]) {
    return resources.sort((a, b) => {
        return a.personal_rating - b.personal_rating
    })
}

function sortByDewey(resources: Resource[]) {
    // Compare decimal digits as fractions, then use the call-number suffix.
    const parse = (value: string) =>
        value.trim().match(/^(\d+(?:\.\d+)?)\s*(.*)$/)
    return resources.sort((a, b) => {
        const left = parse(a.dewey)
        const right = parse(b.dewey)
        if (!left || !right) return Number(!!right) - Number(!!left)
        return (
            Number(left[1]) - Number(right[1]) ||
            left[2].localeCompare(right[2])
        )
    })
}

export {
    sortAlphabeticallyByName,
    sortAlphabeticallyByAuthorSurname,
    sortByYear,
    sortByWordCount,
    sortByPersonalRating,
    sortByDewey,
}
