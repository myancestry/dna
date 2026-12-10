import { mount } from 'svelte';
import type { Engine } from '../features/analysis/engine';
import App from './App.svelte';
import '../styles/main.scss';

export function start(engine?: Engine) {
  const target = document.getElementById('app');
  if (!target) {
    throw Error('Missing application container');
  }
  target.replaceChildren();
  return mount(App, { target, props: { engine } });
}
