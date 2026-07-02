import { ref } from 'vue';
import { defineStore } from 'pinia';

export interface Toast {
  id: number;
  text: string;
  kind: 'error' | 'info';
}

let nextId = 1;

export const useToastsStore = defineStore('toasts', () => {
  const toasts = ref<Toast[]>([]);

  function push(text: string, kind: Toast['kind']): void {
    const toast: Toast = { id: nextId++, text, kind };
    toasts.value.push(toast);
    setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== toast.id);
    }, 4000);
  }

  return {
    toasts,
    error: (text: string) => push(text, 'error'),
    info: (text: string) => push(text, 'info'),
  };
});
