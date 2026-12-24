/**
 * Reusable Playwright gameplay choreography helpers for Oddbit capture scenarios.
 */

export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForReady(page, timeoutMs = 45000) {
  await page.waitForFunction(
    () => Boolean(window.__ODDBIT_DEV__ && window.__ODDBIT_DEV__.isReady()),
    null,
    { timeout: timeoutMs }
  );
}

export async function enterGame(page) {
  const usedBridge = await page.evaluate(() => {
    const dev = window.__ODDBIT_DEV__;
    if (!dev) return false;
    dev.enterPlaying();
    return true;
  });
  if (!usedBridge) {
    const playBtn = page.getByRole('button', { name: /play|begin|start/i }).first();
    if (await playBtn.isVisible().catch(() => false)) {
      await playBtn.click();
    }
  }
  await wait(600);
  const vp = page.viewportSize() ?? { width: 1280, height: 720 };
  await page.mouse.click(Math.round(vp.width / 2), Math.round(vp.height / 2)).catch(() => {});
  await wait(150);
}

export async function walk(page, keys, durationMs) {
  const keyList = Array.isArray(keys) ? keys : [keys];
  for (const key of keyList) {
    await page.keyboard.down(key);
  }
  try {
    await wait(durationMs);
  } finally {
    for (let i = keyList.length - 1; i >= 0; i--) {
      await page.keyboard.up(keyList[i]);
    }
  }
}

export async function panCamera(page, startYaw, endYaw, pitch, durationMs) {
  const steps = Math.max(1, Math.round((durationMs / 1000) * 30));
  const stepMs = durationMs / steps;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const eased = t * t * (3 - 2 * t);
    const yaw = startYaw + (endYaw - startYaw) * eased;
    await page.evaluate(
      ({ y, p }) => window.__ODDBIT_DEV__?.setCamera(y, p),
      { y: yaw, p: pitch }
    );
    if (i < steps) await wait(stepMs);
  }
}

export async function jetpackFly(page, durationMs, moveForward = true) {
  await page.keyboard.down('Space');
  await wait(180);
  await page.keyboard.up('Space');
  await wait(80);

  if (moveForward) await page.keyboard.down('KeyW');
  await page.keyboard.down('Space');
  try {
    await wait(durationMs);
  } finally {
    await page.keyboard.up('Space');
    if (moveForward) await page.keyboard.up('KeyW');
  }
}

export async function fireShots(page, count = 3, intervalMs = 240) {
  await page.evaluate(() => window.__ODDBIT_DEV__?.setWeapon('gun'));
  const vp = page.viewportSize() ?? { width: 1280, height: 720 };
  const cx = Math.round(vp.width / 2);
  const cy = Math.round(vp.height / 2);
  for (let i = 0; i < count; i++) {
    await page.mouse.down({ button: 'left', x: cx, y: cy });
    await wait(70);
    await page.mouse.up({ button: 'left' });
    if (i < count - 1) await wait(Math.max(0, intervalMs - 70));
  }
}

export async function aimAndShootTarget(page, targetPos, shots = 3) {
  await page.evaluate(
    ({ x, y, z }) => window.__ODDBIT_DEV__?.lookAt(x, y, z),
    targetPos
  );
  await wait(140);
  await fireShots(page, shots, 220);
}

export async function swordCombo(page) {
  await page.evaluate(() => window.__ODDBIT_DEV__?.setWeapon('sword'));
  const vp = page.viewportSize() ?? { width: 1280, height: 720 };
  const cx = Math.round(vp.width / 2);
  const cy = Math.round(vp.height / 2);
  for (let i = 0; i < 3; i++) {
    await page.mouse.click(cx, cy, { button: 'left' });
    await wait(320);
  }
}

export async function pressKey(page, code, holdMs = 120) {
  await page.keyboard.down(code);
  try {
    await wait(holdMs);
  } finally {
    await page.keyboard.up(code);
  }
}

export async function teleport(page, x, z, yaw, yOffset = 0.05) {
  await page.evaluate(
    (args) => window.__ODDBIT_DEV__?.teleport(args.x, args.z, args.yaw, args.yOffset),
    { x, z, yaw, yOffset }
  );
}

export async function setTimeOfDay(page, hour) {
  await page.evaluate((h) => window.__ODDBIT_DEV__?.setTimeOfDay(h), hour);
}

export async function getLandmarks(page) {
  return page.evaluate(() => window.__ODDBIT_DEV__?.getLandmarks() ?? []);
}

export async function getTargets(page) {
  return page.evaluate(() => window.__ODDBIT_DEV__?.getTargets() ?? []);
}

export function findLandmark(landmarks, key, fallback) {
  const lower = String(key).toLowerCase();
  const match = landmarks.find(
    (lm) => lm.id.toLowerCase() === lower || lm.name.toLowerCase().includes(lower)
  );
  return match ?? fallback;
}
