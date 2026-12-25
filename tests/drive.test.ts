import { afterEach, expect, it, vi } from 'vitest'
import { Scene } from 'three'
import { driveDrawing } from '../src/drawing/drawDrive'
import type { ThreeJSDrawing } from '../src/types'

afterEach(() => vi.unstubAllGlobals())

it('awaits the browser Ammo factory and propagates initialization failures', async () => {
    const failure = new Error('WASM failed to load')
    const factory = vi.fn().mockRejectedValue(failure)
    vi.stubGlobal('Ammo', factory)
    const draw = driveDrawing.drawFuncs[0].func
    const drawing = { data: {} } as ThreeJSDrawing
    await expect(draw(new Scene(), drawing)).rejects.toBe(failure)
    expect(factory).toHaveBeenCalledOnce()
    expect(drawing.data.physicsWorld).toBeUndefined()
})
