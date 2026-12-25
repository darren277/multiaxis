import { loadCollection, validateCollection } from './loadCollection'
import type { Resource } from './types'

// Keep file controls available even when the site's default collection fails.
export function mountCollectionPicker(
    ui: HTMLElement,
    replace: (books: Resource[]) => void,
) {
    const panel = document.createElement('div')
    panel.style.cssText =
        'background:#172134;color:white;padding:8px;border-radius:6px;margin-block:5px;max-width:270px;font:13px system-ui;overflow-wrap:anywhere'
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.hidden = true
    const open = document.createElement('button')
    open.type = 'button'
    open.textContent = 'Open JSON'
    open.onclick = () => {
        open.blur()
        input.click()
    }
    const reset = document.createElement('button')
    reset.type = 'button'
    reset.textContent = 'Load default'
    reset.style.marginLeft = '6px'
    const status = document.createElement('div')
    status.setAttribute('role', 'status')
    status.style.marginTop = '5px'
    panel.append(open, reset, input, status)
    ui.append(panel)
    for (const type of ['pointerdown', 'click', 'keydown', 'keyup'])
        panel.addEventListener(type, (event) => event.stopPropagation())

    let request = 0
    async function load(file?: File) {
        const current = ++request
        const name = file?.name ?? 'library.json'
        status.textContent = 'Loading ' + name
        let books: Resource[]
        try {
            books = file
                ? validateCollection(
                      JSON.parse((await file.text()).replace(/^\uFEFF/, '')),
                  )
                : await loadCollection()
        } catch (error) {
            if (current === request)
                status.textContent =
                    name +
                    ' — ' +
                    (error instanceof Error
                        ? error.message
                        : 'Could not read collection') +
                    '. Drop a JSON file or try again.'
            return
        }
        if (current !== request) return
        replace(books)
        status.textContent =
            (file ? 'Local · ' : '') +
            name +
            ' · ' +
            books.length +
            (books.length === 1 ? ' book' : ' books') +
            ' · Drop JSON here'
    }
    input.onchange = () => {
        const file = input.files?.[0]
        input.value = ''
        if (file) void load(file)
    }
    reset.onclick = () => {
        reset.blur()
        void load()
    }
    document.addEventListener('dragover', (event) => {
        if (!event.dataTransfer?.types.includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        panel.style.outline = '3px solid #8ee5d1'
    })
    document.addEventListener('dragleave', (event) => {
        if (!event.relatedTarget) panel.style.outline = ''
    })
    document.addEventListener('drop', (event) => {
        panel.style.outline = ''
        const files = event.dataTransfer?.files
        if (!files?.length) return
        event.preventDefault()
        if (files.length !== 1) {
            status.textContent = 'Drop one JSON file at a time.'
            return
        }
        void load(files[0])
    })
    return load()
}
