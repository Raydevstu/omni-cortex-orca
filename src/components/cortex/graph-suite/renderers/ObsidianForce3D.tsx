'use client';
import React, { useEffect, useRef, useCallback, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { GraphNode, GraphEdge } from '@/lib/types';
import type { GraphTheme } from '../types';
import { NODE_TYPE_COLORS } from '../themes';

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  activeNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  theme: GraphTheme;
  showLabels: boolean;
  nodeSize: number;
  edgeOpacity: number;
  enableBloom?: boolean;
  enableParticles?: boolean;
  enableStarfield?: boolean;
  enableClusterAuras?: boolean;
  focusMode?: boolean;
  cinemaMode?: boolean;
}

interface SimNode {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  degree: number;
  cluster: string;
}

interface NodeMeshData {
  mesh: THREE.Mesh;
  glowMesh: THREE.Mesh;
  nodeId: string;
  origScale: number;
  baseColor: THREE.Color;
}

const _vec3 = new THREE.Vector3();
const _scaleVec = new THREE.Vector3();

function getGeometry(type: string, r: number): THREE.BufferGeometry {
  switch (type) {
    case 'Project':
      return new THREE.BoxGeometry(r * 1.4, r * 1.4, r * 1.4);
    case 'Agent':
      return new THREE.OctahedronGeometry(r * 1.2, 0);
    case 'Workflow':
      return new THREE.TorusGeometry(r * 1.1, r * 0.35, 8, 16);
    case 'Model':
      return new THREE.CylinderGeometry(r * 0.8, r * 0.8, r * 1.3, 6);
    case 'Document':
      return new THREE.ConeGeometry(r * 0.9, r * 1.5, 8);
    case 'Person':
      return new THREE.SphereGeometry(r * 1.1, 16, 12);
    case 'Concept':
      return new THREE.IcosahedronGeometry(r * 1.1, 0);
    default:
      return new THREE.SphereGeometry(r, 16, 12);
  }
}

