import { useState } from 'react';
import ManagementMode from './modes/ManagementMode';
import WatchMode from './modes/WatchMode';

function readInitialMode(): 'watch' | 'management' {
  return new URLSearchParams(window.location.search).get('mode') === 'management'
    ? 'management'
    : 'watch';
}

export default function App() {
  const [mode] = useState<'watch' | 'management'>(readInitialMode);
  return mode === 'management' ? <ManagementMode /> : <WatchMode />;
}
