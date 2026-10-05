import { useState, useEffect, useRef } from 'react';

/**
 * DifferentialDemo — didactic toy for the NeuroDAQ post.
 * Two electrode traces carry the same mains hum (common-mode) plus a tiny
 * differential brain signal. Subtracting them rejects the hum.
 * Slider = mismatch (imperfect CMRR), mirroring the video's
 * "problem -> solution" beat: single-ended drowns, differential recovers.
 */
export default function DifferentialDemo() {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [mismatch, setMismatch] = useState(8); // % gain mismatch between channels
    const mismatchRef = useRef(mismatch);

    useEffect(() => {
        mismatchRef.current = mismatch;
    }, [mismatch]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let raf: number;
        let t = 0;
        const N = 320;
        const chA: number[] = new Array(N).fill(0);
        const chB: number[] = new Array(N).fill(0);
        const out: number[] = new Array(N).fill(0);

        const draw = () => {
            const rect = canvas.getBoundingClientRect();
            const W = Math.max(280, rect.width);
            const H = 230;
            if (canvas.width !== W || canvas.height !== H) {
                canvas.width = W;
                canvas.height = H;
            }
            // Physiology-ish toy: 50 Hz hum is huge, brain signal is tiny.
            const hum = Math.sin(t * 0.9) * 1.0 + Math.sin(t * 0.31) * 0.25;
            const brain = Math.sin(t * 0.07) * 0.12 + Math.sin(t * 0.19 + 1.3) * 0.06;
            const noiseA = (Math.random() - 0.5) * 0.08;
            const noiseB = (Math.random() - 0.5) * 0.08;
            const mm = mismatchRef.current / 100;

            const a = hum + brain + noiseA;
            // B sees the same hum with slight mismatch, and the brain signal inverted
            // (differential pair across the scalp).
            const b = hum * (1 - mm) - brain + noiseB;
            const d = a - b; // the ADS1299-style subtraction

            chA.push(a); chA.shift();
            chB.push(b); chB.shift();
            out.push(d); out.shift();

            ctx.clearRect(0, 0, W, H);
            const lanes = [
                { data: chA, y: H * 0.2, color: 'rgba(139, 233, 253, 0.85)', label: 'CH1  hum + brain' },
                { data: chB, y: H * 0.5, color: 'rgba(189, 147, 249, 0.85)', label: 'CH2  hum − brain' },
                { data: out, y: H * 0.8, color: '#50fa7b', label: 'CH1 − CH2  → brain recovered', bold: true },
            ];
            for (const lane of lanes) {
                ctx.strokeStyle = 'rgba(39, 42, 59, 1)';
                ctx.setLineDash([4, 4]);
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(0, lane.y);
                ctx.lineTo(W, lane.y);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.strokeStyle = lane.color;
                ctx.lineWidth = lane.bold ? 2.2 : 1.4;
                ctx.beginPath();
                for (let i = 0; i < N; i++) {
                    const x = (i / (N - 1)) * W;
                    const y = lane.y - lane.data[i] * (lane.bold ? 46 : 22);
                    if (i === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
                ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
                ctx.font = '10px JetBrains Mono, monospace';
                ctx.fillText(lane.label, 8, lane.y - 28);
            }
            t += 1;
            raf = requestAnimationFrame(draw);
        };
        raf = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(raf);
    }, []);

    return (
        <figure className="win win--titled viz">
            <span className="win__t">differential_demo</span>
            <p className="viz__lede">
                Same hum on both electrodes, tiny opposite brain signal. Subtraction keeps the brain, drops the hum.
            </p>
            <canvas ref={canvasRef} className="viz__canvas" style={{ height: 230 }} />
            <div className="viz__controls">
                <label className="viz__label" htmlFor="diff-mm">
                    channel mismatch: <b>{mismatch}%</b> (worse CMRR → more residual hum)
                </label>
                <input
                    id="diff-mm"
                    type="range"
                    min={0}
                    max={30}
                    value={mismatch}
                    onChange={(e) => setMismatch(Number(e.target.value))}
                    className="viz__slider"
                />
            </div>
            <p className="viz__caption">problem → solution: single-ended drowns · differential recovers</p>
        </figure>
    );
}