export function ObsidianForce3D({
  nodes,
  edges,
  activeNodeId,
  onSelectNode,
  theme,
  showLabels,
  nodeSize,
  edgeOpacity,
  enableBloom = true,
  enableParticles = true,
  enableStarfield = true,
  enableClusterAuras = true,
  focusMode = false,
  cinemaMode = false,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const nodeMeshesRef = useRef<Map<string, NodeMeshData>>(new Map());
  const edgeLinesRef = useRef<THREE.Line[]>([]);
  const particleSystemRef = useRef<THREE.Points | null>(null);
  const starfieldRef = useRef<THREE.Points | null>(null);
  const clusterAurasRef = useRef<THREE.Mesh[]>([]);
  const animFrameRef = useRef<number | null>(null);
  const simRef = useRef<Map<string, SimNode>>(new Map());
  const hoveredRef = useRef<string | null>(null);
  const [hoveredNode, setHoveredNode] = useState<{
    id: string;
    label: string;
    type: string;
    x: number;
    y: number;
  } | null>(null);
  const [focusSet, setFocusSet] = useState<Set<string>>(new Set());

  // Compute focus neighborhood (active node + direct neighbors)
  useEffect(() => {
    if (!focusMode || !activeNodeId) {
      setFocusSet(new Set());
      return;
    }
    const set = new Set<string>([activeNodeId]);
    edges.forEach((e) => {
      if (e.source === activeNodeId) set.add(e.target);
      if (e.target === activeNodeId) set.add(e.source);
    });
    setFocusSet(set);
  }, [focusMode, activeNodeId, edges]);

  // Force simulation with proper physics (200 iterations, spring rest lengths by degree)
  const computeLayout = useCallback(() => {
    const sim = new Map<string, SimNode>();
    const degrees = new Map<string, number>();
    edges.forEach((e) => {
      degrees.set(e.source, (degrees.get(e.source) ?? 0) + 1);
      degrees.set(e.target, (degrees.get(e.target) ?? 0) + 1);
    });

    // Initialize on sphere surface (Fibonacci spiral distribution)
    nodes.forEach((node, i) => {
      const phi = Math.acos(-1 + (2 * i) / Math.max(nodes.length, 1));
      const theta = Math.sqrt(nodes.length * Math.PI) * phi;
      const radius = 18 + Math.random() * 6;
      sim.set(node.id, {
        x: radius * Math.cos(theta) * Math.sin(phi),
        y: radius * Math.sin(theta) * Math.sin(phi),
        z: radius * Math.cos(phi),
        vx: 0,
        vy: 0,
        vz: 0,
        degree: degrees.get(node.id) ?? 0,
        cluster: node.type,
      });
    });

    // Force iterations
    const iterations = 200;
    for (let iter = 0; iter < iterations; iter++) {
      const alpha = 1 - iter / iterations;
      const arr = Array.from(sim.values());

      // Repulsion: all pairs push apart (inverse-square)
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          const a = arr[i];
          const b = arr[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dz = b.z - a.z;
          const dist2 = dx * dx + dy * dy + dz * dz || 1;
          const dist = Math.sqrt(dist2);
          const force = (100 / dist2) * alpha;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          const fz = (dz / dist) * force;
          a.vx -= fx;
          a.vy -= fy;
          a.vz -= fz;
          b.vx += fx;
          b.vy += fy;
          b.vz += fz;
        }
      }

      // Spring attraction along edges (rest length scales with combined degree)
      edges.forEach((e) => {
        const a = sim.get(e.source);
        const b = sim.get(e.target);
        if (!a || !b) return;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        const restLength = 8 + (a.degree + b.degree) * 0.3;
        const force = (dist - restLength) * 0.02 * alpha;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        const fz = (dz / dist) * force;
        a.vx += fx;
        a.vy += fy;
        a.vz += fz;
        b.vx -= fx;
        b.vy -= fy;
        b.vz -= fz;
      });

      // Center gravity + velocity damping
      arr.forEach((n) => {
        n.vx -= n.x * 0.0008 * alpha;
        n.vy -= n.y * 0.0008 * alpha;
        n.vz -= n.z * 0.0008 * alpha;
        n.vx *= 0.82;
        n.vy *= 0.82;
        n.vz *= 0.82;
        n.x += n.vx;
        n.y += n.vy;
        n.z += n.vz;
      });
    }

    return sim;
  }, [nodes, edges]);

  // ── Scene / camera / renderer / controls / post-processing ──
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme.bg);
    scene.fog = new THREE.FogExp2(theme.bg, 0.001);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
    camera.position.set(0, 20, 65);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Post-processing (bloom + output)
    if (enableBloom) {
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        1.8, // strength
        0.5, // radius
        0.7  // threshold
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      composerRef.current = composer;
    }

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 12;
    controls.maxDistance = 180;
    controls.autoRotate = cinemaMode;
    controls.autoRotateSpeed = 0.4;
    controlsRef.current = controls;

    // Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.0);
    key.position.set(25, 35, 25);
    scene.add(key);
    const rim = new THREE.DirectionalLight(new THREE.Color(theme.accent), 0.7);
    rim.position.set(-25, 10, -25);
    scene.add(rim);
    const center = new THREE.PointLight(new THREE.Color(theme.accent), 3, 80);
    center.position.set(0, 0, 0);
    scene.add(center);

    // Starfield (1200 rotating additive stars)
    if (enableStarfield) {
      const count = 1200;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count * 3; i += 3) {
        pos[i] = (Math.random() - 0.5) * 500;
        pos[i + 1] = (Math.random() - 0.5) * 500;
        pos[i + 2] = (Math.random() - 0.5) * 500;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color: new THREE.Color(theme.gridColor),
        size: 1.0,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const stars = new THREE.Points(geo, mat);
      scene.add(stars);
      starfieldRef.current = stars;
    }

    // Raycasting for hover/click
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const onPointerMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const meshes = Array.from(nodeMeshesRef.current.values()).map((n) => n.mesh);
      const hits = raycaster.intersectObjects(meshes);
      if (hits.length > 0) {
        const id = hits[0].object.userData.nodeId as string;
        const node = nodes.find((n) => n.id === id);
        if (node) {
          hoveredRef.current = id;
          container.style.cursor = 'pointer';
          setHoveredNode({
            id: node.id,
            label: node.label,
            type: node.type,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
        }
      } else {
        hoveredRef.current = null;
        container.style.cursor = 'grab';
        setHoveredNode(null);
      }
    };

    const onClick = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const meshes = Array.from(nodeMeshesRef.current.values()).map((n) => n.mesh);
      const hits = raycaster.intersectObjects(meshes);
      if (hits.length > 0) {
        onSelectNode(hits[0].object.userData.nodeId as string);
      }
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('click', onClick);

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composerRef.current?.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation loop
    const clock = new THREE.Clock();
    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      controls.update();

      // Starfield slow rotation
      if (starfieldRef.current) {
        starfieldRef.current.rotation.y = t * 0.015;
        starfieldRef.current.rotation.x = t * 0.008;
      }

      // Node animations: scale, glow, focus dimming, subtle rotation
      nodeMeshesRef.current.forEach((nm) => {
        const isHovered = hoveredRef.current === nm.nodeId;
        const isActive = activeNodeId === nm.nodeId;
        const inFocus = !focusMode || focusSet.has(nm.nodeId);

        // Smooth scale lerp (hover 1.25x / active 1.5x)
        _scaleVec.set(
          isActive ? 1.5 : isHovered ? 1.25 : 1.0,
          isActive ? 1.5 : isHovered ? 1.25 : 1.0,
          isActive ? 1.5 : isHovered ? 1.25 : 1.0,
        );
        nm.mesh.scale.lerp(_scaleVec, 0.12);

        // Glow pulse
        if (nm.glowMesh) {
          const glowScale = isActive ? 2.4 : isHovered ? 2.0 : inFocus ? 1.6 : 1.2;
          _scaleVec.set(glowScale, glowScale, glowScale);
          nm.glowMesh.scale.lerp(_scaleVec, 0.1);
          const glowMat = nm.glowMesh.material as THREE.MeshBasicMaterial;
          glowMat.opacity = isActive ? 0.45 : isHovered ? 0.3 : inFocus ? 0.15 : 0.03;
        }

        // Focus dimming: non-neighborhood nodes fade to 15% opacity
        const meshMat = nm.mesh.material as THREE.MeshStandardMaterial;
        if (focusMode && !inFocus) {
          meshMat.opacity = 0.15;
          meshMat.transparent = true;
        } else {
          meshMat.opacity = 1;
          meshMat.transparent = false;
        }

        // Subtle continuous rotation for cinematic feel
        nm.mesh.rotation.y = t * 0.3 + nm.mesh.position.x * 0.01;
        nm.mesh.rotation.x = t * 0.2 + nm.mesh.position.y * 0.01;
      });

      // Cluster aura pulse
      clusterAurasRef.current.forEach((aura, i) => {
        const pulse = 1 + Math.sin(t * 0.5 + i) * 0.05;
        aura.scale.set(pulse, pulse, pulse);
      });

      // Render
      if (composerRef.current) {
        composerRef.current.render();
      } else {
        renderer.render(scene, camera);
      }
    };
    animate();

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      composerRef.current?.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [
    theme,
    enableBloom,
    enableStarfield,
    cinemaMode,
    nodes,
    activeNodeId,
    onSelectNode,
    focusMode,
    focusSet,
  ]);

  // ── Build nodes, edges, particles, cluster auras ──
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Cleanup previous
    nodeMeshesRef.current.forEach((nm) => {
      scene.remove(nm.mesh);
      scene.remove(nm.glowMesh);
    });
    nodeMeshesRef.current.clear();
    edgeLinesRef.current.forEach((l) => scene.remove(l));
    edgeLinesRef.current = [];
    if (particleSystemRef.current) {
      scene.remove(particleSystemRef.current);
      particleSystemRef.current = null;
    }
    clusterAurasRef.current.forEach((a) => scene.remove(a));
    clusterAurasRef.current = [];

    const sim = computeLayout();
    simRef.current = sim;

    // Create nodes with geometric shapes + glow meshes
    nodes.forEach((node) => {
      const pos = sim.get(node.id);
      if (!pos) return;
      const color = new THREE.Color(NODE_TYPE_COLORS[node.type] ?? theme.node);
      const r = 0.7 * nodeSize * (1 + Math.min(pos.degree, 5) * 0.1);

      const geo = getGeometry(node.type, r);
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.5,
        roughness: 0.25,
        metalness: 0.35,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, pos.y, pos.z);
      mesh.userData = { nodeId: node.id };
      scene.add(mesh);

      const glowGeo = new THREE.SphereGeometry(r * 1.6, 16, 12);
      const glowMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.15,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.copy(mesh.position);
      scene.add(glow);

      nodeMeshesRef.current.set(node.id, {
        mesh,
        glowMesh: glow,
        nodeId: node.id,
        origScale: 1,
        baseColor: color,
      });
    });

    // Create curved Bézier edges
    edges.forEach((edge) => {
      const src = sim.get(edge.source);
      const tgt = sim.get(edge.target);
      if (!src || !tgt) return;
      const mid = new THREE.Vector3(
        (src.x + tgt.x) / 2 + (Math.random() - 0.5) * 3,
        (src.y + tgt.y) / 2 + (Math.random() - 0.5) * 3,
        (src.z + tgt.z) / 2 + (Math.random() - 0.5) * 3,
      );
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(src.x, src.y, src.z),
        mid,
        new THREE.Vector3(tgt.x, tgt.y, tgt.z),
      );
      const points = curve.getPoints(40);
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(theme.edge),
        transparent: true,
        opacity: edgeOpacity * 0.4,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      edgeLinesRef.current.push(line);
    });

    // Particle system along edges (color-interpolated flow)
    if (enableParticles && edges.length > 0) {
      const particlesPerEdge = 15;
      const total = edges.length * particlesPerEdge;
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(total * 3);
      const colors = new Float32Array(total * 3);

      edges.forEach((edge, ei) => {
        const src = sim.get(edge.source);
        const tgt = sim.get(edge.target);
        if (!src || !tgt) return;
        const srcNode = nodes.find((n) => n.id === edge.source);
        const tgtNode = nodes.find((n) => n.id === edge.target);
        const c1 = new THREE.Color(NODE_TYPE_COLORS[srcNode?.type ?? 'Project'] ?? theme.node);
        const c2 = new THREE.Color(NODE_TYPE_COLORS[tgtNode?.type ?? 'Project'] ?? theme.node);
        const mid = new THREE.Vector3(
          (src.x + tgt.x) / 2,
          (src.y + tgt.y) / 2,
          (src.z + tgt.z) / 2,
        );

        for (let i = 0; i < particlesPerEdge; i++) {
          const idx = (ei * particlesPerEdge + i) * 3;
          const t = i / particlesPerEdge;
          const x = (1 - t) * (1 - t) * src.x + 2 * (1 - t) * t * mid.x + t * t * tgt.x;
          const y = (1 - t) * (1 - t) * src.y + 2 * (1 - t) * t * mid.y + t * t * tgt.y;
          const z = (1 - t) * (1 - t) * src.z + 2 * (1 - t) * t * mid.z + t * t * tgt.z;
          positions[idx] = x;
          positions[idx + 1] = y;
          positions[idx + 2] = z;
          const mixed = c1.clone().lerp(c2, t);
          colors[idx] = mixed.r;
          colors[idx + 1] = mixed.g;
          colors[idx + 2] = mixed.b;
        }
      });

      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.PointsMaterial({
        size: 0.25,
        vertexColors: true,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const particles = new THREE.Points(geo, mat);
      scene.add(particles);
      particleSystemRef.current = particles;
    }

    // Cluster auras: BackSide spheres around same-type node groups
    if (enableClusterAuras) {
      const clusters = new Map<string, SimNode[]>();
      sim.forEach((n) => {
        if (!clusters.has(n.cluster)) clusters.set(n.cluster, []);
        clusters.get(n.cluster)!.push(n);
      });
      clusters.forEach((clusterNodes, type) => {
        if (clusterNodes.length < 2) return;
        const cx = clusterNodes.reduce((s, n) => s + n.x, 0) / clusterNodes.length;
        const cy = clusterNodes.reduce((s, n) => s + n.y, 0) / clusterNodes.length;
        const cz = clusterNodes.reduce((s, n) => s + n.z, 0) / clusterNodes.length;
        const maxDist = Math.max(
          ...clusterNodes.map((n) =>
            Math.sqrt((n.x - cx) ** 2 + (n.y - cy) ** 2 + (n.z - cz) ** 2),
          ),
        );
        const color = new THREE.Color(NODE_TYPE_COLORS[type] ?? theme.node);
        const geo = new THREE.SphereGeometry(maxDist + 3, 24, 16);
        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.04,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.BackSide,
        });
        const aura = new THREE.Mesh(geo, mat);
        aura.position.set(cx, cy, cz);
        scene.add(aura);
        clusterAurasRef.current.push(aura);
      });
    }
  }, [
    nodes,
    edges,
    theme,
    nodeSize,
    edgeOpacity,
    enableParticles,
    enableClusterAuras,
    computeLayout,
  ]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {/* Hover tooltip — fixed layer, backdrop-blur only on this fixed element */}
      {hoveredNode && !cinemaMode && (
        <div
          className="pointer-events-none z-50 px-3 py-2 rounded-lg bg-zinc-900/95 border border-zinc-700 shadow-xl backdrop-blur-sm"
          style={{
            left: hoveredNode.x + 12,
            top: hoveredNode.y - 12,
            transform: 'translateY(-100%)',
          }}
        >
          <div className="flex items-center gap-2 mb-1">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: NODE_TYPE_COLORS[hoveredNode.type] ?? theme.node }}
            />
            <span className="text-[10px] font-mono uppercase text-zinc-400">
              {hoveredNode.type}
            </span>
          </div>
          <div className="text-sm font-semibold text-white">{hoveredNode.label}</div>
          <div className="text-[10px] text-zinc-400 mt-1">Click to inspect</div>
        </div>
      )}

      {/* Stats overlay */}
      {!cinemaMode && (
        <div
          className="absolute bottom-4 left-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-black/55 backdrop-blur-md border border-white/10 text-[10px] font-mono text-zinc-300"
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: theme.accent }}
          />
          {nodes.length} nodes · {edges.length} edges · 3D Force
        </div>
      )}
    </div>
  );
}
