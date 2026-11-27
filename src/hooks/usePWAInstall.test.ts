import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { detectIOSDevice, detectStandaloneDisplay } from './usePWAInstall';

test('detectIOSDevice identifies iPhone/iPad/iPod user agents and ignores Android/Desktop', () => {
  assert.equal(detectIOSDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), true);
  assert.equal(detectIOSDevice('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), true);
  assert.equal(detectIOSDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0.0.0 Mobile'), false);
  assert.equal(detectIOSDevice('Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0.0.0'), false);
});

test('detectStandaloneDisplay safely returns false outside browser window', () => {
  assert.equal(detectStandaloneDisplay(), false);
});

test('required PWA icon assets exist with exact compliant PNG dimensions', () => {
  const expected: Array<[string, number, number]> = [
    ['public/pwa-192x192.png', 192, 192],
    ['public/pwa-512x512.png', 512, 512],
    ['public/pwa-maskable-512x512.png', 512, 512],
    ['public/apple-touch-icon.png', 180, 180],
  ];

  for (const [relPath, expW, expH] of expected) {
    const absPath = path.resolve(process.cwd(), relPath);
    assert.equal(fs.existsSync(absPath), true, `${relPath} must exist`);
    const buf = fs.readFileSync(absPath);
    // PNG magic header: 89 50 4E 47 0D 0A 1A 0A
    assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${relPath} must be valid PNG`);
    assert.equal(buf.readUInt32BE(16), expW, `${relPath} width must be ${expW}`);
    assert.equal(buf.readUInt32BE(20), expH, `${relPath} height must be ${expH}`);
  }

  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/icon.svg')), true);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/offline.html')), true);
  const offlineHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/offline.html'), 'utf8');
  assert.ok(offlineHtml.includes('KYROS'), 'offline.html should brand KYROS');
});
