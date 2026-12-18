import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { useMode, useRun } from '../game/store';
import { HubWorld } from './HubWorld';
import { LavaWorld } from './LavaWorld';
import { MeteorWorld } from './MeteorWorld';
import { ObbyWorld } from './ObbyWorld';
import { Showcase } from './Showcase';
import { SurvivalWorld } from './SurvivalWorld';
import { LaserWorld } from './LaserWorld';
import { ColorWorld } from './ColorWorld';
import { touch } from '../game/touch';

export function GameCanvas({ onReady }: { onReady: () => void }) {
  const mode = useMode();
  const run = useRun();
  const [sharp] = useState(() => window.innerWidth >= 800);
  return (
    <Canvas
      className="game-canvas"
      dpr={[1, 1.5]}
      camera={{ fov: 58, near: 0.1, far: 240, position: [4.2, 3.4, 7.2] }}
      gl={{ antialias: sharp, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }}
      onCreated={({ gl, camera }) => {
        touch.canvas = gl.domElement;
        touch.camera = camera;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.12;
        onReady();
      }}
    >
      {mode === 'start' && <Showcase key={`show-${run}`} />}
      {mode === 'hub' && <HubWorld key={`hub-${run}`} />}
      {mode === 'survival' && <SurvivalWorld key={`sur-${run}`} />}
      {mode === 'lava' && <LavaWorld key={`lava-${run}`} />}
      {mode === 'obby' && <ObbyWorld key={`obby-${run}`} />}
      {mode === 'meteor' && <MeteorWorld key={`met-${run}`} />}
      {mode === 'laser' && <LaserWorld key={`laser-${run}`} />}
      {mode === 'color' && <ColorWorld key={`color-${run}`} />}
    </Canvas>
  );
}
