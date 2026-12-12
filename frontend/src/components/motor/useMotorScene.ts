import { useEffect, type RefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { SensorPacket } from '../../types/iot';
import { mapTelemetry } from './mapTelemetry';

const PHASE_COLORS = [0x2563eb, 0xd97706, 0x0f766e];

export function useMotorScene(
  containerRef: RefObject<HTMLDivElement | null>,
  packetRef: RefObject<SensorPacket | null>,
  enabled = true,
) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !enabled) {
      return;
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(4.1, 2.05, 4.4);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.05, 0);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.4;
    controls.maxDistance = 8.5;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI * 0.52;

    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0b1f44, 1.55));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(4, 7, 5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x38bdf8, 1.15);
    fill.position.set(-5, 3, -2);
    scene.add(fill);

    const disposables: Array<{ dispose: () => void }> = [];
    const motor = buildMotor(disposables);
    scene.add(motor.root);

    const clock = new THREE.Clock();
    let shaftAngle = 0;
    let currentPhase = 0;
    let raf = 0;

    const resize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width === 0 || height === 0) {
        return;
      }
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderer.render(scene, camera);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      const visual = mapTelemetry(packetRef.current);
      const elapsed = clock.elapsedTime;

      const stutter = visual.rotorStutter ? 1 + 0.65 * Math.sin(elapsed * 26) : 1;
      shaftAngle += visual.shaftOmega * stutter * dt;
      motor.rotor.rotation.x = shaftAngle;
      currentPhase = (currentPhase + visual.currentFlowSpeed * dt) % 1000;

      motor.root.position.set(
        Math.sin(elapsed * 41) * visual.shake * 0.35,
        Math.sin(elapsed * 47) * visual.shake,
        Math.cos(elapsed * 53) * visual.shake * 0.7,
      );

      motor.shellMat.color.set(visual.housingColor);
      motor.finMat.color.copy(motor.shellMat.color).lerp(motor.finTint, 0.28);
      motor.endBellMat.color.copy(motor.shellMat.color).multiplyScalar(0.9);

      if (visual.bearingState === 'critical') {
        motor.bearingMat.color.set('#ef4444');
        motor.bearingMat.emissive.set('#dc2626');
        motor.bearingMat.emissiveIntensity = 0.5 + 0.4 * Math.abs(Math.sin(elapsed * 14));
      } else if (visual.bearingState === 'warning') {
        motor.bearingMat.color.set('#f59e0b');
        motor.bearingMat.emissive.set('#b45309');
        motor.bearingMat.emissiveIntensity = 0.38;
      } else {
        motor.bearingMat.color.set('#e2e8f0');
        motor.bearingMat.emissive.set('#000000');
        motor.bearingMat.emissiveIntensity = 0;
      }

      const pulsePhaseHex = [0x60a5fa, 0xfbbf24, 0x2dd4bf];
      for (const pulse of motor.currentPulses) {
        if (visual.phaseLoss || visual.currentFlowSpeed <= 0) {
          pulse.mesh.visible = false;
          continue;
        }
        pulse.mesh.visible = true;
        const progress = (currentPhase + pulse.offset + pulse.phaseIndex / 3) % 1;
        pulse.mesh.position.y = 1.88 - progress * 0.50;
        if (visual.overcurrent) {
          pulse.mat.color.setHex(progress < 0.5 ? 0xfde047 : 0xffffff);
          const scale = 1.35 + 0.25 * Math.abs(Math.sin(elapsed * 18 + pulse.phaseIndex));
          pulse.mesh.scale.setScalar(scale);
        } else {
          pulse.mat.color.setHex(pulsePhaseHex[pulse.phaseIndex]);
          pulse.mesh.scale.setScalar(1);
        }
      }

      motor.phaseMats.forEach((material, idx) => {
        const wave = 0.5 + 0.5 * Math.sin(currentPhase * Math.PI * 2 - (idx * Math.PI * 2) / 3);
        if (visual.overcurrent) {
          // High-contrast electric arc gold pops sharply against red overheated stator housing
          material.color.setHex(0xfde047);
          material.emissive.setHex(0xf59e0b);
          material.emissiveIntensity = 0.75 + 0.6 * wave;
          motor.phaseCoils[idx]?.scale.setScalar(1 + 0.07 * wave);
        } else if (visual.phaseLoss) {
          material.color.setHex(0x475569);
          material.emissive.setHex(0x000000);
          material.emissiveIntensity = 0;
          motor.phaseCoils[idx]?.scale.setScalar(1);
        } else {
          material.color.setHex(PHASE_COLORS[idx]);
          material.emissive.setHex(PHASE_COLORS[idx]);
          material.emissiveIntensity = 0.14 + visual.windingGlow * (0.45 + 0.75 * wave);
          motor.phaseCoils[idx]?.scale.setScalar(1);
        }
      });

      controls.update();
      renderer.render(scene, camera);
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
        return;
      }
      if (raf === 0) {
        clock.getDelta();
        raf = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      observer.disconnect();
      controls.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            material.dispose();
          }
        }
      });
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [containerRef, packetRef, enabled]);
}

