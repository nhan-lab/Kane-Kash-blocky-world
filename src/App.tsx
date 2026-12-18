import { useState } from 'react';
import { GameCanvas } from './scene/GameCanvas';
import { useMode } from './game/store';
import { Interface } from './ui/Interface';

export function App() {
  const [ready, setReady] = useState(false);
  const mode = useMode();
  return (
    <div className={`app mode-${mode}`} data-app="kane-kash" data-ready={ready ? 'yes' : 'no'} data-mode={mode}>
      <GameCanvas onReady={() => setReady(true)} />
      <Interface />
    </div>
  );
}
