import test from 'node:test';
import assert from 'node:assert/strict';
import { fromFile, MAX_IMPORT_BYTES, VideoSizeError } from '../media.js';

const MB = 1024 * 1024;
const block = new Blob([new Uint8Array(MB)]);
function recording(mb, extra = 0) {
  return new File([...Array(mb).fill(block), new Uint8Array(extra)], 'clip.mp4', { type: 'video/mp4' });
}

test('33 MB and exactly 100 MB pass without copying', () => {
  for (const file of [recording(33), recording(100)]) {
    const source = fromFile(file);
    assert.equal(source.kind, 'video');
    assert.equal(source.blob, file);
  }
});

test('an overstated size does not discard a 33 MB video', () => {
  const file = recording(33);
  Object.defineProperty(file, 'size', { value: 150 * MB });
  const { blob } = fromFile(file);
  assert.equal(blob.size, 33 * MB);
  assert.equal(blob.type, file.type);
  assert.equal(blob.name, file.name);
});

test('even one byte over the limit triggers retry without truncation', () => {
  assert.throws(() => fromFile(recording(100, 1)), VideoSizeError);
  assert.throws(() => fromFile({ name: 'photo.png', type: 'image/png', size: MAX_IMPORT_BYTES + 1 }), /100 MB/);
});
