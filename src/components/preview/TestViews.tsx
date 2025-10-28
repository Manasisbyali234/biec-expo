import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Stage, Layer, Rect } from 'react-konva';

export const Test2D: React.FC = () => {
  return (
    <div className="w-full h-full bg-gray-100">
      <Stage width={800} height={600}>
        <Layer>
          <Rect x={50} y={50} width={100} height={80} fill="red" stroke="black" strokeWidth={2} />
          <Rect x={200} y={50} width={100} height={80} fill="green" stroke="black" strokeWidth={2} />
          <Rect x={350} y={50} width={100} height={80} fill="blue" stroke="black" strokeWidth={2} />
        </Layer>
      </Stage>
    </div>
  );
};

export const Test3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0f0f0);

    const camera = new THREE.PerspectiveCamera(75, 800 / 600, 0.1, 1000);
    camera.position.set(0, 100, 200);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(800, 600);
    containerRef.current.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);

    // Add light
    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(50, 50, 50);
    scene.add(light);
    scene.add(new THREE.AmbientLight(0x404040, 0.5));

    // Add boxes
    for (let i = 0; i < 3; i++) {
      const geometry = new THREE.BoxGeometry(40, 30, 40);
      const material = new THREE.MeshLambertMaterial({ color: [0xff0000, 0x00ff00, 0x0000ff][i] });
      const cube = new THREE.Mesh(geometry, material);
      cube.position.set((i - 1) * 80, 15, 0);
      scene.add(cube);
    }

    const animate = () => {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      if (containerRef.current) {
        containerRef.current.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  return <div ref={containerRef} className="w-full h-full" />;
};