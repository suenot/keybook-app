/* @refresh reload */
import { render } from 'solid-js/web';
import './generated/theme.css';
import './styles.css';
import App from './App';

const mq = window.matchMedia('(prefers-color-scheme: dark)');
const applyMode = () => document.documentElement.setAttribute('data-mode', mq.matches ? 'dark' : 'light');
applyMode();
mq.addEventListener('change', applyMode);

render(() => <App />, document.getElementById('root')!);
