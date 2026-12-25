let infoOverlay = document.getElementById('info-overlay')
let overlayContent = document.getElementById('overlay-content')
const closeButton = document.getElementById('overlay-close-button')

// Pages without the overlay markup get a plain one the first time it's needed.
function createOverlay() {
    infoOverlay = document.createElement('div')
    infoOverlay.id = 'info-overlay'
    infoOverlay.style.cssText =
        'display:none;opacity:0;transform:scale(.95);transition:all .2s;position:fixed;right:16px;bottom:16px;z-index:10001;max-width:340px;max-height:60vh;overflow:auto;padding:14px 18px;border-radius:8px;background:#172134;color:#fff;font:14px/1.45 system-ui;overflow-wrap:anywhere'
    const close = document.createElement('button')
    close.type = 'button'
    close.textContent = '×'
    close.setAttribute('aria-label', 'Close details')
    close.style.cssText =
        'float:right;border:0;background:none;color:inherit;font-size:20px;cursor:pointer'
    close.addEventListener('click', hideOverlay)
    overlayContent = document.createElement('div')
    overlayContent.id = 'overlay-content'
    infoOverlay.append(close, overlayContent)
    document.body.append(infoOverlay)
}

/**
 * Populates the overlay with HTML content and makes it visible.
 * @param {string} html - The HTML string to display.
 */
export function showOverlay(html: string) {
    if (!infoOverlay || !overlayContent) createOverlay()
    if (!infoOverlay || !overlayContent) return

    overlayContent.innerHTML = html
    infoOverlay.style.display = 'block'

    // Tiny timeout to allow the browser to apply the 'display: block' before starting the transition.
    setTimeout(() => {
        infoOverlay!.style.opacity = '1'
        infoOverlay!.style.transform = 'scale(1)'
    }, 10)
}

/**
 * Hides the overlay with a fade-out effect.
 */
export function hideOverlay() {
    if (!infoOverlay) return

    infoOverlay.style.opacity = '0'
    infoOverlay.style.transform = 'scale(0.95)'

    // Wait for the transition to finish before setting display to none
    setTimeout(() => {
        infoOverlay!.style.display = 'none'
    }, 200) // 200ms matches the CSS transition time
}

closeButton?.addEventListener('click', hideOverlay)

// Optional: Allow closing the overlay with the 'Escape' key
window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        hideOverlay()
    }
})
