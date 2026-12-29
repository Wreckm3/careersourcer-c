import test from 'node:test';
import assert from 'node:assert/strict';
import { planAtlasVideoSamples, readAtlasVisual } from '../src/lib/atlas/visualExtract.ts';
import { atlasVisionInput, validateAtlasVisual, ATLAS_VISION_MAX_DATA_URL, ATLAS_VISION_MAX_DIMENSION, ATLAS_VISION_REQUEST_BYTES } from '../supabase/functions/_shared/atlas/vision.ts';
import { readFileSync } from 'node:fs';

const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAwAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD2qiiiqPECiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA//2Q==';

test('duration-adaptive sampling preserves short clips and caps longer ones at eight', () => {
  for (const [duration, count] of [[1, 4], [5, 4], [15, 4], [15.01, 6], [60, 6], [60.01, 8], [300, 8]]) {
    const plan = planAtlasVideoSamples(duration);
    assert.equal(plan.timesSeconds.length, count);
    assert.equal(plan.columns, 2);
    assert.equal(plan.height, count / 2 * plan.tileHeight);
    assert.ok(plan.width <= ATLAS_VISION_MAX_DIMENSION && plan.height <= ATLAS_VISION_MAX_DIMENSION);
    assert.ok(plan.imageHeight < plan.tileHeight);
    assert.ok(plan.timesSeconds.every((t, i) => t > 0 && t < duration && (i === 0 || t > plan.timesSeconds[i - 1])));
    if (count > 4) assert.ok(plan.timesSeconds.at(-1)! >= 0.94 * duration);
  }
  assert.deepEqual(planAtlasVideoSamples(5).timesSeconds, [0.5, 1.75, 3, 4.25]);
  for (const duration of [NaN, Infinity, 0, 0.99, 300.01]) assert.throws(() => planAtlasVideoSamples(duration));
});

test('server accepts only 4, 6 or 8 strictly increasing valid timestamps; remains one bounded image', () => {
  for (let count = 0; count <= 10; count++) {
    const timestampsMs = Array.from({ length: count }, (_, i) => i * 20000);
    const ref = { kind: 'video', dataUrl: jpeg, timestampsMs };
    assert.equal(validateAtlasVisual(ref), [4, 6, 8].includes(count));
    if (validateAtlasVisual(ref)) {
      const input = atlasVisionInput([{ role: 'user', content: 'Describe the visible steps.' }], ref);
      const parts = input[0].content;
      assert.ok(Array.isArray(parts));
      assert.equal(parts.filter(p => p.type === 'input_image').length, 1);
      assert.match(JSON.stringify(parts[0]), new RegExp(count + ' user-selected video frames'));
      assert.match(JSON.stringify(parts[0]), /No audio or footage between frames/);
      assert.equal(validateAtlasVisual({ ...ref, timestampsMs: timestampsMs.map(() => 1) }), false);
      assert.equal(validateAtlasVisual({ ...ref, timestampsMs: [...timestampsMs.slice(0, -1), 300001] }), false);
      assert.equal(validateAtlasVisual({ ...ref, dataUrl: jpeg + 'A'.repeat(ATLAS_VISION_MAX_DATA_URL) }), false);
    }
  }
  assert.equal(ATLAS_VISION_MAX_DATA_URL, 240000);
  assert.equal(ATLAS_VISION_REQUEST_BYTES, 512000);
});

test('local decoder draws all planned stills into one sheet and releases resources', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  try {
    for (const [duration, count] of [[5, 4], [30, 6], [120, 8]]) {
      const labels: string[] = [];
      const draws: number[][] = [];
      const frames: number[] = [];
      let removed = false;
      let paused = false;
      let loaded = false;
      const video = Object.assign(new EventTarget(), {
        style: {}, duration, videoWidth: 1920, videoHeight: 1080,
        readyState: 2, seeking: false, currentTime: 0, src: '',
        setAttribute() {}, load() { loaded = true; },
        pause() { paused = true; }, removeAttribute() {}, remove() { removed = true; },
      });
      const ctx = {
        fillStyle: '', font: '', fillRect() {},
        drawImage(frame: typeof video, ...coords: number[]) { frames.push(frame.currentTime); draws.push(coords); },
        fillText(label: string) { labels.push(label); },
      };
      const canvas = { width: 0, height: 0, getContext: () => ctx, toDataURL: () => jpeg };
      Object.defineProperty(globalThis, 'document', { configurable: true, value: {
        createElement: (kind: string) => kind === 'video' ? video : canvas,
        body: { appendChild() {} },
      } });
      const file = new File([new Uint8Array([1])], 'clip.mp4', { type: 'video/mp4' });
      const ref = await readAtlasVisual(file);
      assert.ok(validateAtlasVisual(ref));
      assert.equal(ref.timestampsMs.length, count);
      assert.equal(draws.length, count);
      assert.deepEqual(frames.map(t => Math.round(t * 1000)), ref.timestampsMs);
      assert.equal(labels.length, count);
      assert.match(labels.at(-1)!, new RegExp('Frame ' + count + ' '));
      const plan = planAtlasVideoSamples(duration);
      for (const [i, [x, y, w, h]] of draws.entries()) {
        const left = i % plan.columns * plan.tileWidth;
        const top = Math.floor(i / plan.columns) * plan.tileHeight;
        assert.ok(x >= left && x + w <= left + plan.tileWidth + 0.0001);
        assert.ok(y >= top && y + h <= top + plan.imageHeight + 0.0001);
      }
      assert.ok(loaded && removed && paused);
      assert.equal(canvas.width, 0);
      assert.equal(canvas.height, 0);
    }
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'document', descriptor);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});

test('composer shows actual sample count, preserves the link and access checks', () => {
  const source = readFileSync('src/components/atlas/AtlasConversation.tsx', 'utf8');
  assert.match(source, /4–8 timestamped visual samples/);
  assert.match(source, /visual\.timestampsMs\.length\} sampled stills/);
  assert.match(source, /directVideoMismatch\) return/);
  assert.match(source, /visionEnabled \? visual : undefined/);
});

test('focus interval uses eight source-relative frames and cannot overflow the actual clip', async () => {
  const {focusSamples} = await import('../src/lib/atlas/visualExtract.ts');
  const plan = focusSamples(180,150,60);
  assert.equal(plan.timesSeconds.length,8);
  assert.ok(plan.timesSeconds.every(time=>time>150 && time<180));
  for (const [start,length] of [[-1,2],[179.5,1],[180,2],[2,121],[0,0]]) {
    assert.throws(()=>focusSamples(180,start,length));
  }
});
