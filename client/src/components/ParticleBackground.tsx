import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  depth: number;
  alpha: number;
  phase: number;
  hue: 'blue' | 'violet' | 'cyan';
}

const COLOR_MAP: Record<Particle['hue'], [number, number, number]> = {
  blue: [59, 130, 246],
  violet: [139, 92, 246],
  cyan: [34, 211, 238],
};

export function ParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouchDevice =
      window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let animationFrameId = 0;
    let particles: Particle[] = [];

    const pointer = {
      x: -9999,
      y: -9999,
      targetX: -9999,
      targetY: -9999,
      active: false,
    };

    function computeParticleCount(w: number, h: number): number {
      if (reducedMotion) return 40;
      const isMobile = w < 768;
      const area = w * h;
      if (isMobile) {
        return Math.min(70, Math.max(42, Math.round(area / 14000)));
      }
      return Math.min(200, Math.max(115, Math.round(area / 9500)));
    }

    function createParticles(count: number): Particle[] {
      const hues: Particle['hue'][] = ['blue', 'cyan', 'violet', 'blue', 'cyan'];
      const list: Particle[] = [];
      for (let i = 0; i < count; i++) {
        const depth = 0.35 + Math.random() * 0.65;
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.14 + Math.random() * 0.36) * depth;
        list.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          baseRadius: 0.9 + depth * 1.7,
          depth,
          alpha: 0.25 + depth * 0.55,
          phase: Math.random() * Math.PI * 2,
          hue: hues[i % hues.length],
        });
      }
      return list;
    }

    function resizeCanvas() {
      const parent = canvas!.parentElement;
      const nextWidth = parent ? parent.clientWidth : window.innerWidth;
      const nextHeight = parent ? parent.clientHeight : window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      width = nextWidth;
      height = nextHeight;
      canvas!.width = Math.floor(width * dpr);
      canvas!.height = Math.floor(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      const desiredCount = computeParticleCount(width, height);
      if (particles.length === 0) {
        particles = createParticles(desiredCount);
      } else if (Math.abs(particles.length - desiredCount) > 18) {
        particles = createParticles(desiredCount);
      }
    }

    function handleMouseMove(e: MouseEvent) {
      if (isTouchDevice || reducedMotion) return;
      const rect = canvas!.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
        pointer.targetX = x;
        pointer.targetY = y;
        pointer.active = true;
      } else {
        pointer.active = false;
      }
    }

    function handleMouseLeave() {
      pointer.active = false;
    }

    resizeCanvas();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resizeCanvas()) : null;
    if (resizeObserver && canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }
    window.addEventListener('resize', resizeCanvas);
    if (!isTouchDevice) {
      window.addEventListener('mousemove', handleMouseMove, { passive: true });
      window.addEventListener('mouseleave', handleMouseLeave);
    }

    let time = 0;

    function renderFrame() {
      time += 0.016;
      ctx!.clearRect(0, 0, width, height);

      // Smooth cursor interpolation
      if (pointer.active) {
        if (pointer.x < -1000) {
          pointer.x = pointer.targetX;
          pointer.y = pointer.targetY;
        } else {
          pointer.x += (pointer.targetX - pointer.x) * 0.14;
          pointer.y += (pointer.targetY - pointer.y) * 0.14;
        }

        // Subtle interactive cursor glow
        const cursorGrad = ctx!.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 175);
        cursorGrad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
        cursorGrad.addColorStop(0.45, 'rgba(139, 92, 246, 0.07)');
        cursorGrad.addColorStop(1, 'rgba(6, 10, 20, 0)');
        ctx!.fillStyle = cursorGrad;
        ctx!.beginPath();
        ctx!.arc(pointer.x, pointer.y, 175, 0, Math.PI * 2);
        ctx!.fill();
      }

      const maxLinkDist = width < 768 ? 95 : 132;
      const maxLinkDistSq = maxLinkDist * maxLinkDist;
      const mouseRadius = 155;
      const mouseRadiusSq = mouseRadius * mouseRadius;

      // Update positions & draw nodes
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!reducedMotion) {
          // Gentle organic random drift
          p.vx += Math.sin(time * 0.9 + p.phase) * 0.0022 * p.depth;
          p.vy += Math.cos(time * 0.8 + p.phase * 1.3) * 0.0022 * p.depth;

          // Mouse deflection (smooth repulsion away from cursor)
          if (pointer.active && !isTouchDevice) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < mouseRadiusSq && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const force = ((mouseRadius - dist) / mouseRadius) * 0.16 * p.depth;
              p.vx += (dx / dist) * force;
              p.vy += (dy / dist) * force;
            }
          }

          // Gentle velocity damping to preserve natural cruising speeds
          const speed = Math.hypot(p.vx, p.vy);
          const maxSpeed = 1.35 * p.depth;
          if (speed > maxSpeed) {
            p.vx *= 0.96;
            p.vy *= 0.96;
          }

          p.x += p.vx;
          p.y += p.vy;

          // Wrap cleanly across edges
          if (p.x < -20) p.x = width + 20;
          else if (p.x > width + 20) p.x = -20;
          if (p.y < -20) p.y = height + 20;
          else if (p.y > height + 20) p.y = -20;
        }
      }

      // Draw dynamic glowing connections between nearby particles
      ctx!.lineWidth = 0.85;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          if (Math.abs(dx) > maxLinkDist) continue;
          const dy = a.y - b.y;
          if (Math.abs(dy) > maxLinkDist) continue;

          const distSq = dx * dx + dy * dy;
          if (distSq < maxLinkDistSq) {
            const ratio = 1 - Math.sqrt(distSq) / maxLinkDist;
            const depthBoost = (a.depth + b.depth) * 0.5;
            let lineAlpha = ratio * 0.28 * depthBoost;

            if (pointer.active && !isTouchDevice) {
              const midX = (a.x + b.x) * 0.5;
              const midY = (a.y + b.y) * 0.5;
              const mDist = Math.hypot(midX - pointer.x, midY - pointer.y);
              if (mDist < mouseRadius) {
                lineAlpha += ((mouseRadius - mDist) / mouseRadius) * 0.24;
              }
            }

            const [r1, g1, b1] = COLOR_MAP[a.hue];
            const [r2, g2, b2] = COLOR_MAP[b.hue];
            const r = Math.round((r1 + r2) * 0.5);
            const g = Math.round((g1 + g2) * 0.5);
            const bl = Math.round((b1 + b2) * 0.5);

            ctx!.strokeStyle = `rgba(${r}, ${g}, ${bl}, ${Math.min(0.65, lineAlpha).toFixed(3)})`;
            ctx!.beginPath();
            ctx!.moveTo(a.x, a.y);
            ctx!.lineTo(b.x, b.y);
            ctx!.stroke();
          }
        }
      }

      // Draw glowing particles with subtle pulse
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const pulse = reducedMotion ? 1 : 0.85 + Math.sin(time * 2.1 + p.phase) * 0.15;
        const radius = p.baseRadius * pulse;
        const [r, g, b] = COLOR_MAP[p.hue];

        // Soft outer halo on larger foreground nodes
        if (p.depth > 0.65) {
          ctx!.fillStyle = `rgba(${r}, ${g}, ${b}, ${(p.alpha * 0.18).toFixed(3)})`;
          ctx!.beginPath();
          ctx!.arc(p.x, p.y, radius * 2.8, 0, Math.PI * 2);
          ctx!.fill();
        }

        ctx!.fillStyle = `rgba(${r}, ${g}, ${b}, ${(p.alpha * pulse).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx!.fill();
      }

      if (!reducedMotion) {
        animationFrameId = window.requestAnimationFrame(renderFrame);
      }
    }

    renderFrame();

    return () => {
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
