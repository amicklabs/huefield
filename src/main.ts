import './style.css';
import { App, installShapeDefs } from './ui/app';
import { SHAPE_PATHS } from './ui/symbols';

installShapeDefs(SHAPE_PATHS);
const app = new App();
// Exposed for the screenshot script and for poking at the prototype from devtools.
(window as unknown as { huefield: App }).huefield = app;
void app.start();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service worker failed', e));
  });
}
