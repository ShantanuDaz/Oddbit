import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { HeroAppearance } from '../entities/hero/HeroAppearance';
import type { FaceExpression } from '../entities/hero/HeroHeadFeatures';
import { buildJetpackGroup, type JetpackRig } from '../entities/hero/HeroJetpack';
import { buildHeroRig, type SculptedHeroRig } from '../entities/hero/HeroRig';

export type PreviewPose = 'idle' | 'run' | 'wave' | 'jetpack';
export type PreviewZoom = 'full' | 'face';

interface CharacterPreviewCanvasProps {
  appearance: HeroAppearance;
  pose: PreviewPose;
  zoom: PreviewZoom;
}

/**
 * Dedicated sunlit 3D diorama turntable preview canvas for the Character Studio.
 * Supports click-and-drag 360° orbit rotation, smooth Face/Full zoom, and 4 live poses.
 */
export function CharacterPreviewCanvas({ appearance, pose, zoom }: CharacterPreviewCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<SculptedHeroRig | null>(null);
  const jetpackRef = useRef<JetpackRig | null>(null);
  const turntableRef = useRef<THREE.Group | null>(null);
  const poseRef = useRef<PreviewPose>(pose);
  const zoomRef = useRef<PreviewZoom>(zoom);

  useEffect(() => {
    poseRef.current = pose;
    zoomRef.current = zoom;
  }, [pose, zoom]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(host.clientWidth || 360, host.clientHeight || 420);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      34,
      (host.clientWidth || 360) / Math.max(1, host.clientHeight || 420),
      0.1,
      30,
    );
    camera.position.set(0, 1.08, 3.35);
    camera.lookAt(0, 0.78, 0);

    // Warm storybook key light + cool sky hemisphere + subtle rim light
    const hemi = new THREE.HemisphereLight(0xdff4ff, 0xf2d5b3, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.9);
    keyLight.position.set(2.8, 4.2, 3.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffead1, 1.05);
    rimLight.position.set(-2.6, 2.8, -2.2);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xc2ecff, 0.55);
    fillLight.position.set(-2.2, 1.4, 2.8);
    scene.add(fillLight);

    const turntable = new THREE.Group();
    turntableRef.current = turntable;
    scene.add(turntable);

    // Cute sunlit wooden & stone diorama turntable pedestal
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe8dfd0, roughness: 0.85 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xc29563, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x9c7246, roughness: 0.76 });

    const baseRim = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.0, 0.14, 32), stoneMat);
    baseRim.position.y = -0.13;
    baseRim.receiveShadow = true;
    turntable.add(baseRim);

    const woodTop = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.08, 32), woodMat);
    woodTop.position.y = -0.04;
    woodTop.receiveShadow = true;
    turntable.add(woodTop);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.018, 8, 36), trimMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = -0.005;
    turntable.add(ring);

    // Drag-to-orbit state
    let yaw = 0.25;
    let isDragging = false;
    let lastX = 0;
    let lastInteractTime = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      lastInteractTime = performance.now();
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      yaw += dx * 0.012;
      lastInteractTime = performance.now();
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth || 360;
      const h = Math.max(1, host.clientHeight || 420);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let prevTime = performance.now();
    let animT = 0;
    let camY = 1.08;
    let camZ = 3.35;
    let lookY = 0.78;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      animT += dt;

      if (!isDragging && now - lastInteractTime > 2200) {
        yaw += dt * 0.42;
      }
      turntable.rotation.y = yaw;

      // Smooth Face / Full camera zoom
      const isFace = zoomRef.current === 'face';
      const targetCamY = isFace ? 1.24 : 1.08;
      const targetCamZ = isFace ? 1.72 : 3.35;
      const targetLookY = isFace ? 1.13 : 0.78;
      const zLerp = 1 - Math.exp(-8 * dt);
      camY += (targetCamY - camY) * zLerp;
      camZ += (targetCamZ - camZ) * zLerp;
      lookY += (targetLookY - lookY) * zLerp;
      camera.position.set(0, camY, camZ);
      camera.lookAt(0, lookY, 0);

      const rig = rigRef.current;
      const jp = jetpackRef.current;
      if (rig) {
        const p = poseRef.current;
        let faceExpr: FaceExpression = 'idle';

        if (p === 'run') {
          const w = animT * 8.5;
          const swing = Math.sin(w) * 0.65;
          rig.leftLegPivot.rotation.x = swing;
          rig.rightLegPivot.rotation.x = -swing;
          rig.leftArmPivot.rotation.x = -swing * 0.62;
          rig.rightArmPivot.rotation.x = swing * 0.62;
          rig.leftArmPivot.rotation.z = 0;
          rig.rightArmPivot.rotation.z = 0;
          rig.bodyPivot.position.y = 0.38 + Math.abs(Math.sin(w)) * 0.055;
          rig.bodyPivot.rotation.x = 0.14;
          rig.headPivot.rotation.x = 0.04;
          rig.hairSwayPivot.rotation.x = 0.28 + Math.sin(w * 2) * 0.08;
          faceExpr = 'happy';
        } else if (p === 'wave') {
          rig.leftLegPivot.rotation.x = 0;
          rig.rightLegPivot.rotation.x = 0;
          rig.leftArmPivot.rotation.x = 0.08;
          rig.leftArmPivot.rotation.z = 0.12;
          rig.rightArmPivot.rotation.x = -0.3;
          rig.rightArmPivot.rotation.z = -2.35 + Math.sin(animT * 7.5) * 0.32;
          rig.bodyPivot.position.y = 0.38 + Math.sin(animT * 2.5) * 0.014;
          rig.bodyPivot.rotation.x = 0;
          rig.headPivot.rotation.x = -0.04;
          rig.hairSwayPivot.rotation.x = Math.sin(animT * 2.2) * 0.04;
          faceExpr = 'happy';
        } else if (p === 'jetpack') {
          const hover = Math.sin(animT * 6.0) * 0.04;
          rig.bodyPivot.position.y = 0.66 + hover;
          rig.bodyPivot.rotation.x = 0.45;
          rig.leftLegPivot.rotation.x = 0.62 + hover * 1.4;
          rig.rightLegPivot.rotation.x = 0.42 - hover * 1.4;
          rig.leftArmPivot.rotation.x = 0.5;
          rig.leftArmPivot.rotation.z = 0.46;
          rig.rightArmPivot.rotation.x = 0.5;
          rig.rightArmPivot.rotation.z = -0.46;
          rig.headPivot.rotation.x = -0.28;
          rig.hairSwayPivot.rotation.x = 0.62 + Math.sin(animT * 18) * 0.08;
          faceExpr = 'happy';
        } else {
          const bob = Math.sin(animT * 2.3) * 0.012;
          rig.leftLegPivot.rotation.x = 0;
          rig.rightLegPivot.rotation.x = 0;
          rig.leftArmPivot.rotation.x = 0;
          rig.rightArmPivot.rotation.x = 0;
          rig.leftArmPivot.rotation.z = 0.06;
          rig.rightArmPivot.rotation.z = -0.06;
          rig.bodyPivot.position.y = 0.38 + bob;
          rig.bodyPivot.rotation.x = 0;
          rig.headPivot.rotation.x = bob * 1.2;
          rig.hairSwayPivot.rotation.x = Math.sin(animT * 1.7) * 0.035;
        }

        rig.updateExpression(dt, faceExpr);

        if (jp) {
          const active = p === 'jetpack';
          jp.leftFlame.visible = active;
          jp.rightFlame.visible = active;
          if (active) {
            const fl = 0.92 + Math.abs(Math.sin(animT * 46)) * 0.42;
            const fr = 0.9 + Math.abs(Math.sin(animT * 52 + 1.1)) * 0.42;
            jp.leftFlame.scale.set(1, fl, 1);
            jp.rightFlame.scale.set(1, fr, 1);
            jp.nozzleMat.emissive.setHex(0xffa838);
            jp.nozzleMat.emissiveIntensity = 2.6;
          } else {
            jp.nozzleMat.emissive.setHex(0x2ee6d6);
            jp.nozzleMat.emissiveIntensity = 0.7;
          }
        }
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      if (rigRef.current) {
        turntable.remove(rigRef.current.root);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      if (jetpackRef.current) {
        jetpackRef.current.dispose();
        jetpackRef.current = null;
      }
      baseRim.geometry.dispose();
      woodTop.geometry.dispose();
      ring.geometry.dispose();
      stoneMat.dispose();
      woodMat.dispose();
      trimMat.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
    };
  }, []);

  // Rebuild hero rig cleanly whenever appearance changes
  useEffect(() => {
    const turntable = turntableRef.current;
    if (!turntable) return;

    if (rigRef.current) {
      turntable.remove(rigRef.current.root);
      rigRef.current.dispose();
      rigRef.current = null;
    }
    if (jetpackRef.current) {
      jetpackRef.current.dispose();
      jetpackRef.current = null;
    }

    const rig = buildHeroRig(appearance);
    rig.shadowDisc.position.y = 0.008;
    const jp = buildJetpackGroup();
    rig.torso.add(jp.group);
    turntable.add(rig.root);

    rigRef.current = rig;
    jetpackRef.current = jp;
  }, [appearance]);

  return <div ref={hostRef} className="studio-canvas-host" aria-label="3D Hero Preview" />;
}
