type Resource = {
    name: string
    author?: string
    year?: number
    dewey?: string
    lcc?: string
    word_count?: number
    personal_rating?: number
    description?: string
    markerColor?: string
    // One-based. Room is a label in the current single-room scene.
    physicalLocation?: {
        room?: string
        row?: number
        bookcase: number
        shelf: number
        position: number
    }
}

type Library = {
    bookcase: {
        width: number
        height: number
        depth: number
    }
    numberOfRows: number
    numberOfCases: number
    spaceBetweenRows: number
    spaceBetweenCases: number
    numberOfFloors: number
}

export type { Resource, Library }
