import { useEffect, useRef, useState } from 'react'
import styles from './PortraitVisual.module.css'

const PORTRAIT_SRC = '/headshot_carlos-lorenzo-zuniga-mari.jpg'

/**
 * Composites the flat mid-gray studio cutout background of the headshot onto
 * the portfolio's matte obsidian palette (`--bg-inset` #0a0b0f with a subtle
 * radial dark-slate falloff) while preserving curly hair edges via edge color
 * decontamination. Runs once per image load using typed arrays (~5ms).
 */
function renderDarkStudioPortrait(img: HTMLImageElement, canvas: HTMLCanvasElement): void {
    const w = img.naturalWidth
    const h = img.naturalHeight
    if (!w || !h) return

    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    ctx.drawImage(img, 0, 0, w, h)
    const imageData = ctx.getImageData(0, 0, w, h)
    const data = imageData.data
    const n = w * h

    // Sample the uniform background from the top edge only (bottom corners contain shoulders).
    const sampleCoords: [number, number][] = [
        [4, 4],
        [Math.max(0, w - 5), 4],
        [w >> 1, 4],
    ]
    let bgR = 0
    let bgG = 0
    let bgB = 0
    for (const [sx, sy] of sampleCoords) {
        const idx = (sy * w + sx) * 4
        bgR += data[idx]
        bgG += data[idx + 1]
        bgB += data[idx + 2]
    }
    bgR /= sampleCoords.length
    bgG /= sampleCoords.length
    bgB /= sampleCoords.length

    const colorDistSq = (r: number, g: number, b: number) => {
        const dr = r - bgR
        const dg = g - bgG
        const db = b - bgB
        return dr * dr + dg * dg + db * db
    }

    // 1. Flood-fill background connected to the outer borders.
    const bgMask = new Uint8Array(n)
    const queue = new Int32Array(n)
    let head = 0
    let tail = 0

    const seed = (x: number, y: number) => {
        const p = y * w + x
        if (bgMask[p]) return
        const idx = p * 4
        if (colorDistSq(data[idx], data[idx + 1], data[idx + 2]) < 24 * 24) {
            bgMask[p] = 1
            queue[tail++] = p
        }
    }

    for (let x = 0; x < w; x++) {
        seed(x, 0)
        seed(x, h - 1)
    }
    for (let y = 0; y < h; y++) {
        seed(0, y)
        seed(w - 1, y)
    }

    while (head < tail) {
        const p = queue[head++]
        const cx = p % w
        const cy = (p - cx) / w

        const tryNeighbor = (nx: number, ny: number) => {
            const np = ny * w + nx
            if (bgMask[np]) return
            const idx = np * 4
            const r = data[idx]
            const g = data[idx + 1]
            const b = data[idx + 2]
            const maxC = r > g ? (r > b ? r : b) : g > b ? g : b
            const minC = r < g ? (r < b ? r : b) : g < b ? g : b
            if (maxC - minC < 16 && colorDistSq(r, g, b) < 28 * 28) {
                bgMask[np] = 1
                queue[tail++] = np
            }
        }

        if (cx + 1 < w) tryNeighbor(cx + 1, cy)
        if (cx - 1 >= 0) tryNeighbor(cx - 1, cy)
        if (cy + 1 < h) tryNeighbor(cx, cy + 1)
        if (cy - 1 >= 0) tryNeighbor(cx, cy - 1)
    }

    // 2. Short distance transform to locate enclosed gray pockets between outer curls.
    const dist = new Uint8Array(n)
    dist.fill(99)
    head = 0
    tail = 0
    for (let p = 0; p < n; p++) {
        if (bgMask[p]) {
            dist[p] = 0
            queue[tail++] = p
        }
    }

    const computeDist = (maxDist: number) => {
        while (head < tail) {
            const p = queue[head++]
            const d = dist[p]
            if (d >= maxDist) continue
            const nd = d + 1
            const cx = p % w
            const cy = (p - cx) / w

            if (cx + 1 < w && dist[p + 1] > nd) {
                dist[p + 1] = nd
                queue[tail++] = p + 1
            }
            if (cx - 1 >= 0 && dist[p - 1] > nd) {
                dist[p - 1] = nd
                queue[tail++] = p - 1
            }
            if (cy + 1 < h && dist[p + w] > nd) {
                dist[p + w] = nd
                queue[tail++] = p + w
            }
            if (cy - 1 >= 0 && dist[p - w] > nd) {
                dist[p - w] = nd
                queue[tail++] = p - w
            }
        }
    }

    computeDist(12)

    const hairZoneMaxY = Math.floor(h * 0.65)
    for (let y = 0; y < hairZoneMaxY; y++) {
        const row = y * w
        for (let x = 0; x < w; x++) {
            const p = row + x
            if (dist[p] > 0 && dist[p] <= 12) {
                const idx = p * 4
                const r = data[idx]
                const g = data[idx + 1]
                const b = data[idx + 2]
                const maxC = r > g ? (r > b ? r : b) : g > b ? g : b
                const minC = r < g ? (r < b ? r : b) : g < b ? g : b
                if (maxC - minC < 14 && colorDistSq(r, g, b) < 24 * 24) {
                    bgMask[p] = 1
                }
            }
        }
    }

    // 3. Recompute tight 4px edge distance map after pocket cleanup.
    dist.fill(99)
    head = 0
    tail = 0
    for (let p = 0; p < n; p++) {
        if (bgMask[p]) {
            dist[p] = 0
            queue[tail++] = p
        }
    }
    computeDist(4)

    // 4. Composite onto matte obsidian studio backdrop + subtle darkroom tonal grade.
    const cxCenter = w * 0.5
    const cyCenter = h * 0.43
    const rx = w * 0.56
    const ry = h * 0.56
    const fadeStartY = h * 0.86
    const fadeSpanY = h * 0.14

    for (let y = 0; y < h; y++) {
        const dy = (y - cyCenter) / ry
        const dySq = dy * dy
        const row = y * w
        const bottomFactor =
            y > fadeStartY
                ? Math.pow((y - fadeStartY) / fadeSpanY, 2) * 0.65
                : 0

        for (let x = 0; x < w; x++) {
            const p = row + x
            const idx = p * 4
            const dx = (x - cxCenter) / rx
            const rad = Math.min(1, Math.sqrt(dx * dx + dySq))
            const falloff = Math.pow(1 - rad, 1.35)

            // Subtle radial backdrop: #171a26 center -> #0a0b0f (--bg-inset) edges
            const tr = 10 + 13 * falloff
            const tg = 11 + 15 * falloff
            const tb = 15 + 23 * falloff

            const r = data[idx]
            const g = data[idx + 1]
            const b = data[idx + 2]
            const d = dist[p]

            let fr = r
            let fg = g
            let fb = b
            let alpha = 1

            if (d === 0) {
                fr = tr
                fg = tg
                fb = tb
                alpha = 0
            } else if (d <= 3) {
                const lum = 0.299 * r + 0.587 * g + 0.114 * b
                const maxC = r > g ? (r > b ? r : b) : g > b ? g : b
                const minC = r < g ? (r < b ? r : b) : g < b ? g : b
                const chroma = maxC - minC

                if (chroma < 20 && lum < 148) {
                    alpha = Math.max(0, Math.min(1, (bgR - lum) / 108))
                    if (d === 1) alpha *= 0.82
                    if (alpha > 0.06) {
                        fr = Math.max(0, Math.min(255, (r - (1 - alpha) * bgR) / alpha))
                        fg = Math.max(0, Math.min(255, (g - (1 - alpha) * bgG) / alpha))
                        fb = Math.max(0, Math.min(255, (b - (1 - alpha) * bgB) / alpha))
                    } else {
                        fr = tr
                        fg = tg
                        fb = tb
                        alpha = 0
                    }
                } else {
                    const cd = Math.sqrt(colorDistSq(r, g, b))
                    alpha = Math.max(0, Math.min(1, (cd - 12) / 36))
                    if (d === 2) alpha = Math.max(alpha, 0.72)
                    else if (d === 3) alpha = Math.max(alpha, 0.94)

                    if (alpha > 0.1) {
                        fr = Math.max(0, Math.min(255, (r - (1 - alpha) * bgR) / alpha))
                        fg = Math.max(0, Math.min(255, (g - (1 - alpha) * bgG) / alpha))
                        fb = Math.max(0, Math.min(255, (b - (1 - alpha) * bgB) / alpha))
                    } else {
                        fr = tr
                        fg = tg
                        fb = tb
                        alpha = 0
                    }
                }
            }

            // Gentle matte grade on foreground so skin highlights sit comfortably on #0d0e12
            if (alpha > 0) {
                const lum = 0.299 * fr + 0.587 * fg + 0.114 * fb
                const sat = 0.88
                fr = lum + (fr - lum) * sat
                fg = lum + (fg - lum) * sat
                fb = lum + (fb - lum) * sat

                fr = Math.max(0, Math.min(255, (fr - 128) * 1.04 + 123))
                fg = Math.max(0, Math.min(255, (fg - 128) * 1.04 + 123))
                fb = Math.max(0, Math.min(255, (fb - 128) * 1.04 + 125))
            }

            let cr = fr * alpha + tr * (1 - alpha)
            let cg = fg * alpha + tg * (1 - alpha)
            let cb = fb * alpha + tb * (1 - alpha)

            if (bottomFactor > 0) {
                cr = cr * (1 - bottomFactor) + 10 * bottomFactor
                cg = cg * (1 - bottomFactor) + 11 * bottomFactor
                cb = cb * (1 - bottomFactor) + 15 * bottomFactor
            }

            data[idx] = Math.round(cr)
            data[idx + 1] = Math.round(cg)
            data[idx + 2] = Math.round(cb)
            data[idx + 3] = 255
        }
    }

    ctx.putImageData(imageData, 0, 0)
}

export default function PortraitVisual() {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading')

    useEffect(() => {
        let cancelled = false
        const img = new Image()
        img.decoding = 'async'

        img.onload = () => {
            if (cancelled) return
            const canvas = canvasRef.current
            if (!canvas) return
            try {
                renderDarkStudioPortrait(img, canvas)
                setStatus('ready')
            } catch {
                setStatus('fallback')
            }
        }

        img.onerror = () => {
            if (!cancelled) setStatus('fallback')
        }

        img.src = PORTRAIT_SRC

        return () => {
            cancelled = true
        }
    }, [])

    return (
        <div className={styles.frame}>
            {status === 'fallback' ? (
                <img
                    className={styles.fallback}
                    src={PORTRAIT_SRC}
                    alt="Carlos Lorenzo-Zúñiga Marí"
                    width={493}
                    height={483}
                />
            ) : (
                <canvas
                    ref={canvasRef}
                    className={styles.canvas}
                    data-ready={status === 'ready' || undefined}
                    role="img"
                    aria-label="Portrait of Carlos Lorenzo-Zúñiga Marí"
                />
            )}
        </div>
    )
}
