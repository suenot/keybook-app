/* @refresh reload */
import { render } from 'solid-js/web';
import './generated/theme.css';
import './styles.css';
import App from './App';
import { initLang } from './i18n';

const mq = window.matchMedia('(prefers-color-scheme: dark)');
const applyMode = () => document.documentElement.setAttribute('data-mode', mq.matches ? 'dark' : 'light');
applyMode();
mq.addEventListener('change', applyMode);

// the saved language is loaded first, so the window never shows English for a moment
void initLang().then(() => render(() => <App />, document.getElementById('root')!));
