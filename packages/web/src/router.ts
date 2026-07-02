import { createRouter, createWebHistory } from 'vue-router';
import DashboardView from './views/DashboardView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'dashboard', component: DashboardView },
    {
      path: '/settings',
      name: 'settings',
      // Lazy: settings isn't needed for the daily open-and-toggle path.
      component: () => import('./views/SettingsView.vue'),
    },
  ],
});
