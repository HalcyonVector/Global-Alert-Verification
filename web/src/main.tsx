import { createRoot } from 'react-dom/client';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import './themes/ejiri/ejiri.css';
import '@fontsource-variable/alegreya/wght.css';
import './styles.css';
import { App } from './App';

const data = JSON.parse(document.getElementById('data')!.textContent!);
createRoot(document.getElementById('root')!).render(<App data={data} />);
