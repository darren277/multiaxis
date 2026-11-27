export async function loadLocalDrawings() {
    // Non-literal specifier: the file is gitignored and optional, so neither tsc
    // nor rollup should try to resolve it at build time.
    const localPath = '../drawings_local.js'
    return import(/* @vite-ignore */ localPath)
        .then((m) => m.LOCAL_THREEJS_DRAWINGS)
        .catch((err) => {
            console.error('Error loading local drawings:', err)
            return null
        })
}
