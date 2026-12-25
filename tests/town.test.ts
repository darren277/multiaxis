import { expect, it } from 'vitest'
import { townDrawing } from '../src/drawing/drawTown'
import { toOverlayElements } from '../src/utils/overlay'

it('initializes Town without scene overlays', () => {
    expect(toOverlayElements(townDrawing.sceneElements)).toEqual([])
})
