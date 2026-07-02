import { computed, ref, watchEffect } from 'vue';
import { defineStore } from 'pinia';

export type ThemeChoice = 'auto' | 'light' | 'dark';

const media = matchMedia('(prefers-color-scheme: dark)');

export const useUiStore = defineStore('ui', () => {
  const theme = ref<ThemeChoice>((localStorage.getItem('theme') as ThemeChoice) || 'auto');
  const systemDark = ref(media.matches);
  media.addEventListener('change', (e) => (systemDark.value = e.matches));

  const resolvedDark = computed(
    () => theme.value === 'dark' || (theme.value === 'auto' && systemDark.value),
  );

  watchEffect(() => {
    document.documentElement.dataset.theme = resolvedDark.value ? 'dark' : 'light';
  });

  function cycleTheme(): void {
    const order: ThemeChoice[] = ['auto', 'light', 'dark'];
    theme.value = order[(order.indexOf(theme.value) + 1) % order.length] ?? 'auto';
    localStorage.setItem('theme', theme.value);
  }

  return { theme, resolvedDark, cycleTheme };
});
