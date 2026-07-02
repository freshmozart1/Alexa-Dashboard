<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Device } from '@dashboard/shared';
import { useDevicesStore } from '../stores/devices';
import BrightnessSlider from './BrightnessSlider.vue';
import ColorControls from './ColorControls.vue';
import PowerToggle from './PowerToggle.vue';

const props = defineProps<{ device: Device }>();
const devices = useDevicesStore();

const expanded = ref(false);
const expandable = computed(
  () => !!(props.device.capabilities.color || props.device.capabilities.colorTemp),
);

const statusText = computed(() => {
  const d = props.device;
  if (!d.online) return 'Offline';
  if (!d.state.on) return 'Off';
  return d.capabilities.brightness && d.state.brightness != null
    ? `On · ${d.state.brightness}%`
    : 'On';
});
</script>

<template>
  <article
    class="card glass"
    :class="{ on: device.state.on && device.online, offline: !device.online }"
  >
    <header class="row">
      <span class="icon" aria-hidden="true">
        <svg v-if="device.type === 'light'" viewBox="0 0 24 24" width="26" height="26">
          <path
            fill="currentColor"
            d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.4 1 2.3h6c0-.9.4-1.8 1-2.3A7 7 0 0 0 12 2Zm-2.5 16.5h5V20a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-1.5Z"
          />
        </svg>
        <svg v-else viewBox="0 0 24 24" width="26" height="26">
          <path
            fill="currentColor"
            d="M9 3a1 1 0 0 1 1 1v3h4V4a1 1 0 1 1 2 0v3h1a2 2 0 0 1 2 2v2a5 5 0 0 1-4 4.9V19a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-3.1A5 5 0 0 1 5 11V9a2 2 0 0 1 2-2h1V4a1 1 0 0 1 1-1Z"
          />
        </svg>
      </span>
      <PowerToggle
        :model-value="device.state.on"
        :disabled="!device.online"
        @toggle="(on) => devices.setPower(device.id, on)"
      />
    </header>

    <component
      :is="expandable ? 'button' : 'div'"
      class="body"
      @click="expandable && (expanded = !expanded)"
    >
      <h3 class="name">{{ device.name }}</h3>
      <p class="status">
        {{ statusText }}
        <svg
          v-if="expandable"
          class="chev"
          :class="{ open: expanded }"
          viewBox="0 0 16 16"
          width="12"
          height="12"
          aria-hidden="true"
        >
          <path fill="currentColor" d="M4.5 6l3.5 3.5L11.5 6l1 1-4.5 4.5L3.5 7z" />
        </svg>
      </p>
    </component>

    <BrightnessSlider
      v-if="device.capabilities.brightness"
      :value="device.state.brightness ?? 100"
      :disabled="!device.online"
      @set="(b) => devices.setBrightness(device.id, b)"
    />

    <ColorControls
      v-if="expanded"
      :capabilities="device.capabilities"
      :state="device.state"
      :disabled="!device.online"
      @color="(h, s) => devices.setColor(device.id, h, s)"
      @color-temp="(k) => devices.setColorTemp(device.id, k)"
    />
  </article>
</template>

<style scoped>
.card {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: box-shadow 0.3s ease;
}

/* A lit device glows like a lit lamp. */
.card.on {
  box-shadow:
    var(--shadow),
    0 0 24px var(--glow);
}

.card.on .icon {
  color: var(--accent-deep);
  filter: drop-shadow(0 0 6px var(--glow));
}

.card.offline {
  opacity: 0.65;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.icon {
  color: var(--muted);
  display: inline-flex;
}

.body {
  display: block;
  text-align: left;
  width: 100%;
}

.name {
  font-size: 0.95rem;
  font-weight: 650;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.status {
  font-size: 0.8rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.chev {
  transition: transform 0.2s ease;
}

.chev.open {
  transform: rotate(180deg);
}
</style>