interface CurrentPulseBead {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  phaseIndex: number;
  offset: number;
}

interface MotorRig {
  root: THREE.Group;
  rotor: THREE.Group;
  shellMat: THREE.MeshStandardMaterial;
  finMat: THREE.MeshStandardMaterial;
  finTint: THREE.Color;
  endBellMat: THREE.MeshStandardMaterial;
  bearingMat: THREE.MeshStandardMaterial;
  phaseMats: THREE.MeshStandardMaterial[];
  phaseCoils: THREE.Mesh[];
  currentPulses: CurrentPulseBead[];
}

function buildMotor(disposables: Array<{ dispose: () => void }>): MotorRig {
  const root = new THREE.Group();
  const housing = new THREE.Group();
  const rotor = new THREE.Group();
  root.add(housing, rotor);

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.28,
    roughness: 0.46,
    side: THREE.DoubleSide,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.22,
    roughness: 0.4,
  });
  const finTint = new THREE.Color('#f8fafc');
  const endBellMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.45,
    roughness: 0.36,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.86,
    roughness: 0.22,
  });
  const bearingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.4,
    roughness: 0.35,
    emissive: 0x000000,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.4,
    roughness: 0.55,
  });

  const cutCenter = 0.55;
  const cutWidth = Math.PI * 0.62;
  const shell = cylinderAlongX(1, 2.28, shellMat, 40, cutCenter + cutWidth / 2, Math.PI * 2 - cutWidth, true);
  housing.add(shell);

  const finGeo = new THREE.BoxGeometry(2.02, 0.16, 0.045);
  for (let index = 0; index < 20; index += 1) {
    const angle = (index / 20) * Math.PI * 2;
    const theta = Math.PI / 2 - angle;
    const delta = Math.atan2(Math.sin(theta - cutCenter), Math.cos(theta - cutCenter));
    if (Math.abs(delta) < cutWidth / 2 + 0.08) {
      continue;
    }
    const fin = new THREE.Mesh(finGeo, finMat);
    fin.position.set(0, Math.cos(angle) * 1.05, Math.sin(angle) * 1.05);
    fin.rotation.x = angle;
    housing.add(fin);
  }

  housing.add(placed(cylinderAlongX(1.06, 0.2, endBellMat, 32), -1.22, 0, 0));
  housing.add(placed(cylinderAlongX(1.06, 0.2, endBellMat, 32), 1.22, 0, 0));

  const bearingGeo = new THREE.TorusGeometry(0.2, 0.045, 10, 24);
  for (const x of [-1.35, 1.35]) {
    const bearing = new THREE.Mesh(bearingGeo, bearingMat);
    bearing.rotation.y = Math.PI / 2;
    bearing.position.x = x;
    housing.add(bearing);
  }

  const footGeo = new THREE.BoxGeometry(0.62, 0.16, 0.34);
  for (const x of [-0.72, 0.72]) {
    for (const z of [-0.48, 0.48]) {
      const foot = new THREE.Mesh(footGeo, darkMat);
      foot.position.set(x, -1.08, z);
      housing.add(foot);
    }
  }

  const terminal = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.34, 0.5), endBellMat);
  terminal.position.set(-0.15, 1.18, 0);
  housing.add(terminal);

  const phaseMats: THREE.MeshStandardMaterial[] = PHASE_COLORS.map(
    (color) =>
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.18,
        metalness: 0.25,
        roughness: 0.4,
      }),
  );

  const coilGeo = new THREE.TorusGeometry(0.78, 0.052, 10, 32);
  const coilXs = [-0.52, 0, 0.52];
  const phaseCoils: THREE.Mesh[] = [];
  const glandGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.56, 12);
  const beadGeo = new THREE.SphereGeometry(0.072, 12, 12);
  const currentPulses: CurrentPulseBead[] = [];

  phaseMats.forEach((material, index) => {
    const coil = new THREE.Mesh(coilGeo, material);
    coil.rotation.y = Math.PI / 2;
    coil.position.x = coilXs[index];
    housing.add(coil);
    phaseCoils.push(coil);

    const cableX = -0.35 + index * 0.2;
    const gland = new THREE.Mesh(glandGeo, material);
    gland.position.set(cableX, 1.62, 0);
    housing.add(gland);

    for (const offset of [0, 0.5]) {
      const mat = new THREE.MeshBasicMaterial({ color: PHASE_COLORS[index] });
      const mesh = new THREE.Mesh(beadGeo, mat);
      mesh.position.set(cableX, 1.88, 0);
      housing.add(mesh);
      currentPulses.push({ mesh, mat, phaseIndex: index, offset });
    }
  });

  const nameplateTexture = makeNameplateTexture();
  disposables.push(nameplateTexture);
  const nameplate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.28),
    new THREE.MeshStandardMaterial({ map: nameplateTexture, roughness: 0.6, metalness: 0.05 }),
  );
  // Mount flush on the front face of the terminal box (z = +0.25) so it never floats in the cutaway window
  nameplate.position.set(-0.15, 1.18, 0.256);
  housing.add(nameplate);

  // Rear protective fan guard ring + mounting struts attached to the drive-opposite end bell
  const fanX = -1.72;
  const guardRadius = 0.74;
  const guardRing = new THREE.Mesh(new THREE.TorusGeometry(guardRadius, 0.032, 12, 36), endBellMat);
  guardRing.rotation.y = Math.PI / 2;
  guardRing.position.x = fanX;
  housing.add(guardRing);

  const strutGeo = new THREE.BoxGeometry(0.44, 0.045, 0.045);
  for (const angle of [0, Math.PI, -Math.PI / 2]) {
    const strut = new THREE.Mesh(strutGeo, endBellMat);
    strut.position.set(-1.51, Math.cos(angle) * guardRadius, Math.sin(angle) * guardRadius);
    strut.rotation.x = angle;
    housing.add(strut);
  }

  rotor.add(placed(cylinderAlongX(0.11, 4.35, steelMat, 16), 0, 0, 0));
  rotor.add(placed(cylinderAlongX(0.56, 1.82, darkMat, 24), 0, 0, 0));

  const barGeo = new THREE.BoxGeometry(1.7, 0.08, 0.08);
  const barMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    metalness: 0.75,
    roughness: 0.28,
  });
  for (let index = 0; index < 12; index += 1) {
    const angle = (index / 12) * Math.PI * 2;
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.set(0, Math.cos(angle) * 0.5, Math.sin(angle) * 0.5);
    bar.rotation.x = angle;
    rotor.add(bar);
  }

  // Coaxial cooling fan impeller mounted on the shaft
  const fanGroup = new THREE.Group();
  fanGroup.position.x = fanX;
  rotor.add(fanGroup);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.24, 20), steelMat);
  hub.rotation.z = Math.PI / 2;
  fanGroup.add(hub);

  const spinnerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.21, 0.08, 20), steelMat);
  spinnerCap.rotation.z = Math.PI / 2;
  spinnerCap.position.x = -0.16;
  fanGroup.add(spinnerCap);

  const impellerBackplate = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.026, 28), darkMat);
  impellerBackplate.rotation.z = Math.PI / 2;
  impellerBackplate.position.x = 0.095;
  fanGroup.add(impellerBackplate);

  const bladeGeo = new THREE.BoxGeometry(0.15, 0.46, 0.028);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    metalness: 0.2,
    roughness: 0.35,
  });
  const indexBladeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.2,
    metalness: 0.2,
    roughness: 0.32,
  });
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const bladePivot = new THREE.Group();
    bladePivot.rotation.x = angle;

    const blade = new THREE.Mesh(bladeGeo, index % 4 === 0 ? indexBladeMat : bladeMat);
    blade.position.y = 0.42;
    blade.rotation.y = 0.46;
    bladePivot.add(blade);

    fanGroup.add(bladePivot);
  }

  const coupling = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 20), steelMat);
  coupling.rotation.z = Math.PI / 2;
  coupling.position.x = 2.05;
  rotor.add(coupling);

  const keyway = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.055), indexBladeMat);
  keyway.position.set(2.05, 0.29, 0);
  rotor.add(keyway);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.1, 2.15), new THREE.MeshStandardMaterial({
    color: 0x0c2348,
    roughness: 0.55,
    metalness: 0.45,
  }));
  plinth.position.y = -1.22;
  root.add(plinth);

  const shadowTexture = makeShadowTexture();
  disposables.push(shadowTexture);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 1.7),
    new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.16;
  root.add(shadow);

  return { root, rotor, shellMat, finMat, finTint, endBellMat, bearingMat, phaseMats, phaseCoils, currentPulses };
}

function cylinderAlongX(
  radius: number,
  length: number,
  material: THREE.Material,
  radialSegments: number,
  thetaStart = 0,
  thetaLength: number = Math.PI * 2,
  openEnded = false,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, radialSegments, 1, openEnded, thetaStart, thetaLength),
    material,
  );
  mesh.rotation.z = Math.PI / 2;
  return mesh;
}

function placed(mesh: THREE.Mesh, x: number, y: number, z: number): THREE.Mesh {
  mesh.position.set(x, y, z);
  return mesh;
}

function makeNameplateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) {
    return new THREE.CanvasTexture(canvas);
  }
  context.fillStyle = '#f8fafc';
  context.fillRect(0, 0, 512, 256);
  context.fillStyle = '#2563eb';
  context.fillRect(0, 0, 512, 16);
  context.fillStyle = '#0f172a';
  context.font = 'bold 40px sans-serif';
  context.fillText('3-PHASE INDUCTION', 24, 78);
  context.fillStyle = '#334155';
  context.font = '28px sans-serif';
  context.fillText('1.5 kW   460 V   60 Hz', 24, 132);
  context.fillText('1797 RPM   12.4 A', 24, 176);
  context.fillText('FRAME 160L   IP55', 24, 220);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(64, 64, 8, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}
