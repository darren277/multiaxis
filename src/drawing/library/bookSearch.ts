import type { Resource } from './types'

export function bookSearch(books: Resource[], visit: (book: Resource) => void) {
    const panel = document.createElement('div')
    panel.id = 'bookSearch'
    const input = document.createElement('input')
    input.type = 'search'
    input.autocomplete = 'off'
    input.placeholder = 'Title, author, Dewey or LCC'
    input.setAttribute('aria-label', 'Find a book')
    const results = document.createElement('div')
    const status = document.createElement('small')
    status.setAttribute('role', 'status')
    panel.append(input, results)

    const index = books.map((book) => ({
        book,
        text: [
            book.name,
            book.author,
            book.dewey,
            book.lcc,
            book.lcc?.replace(/\s+/g, ''),
        ]
            .join(' ')
            .toLowerCase(),
    }))

    function dismiss() {
        results.replaceChildren()
        if (panel.contains(document.activeElement))
            (document.activeElement as HTMLElement).blur()
    }

    function search() {
        results.replaceChildren()
        const query = input.value.trim().toLowerCase()
        if (!query) return
        const terms = query.split(/\s+/)
        const matches = index.filter(({ text }) =>
            terms.every((term) => text.includes(term)),
        )
        status.textContent = matches.length
            ? matches.length + (matches.length === 1 ? ' match' : ' matches')
            : 'No matching books'
        results.append(status)
        for (const { book } of matches) {
            const button = document.createElement('button')
            button.type = 'button'
            button.textContent = book.name
            const details = document.createElement('small')
            details.textContent = [
                book.author,
                book.year,
                book.dewey,
                book.lcc && 'LCC ' + book.lcc,
            ]
                .filter(Boolean)
                .join(' · ')
            button.append(details)
            button.onclick = () => {
                dismiss()
                visit(book)
            }
            results.append(button)
        }
        results.scrollTop = 0
    }

    input.addEventListener('input', search)
    input.addEventListener('focus', search)
    panel.addEventListener('focusout', (event) => {
        if (!panel.contains(event.relatedTarget as Node | null))
            results.replaceChildren()
    })
    panel.addEventListener('keydown', (event) => {
        event.stopPropagation()
        if (event.isComposing) return
        if (event.key === 'Escape') {
            event.preventDefault()
            input.value = ''
            dismiss()
        } else if (event.key === 'Enter' && event.target === input) {
            event.preventDefault()
            results.querySelector('button')?.click()
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const active = event.target as HTMLElement
            if (event.key === 'ArrowDown') {
                const next =
                    active === input
                        ? results.querySelector('button')
                        : active.nextElementSibling
                if (next instanceof HTMLElement) next.focus()
            } else if (active !== input) {
                const previous = active.previousElementSibling
                if (previous instanceof HTMLButtonElement) previous.focus()
                else input.focus()
            }
        }
    })
    for (const type of ['keyup', 'click', 'pointerdown'])
        panel.addEventListener(type, (event) => event.stopPropagation())
    return panel
}
