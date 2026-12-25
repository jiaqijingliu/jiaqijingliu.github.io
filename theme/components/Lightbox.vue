<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";

const props = defineProps<{
  images: { src: string; preview?: string; alt: string }[];
  index: number;
}>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const stage = ref<HTMLDivElement>();
const picture = ref<HTMLImageElement>();
const current = ref(props.index);
const image = computed(() => props.images[current.value]!);
const failed = ref(false);
const scale = ref(1);
const x = ref(0);
const y = ref(0);
const maxScale = 5;

function pan(left: number, top: number) {
  if (!picture.value || !stage.value) return;
  const limitX = Math.max(0, (picture.value.offsetWidth * scale.value - stage.value.clientWidth) / 2);
  const limitY = Math.max(0, (picture.value.offsetHeight * scale.value - stage.value.clientHeight) / 2);
  x.value = Math.max(-limitX, Math.min(limitX, left));
  y.value = Math.max(-limitY, Math.min(limitY, top));
}

// 保持手指或鼠标指向的点不动。工具栏和键盘默认以视口中心缩放。
function zoom(size: number, centerX = 0, centerY = 0) {
  const next = Math.max(1, Math.min(maxScale, size));
  const ratio = next / scale.value;
  scale.value = next;
  pan(centerX + (x.value - centerX) * ratio, centerY + (y.value - centerY) * ratio);
}

function zoomAt(size: number, clientX: number, clientY: number) {
  const rect = stage.value!.getBoundingClientRect();
  zoom(size, clientX - rect.left - rect.width / 2, clientY - rect.top - rect.height / 2);
}

function move(step: number) {
  if (props.images.length < 2) return;
  current.value = (current.value + step + props.images.length) % props.images.length;
  failed.value = false;
  zoom(1);
}

function onKey(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  switch (event.key) {
    case "ArrowLeft": move(-1); break;
    case "ArrowRight": move(1); break;
    case "+":
    case "=": zoom(scale.value + 0.5); break;
    case "-": zoom(scale.value - 0.5); break;
    case "0": zoom(1); break;
    default: return;
  }
  event.preventDefault();
}

function onWheel(event: WheelEvent) {
  if (event.ctrlKey || !event.deltaY) return;
  event.preventDefault();
  zoomAt(scale.value - Math.sign(event.deltaY) * 0.25, event.clientX, event.clientY);
}

const pointers = new Map<number, PointerEvent>();
let start: PointerEvent | undefined;
function pointerDown(event: PointerEvent) {
  if (event.button !== 0 || pointers.size >= 2) return;
  stage.value?.setPointerCapture(event.pointerId);
  start = pointers.size ? undefined : event;
  pointers.set(event.pointerId, event);
}

function pointerMove(event: PointerEvent) {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  pointers.set(event.pointerId, event);
  if (pointers.size === 1) {
    if (scale.value > 1) pan(x.value + event.clientX - previous.clientX, y.value + event.clientY - previous.clientY);
    return;
  }
  const other = Array.from(pointers.values()).find(p => p !== event)!;
  const distance = (p: PointerEvent) => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
  const size = scale.value * distance(event) / Math.max(1, distance(previous));
  zoomAt(size, (other.clientX + event.clientX) / 2, (other.clientY + event.clientY) / 2);
}

function pointerEnd(event: PointerEvent) {
  if (!pointers.delete(event.pointerId) || !start || event.type !== "pointerup") return;
  const dx = event.clientX - start.clientX;
  const dy = event.clientY - start.clientY;
  if (scale.value === 1 && Math.abs(dx) > Math.max(44, Math.abs(dy))) {
    move(dx < 0 ? 1 : -1);
  } else if (Math.hypot(dx, dy) < 6) {
    if (start.target === stage.value) dialog.value?.close();
    else zoomAt(scale.value > 1 ? 1 : 2, event.clientX, event.clientY);
  }
}

function onError() {
  const preview = image.value.preview;
  if (picture.value && preview && picture.value.src !== preview) picture.value.src = preview;
  else failed.value = true;
}

const fit = () => zoom(1);
onMounted(() => {
  dialog.value?.showModal();
  window.addEventListener("resize", fit);
});
onUnmounted(() => window.removeEventListener("resize", fit));
</script>

<template>
  <dialog ref="dialog" class="lightbox" aria-label="图片预览" @close="emit('close')" @keydown="onKey">
    <div class="lightbox__header">
      <div class="lightbox__caption" aria-live="polite">
        <span>{{ current + 1 }} / {{ images.length }}</span>
        <span>{{ image.alt }}</span>
      </div>
      <a :href="image.src" target="_blank" rel="noopener">原图 ↗</a>
      <button type="button" aria-label="关闭" title="关闭 (Esc)" autofocus @click="dialog?.close()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6" /></svg>
      </button>
    </div>
    <div ref="stage" class="lightbox__stage" @wheel="onWheel"
      @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerEnd" @pointercancel="pointerEnd">
      <p v-if="failed" role="alert">图片加载失败</p>
      <img v-else :key="current" ref="picture" :src="image.src" :alt="image.alt" draggable="false"
        :style="{ transform: `translate(${x}px,${y}px) scale(${scale})`, cursor: scale > 1 ? 'grab' : 'zoom-in' }"
        @error="onError">
    </div>
    <div class="lightbox__controls">
      <button v-if="images.length > 1" type="button" aria-label="上一张" title="上一张 (←)" @click="move(-1)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg>
      </button>
      <button type="button" aria-label="缩小" title="缩小 (-)" :disabled="scale <= 1" @click="zoom(scale - 0.5)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
      </button>
      <button type="button" aria-label="还原大小" title="还原大小 (0)" @click="fit">{{ Math.round(scale * 100) }}%</button>
      <button type="button" aria-label="放大" title="放大 (+)" :disabled="scale >= maxScale" @click="zoom(scale + 0.5)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
      </button>
      <button v-if="images.length > 1" type="button" aria-label="下一张" title="下一张 (→)" @click="move(1)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
      </button>
    </div>
  </dialog>
</template>
