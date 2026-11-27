import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { KyrosCoreState } from '../types/kyros';

interface KyrosThreeFallbackOrbProps {
  state: KyrosCoreState;
  sizePx: number;
  micLevel?: number;
}

const STATE_COLORS: Record<KyrosCoreState, { main: number; accent: number; speed: number }> = {
  idle: { main: 0x00e5ff, accent: 0x2563eb, speed: 0.45 },
  listening: { main: 0x00f0ff, accent: 0x38bdf8, speed: 0.95 },
  thinking: { main: 0xffb703, accent: 0xf59e0b, speed: 1.15 },
  executing: { main: 0x00f0ff, accent: 0x0284c7, speed: 1.1 },
  speaking: { main: 0x10b981, accent: 0x6ee7b7, speed: 0.65 },
  approval: { main: 0xf59e0b, accent: 0xd97706, speed: 0.7 },
  error: { main: 0xef4444, accent: 0xf97316, speed: 0.4 },
};

/**
 * Graceful Three.js Fluid Plasma Ring Fallback
 * Rendered automatically when a hologram GIF fails to load.
 * Paces software WebGL cleanly and disposes all GPU resources on unmount.
 */
export const KyrosThreeFallbackOrb: React.FC<KyrosThreeFallbackOrbProps> = ({
  state,
  sizePx,
  micLevel = 0,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  const micRef = useRef(micLevel);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    micRef.current = micLevel;
  }, [micLevel]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(rendererName);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(sizePx, sizePx, false);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = `${sizePx}px`;
    renderer.domElement.style.height = `${sizePx}px`;
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    camera.position.set(0, 0, 4.4);

    // Multi-part fluid plasma ring assembly
    const assembly = new THREE.Group();
    scene.add(assembly);

    const outerGeo = new THREE.TorusGeometry(1.22, 0.055, 20, 96);
    const outerMat = new THREE.MeshBasicMaterial({
      color: STATE_COLORS[stateRef.current].main,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const outerRing = new THREE.Mesh(outerGeo, outerMat);
    assembly.add(outerRing);

    const midGeo = new THREE.TorusGeometry(1.06, 0.032, 16, 80);
    const midMat = new THREE.MeshBasicMaterial({
      color: STATE_COLORS[stateRef.current].accent,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
    });
    const midRing = new THREE.Mesh(midGeo, midMat);
    midRing.rotation.x = 0.55;
    assembly.add(midRing);

    const innerGeo = new THREE.TorusGeometry(0.84, 0.02, 14, 72);
    const innerMat = new THREE.MeshBasicMaterial({
      color: STATE_COLORS[stateRef.current].main,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
    });
    const innerRing = new THREE.Mesh(innerGeo, innerMat);
    innerRing.rotation.y = 0.65;
    assembly.add(innerRing);

    // Subtle orbital particle halo
    const particleCount = 64;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const a = (i / particleCount) * Math.PI * 2;
      const r = 1.18 + Math.sin(i * 3.1) * 0.14;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = Math.sin(a) * r;
      positions[i * 3 + 2] = Math.cos(i * 1.7) * 0.18;
    }
    const pointsGeo = new THREE.BufferGeometry();
    pointsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pointsMat = new THREE.PointsMaterial({
      color: STATE_COLORS[stateRef.current].main,
      size: 0.055,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
    });
    const particleHalo = new THREE.Points(pointsGeo, pointsMat);
    assembly.add(particleHalo);

    const targetMain = new THREE.Color();
    const targetAccent = new THREE.Color();
    let disposed = false;
    let frameId = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let elapsed = 0;
    let lastTs = performance.now();

    const afterDraw = (fn: () => void) => {
      if (isSoftwareGl) {
        timeoutId = setTimeout(fn, 55);
      } else {
        frameId = requestAnimationFrame(fn);
      }
    };

    const tick = () => {
      if (disposed || !renderer) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const palette = STATE_COLORS[stateRef.current] || STATE_COLORS.idle;
      elapsed += dt * palette.speed;

      targetMain.setHex(palette.main);
      targetAccent.setHex(palette.accent);
      outerMat.color.lerp(targetMain, 0.12);
      innerMat.color.lerp(targetMain, 0.12);
      pointsMat.color.lerp(targetMain, 0.12);
      midMat.color.lerp(targetAccent, 0.12);

      const micBoost = stateRef.current === 'listening' ? 1 + micRef.current * 0.14 : 1;
      const pulse =
        stateRef.current === 'speaking'
          ? 1 + Math.sin(elapsed * 4.2) * 0.055
          : 1 + Math.sin(elapsed * 2.1) * 0.025;

      assembly.scale.setScalar(pulse * micBoost);
      outerRing.rotation.z = elapsed * 0.65;
      outerRing.rotation.x = Math.sin(elapsed * 0.8) * 0.18;
      midRing.rotation.z = -elapsed * 0.9;
      midRing.rotation.y = elapsed * 0.55;
      innerRing.rotation.x = elapsed * 0.8;
      innerRing.rotation.z = elapsed * 0.4;
      particleHalo.rotation.z = elapsed * 0.35;

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      if (frameId) cancelAnimationFrame(frameId);
      if (timeoutId) clearTimeout(timeoutId);
      outerGeo.dispose();
      outerMat.dispose();
      midGeo.dispose();
      midMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      pointsGeo.dispose();
      pointsMat.dispose();
      renderer?.dispose();
    };
  }, [sizePx]);

  return (
    <div
      ref={hostRef}
      data-testid="kyros-three-fallback"
      className="relative inline-flex items-center justify-center rounded-full"
      style={{ width: sizePx, height: sizePx }}
      aria-hidden="true"
    />
  );
};
