import { createContext } from 'svelte';

export const [getBounds, setBounds] = createContext<{
  width: number;
  height: number;
}>();
