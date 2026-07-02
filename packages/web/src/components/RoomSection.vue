<script setup lang="ts">
import type { Device } from '@dashboard/shared';
import DeviceCard from './DeviceCard.vue';

defineProps<{
  title: string;
  devices: Device[];
}>();
</script>

<template>
  <section class="room">
    <h2 class="eyebrow">{{ title }}</h2>
    <div class="grid">
      <DeviceCard v-for="device in devices" :key="device.id" :device="device" />
    </div>
  </section>
</template>

<style scoped>
.room {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 12px;
  align-items: start;
}

@media (max-width: 420px) {
  .grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
