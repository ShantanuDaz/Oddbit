/**
 * Solterra (`00_home_planet`) gameplay capture scenarios.
 */

export const planetId = '00_home_planet';
export const defaultScenario = 'tour';

function resolvePois(landmarks, findLandmark) {
  return {
    promenade: findLandmark(landmarks, 'lm-promenade', { x: 0, y: 1.2, z: 0 }),
    launchpad: findLandmark(landmarks, 'lm-ship', { x: -24, y: 0.9, z: 68 }),
    home: findLandmark(landmarks, 'lm-home', { x: -42, y: 1.2, z: 28 }),
    market: findLandmark(landmarks, 'lm-market', { x: 34, y: 1.2, z: 38 }),
    city: findLandmark(landmarks, 'lm-city', { x: 46, y: 1.2, z: 42 }),
    funHouse: findLandmark(landmarks, 'lm-funhouse', { x: 46, y: 1.2, z: 73 }),
    beach: findLandmark(landmarks, 'lm-beach', { x: -96, y: 1.0, z: 32 }),
    hunting: findLandmark(landmarks, 'lm-gear-yard', { x: 96, y: 3.5, z: -64 }),
    relics: findLandmark(landmarks, 'lm-relics', { x: -78, y: 4.5, z: -56 }),
    botDock: findLandmark(landmarks, 'lm-bot-dock', { x: 112, y: 0.8, z: 18 }),
    observatory: findLandmark(landmarks, 'lm-observatory', { x: 0, y: 16.0, z: -112 }),
  };
}

export const scenarios = {
  tour: {
    description: '25s highlight reel: Lobby -> Launchpad -> City -> Jetpack Sunset -> Fun House -> Hunt -> Overlook',
    async run(page, h) {
      // 2.5s Lobby title framing
      await h.wait(2500);
      await h.enterGame(page);
      const pois = resolvePois(await h.getLandmarks(page), h.findLandmark);

      // Sprint through Launchpad Welcome Arch toward Promenade
      await h.setTimeOfDay(page, 10.2);
      await h.teleport(page, pois.launchpad.x + 8, pois.launchpad.z - 6, 0.35);
      await h.walk(page, ['KeyW', 'ShiftLeft'], 2400);

      // Quick stroll down Downtown Avenue / Market Street
      await h.teleport(page, pois.market.x - 10, pois.market.z + 4, -Math.PI / 2);
      await h.walk(page, ['KeyW'], 2200);

      // Sunset Jetpack takeoff over city roofs
      await h.setTimeOfDay(page, 18.1);
      await h.teleport(page, pois.city.x, pois.city.z - 8, 0);
      await h.panCamera(page, 0, 0.5, -0.1, 800);
      await h.jetpackFly(page, 3000, true);

      // Quick Fun House arcade shot
      await h.teleport(page, pois.funHouse.x, pois.funHouse.z - 12, Math.PI);
      await h.walk(page, ['KeyW'], 1400);
      await h.pressKey(page, 'KeyE', 140);
      await h.wait(800);

      // Quick Robot Hunt shot
      await h.teleport(page, pois.hunting.x - 8, pois.hunting.z + 10, -0.6);
      const targets = await h.getTargets(page);
      if (targets.length > 0) {
        await h.aimAndShootTarget(page, targets[0], 3);
      } else {
        await h.fireShots(page, 3, 220);
      }

      // Sunset Overlook panoramic sweep
      await h.teleport(page, pois.observatory.x, pois.observatory.z + 12, 0.3);
      await h.panCamera(page, -0.6, 1.0, -0.16, 3800);
    },
  },

  city: {
    description: '26s E1 Sol Downtown showcase: Lobby postcard -> Fountain Square -> Sunset Lantern Alley -> Terrace Lane -> Hero Home interior + Bed rest + exit',
    async run(page, h) {
      // 1. 2s Lobby postcard view sweeping over Fountain Square, Sunbeam Blvd & Lantern Alley
      await h.wait(2200);
      await h.enterGame(page);
      await h.setTimeOfDay(page, 10.2);

      // 2. Close-up face-on Hero shot in sunlit Fountain Square, then stroll
      await h.teleport(page, 0, 34, 0);
      await h.panCamera(page, Math.PI, Math.PI + 0.35, -0.04, 1800);
      await h.panCamera(page, 0, 0.5, -0.08, 1200);
      await h.walk(page, ['KeyW'], 1800);

      // 3. Sustained 3s Jetpack flight over Sunbeam Boulevard / Lantern Alley (golden sunset)
      await h.setTimeOfDay(page, 17.8);
      await h.teleport(page, 0, 12, 0);
      await h.jetpackFly(page, 3100, true);
      await h.teleport(page, 54, -28, Math.PI);
      await h.walk(page, ['KeyW'], 2600);

      // 4. Walk up Terrace Lane to Hero's Terrace Home front door, enter interior, rest on Bed & exit
      await h.setTimeOfDay(page, 10.2);
      await h.teleport(page, -62, -52.5, 0);
      await h.walk(page, ['KeyW'], 650);
      await h.wait(500);
      await h.pressKey(page, 'KeyE', 160);
      await h.wait(1200);
      // Pan & stroll inside Hero's Terrace Home
      await h.panCamera(page, Math.PI, Math.PI + 0.55, -0.1, 1400);
      await h.walk(page, ['KeyW'], 1100);
      // Walk to the Bed (West side, trigger around x=-4.5, z=-0.5) & interact (E)
      await h.teleport(page, -4.5, -0.6, 0);
      await h.wait(500);
      await h.pressKey(page, 'KeyE', 160);
      await h.wait(1400);
      // Walk to Front Door (x=0, z=4.3) & step back outside onto Terrace Lane
      await h.teleport(page, 0, 4.2, Math.PI);
      await h.wait(400);
      await h.pressKey(page, 'KeyE', 160);
      await h.wait(1400);
    },
  },

  funhouse: {
    description: '18s Fun House mini-games: Neon Shooting Gallery targets & Holo-Ball combo',
    async run(page, h) {
      await h.enterGame(page);
      await h.setTimeOfDay(page, 19.3);
      const pois = resolvePois(await h.getLandmarks(page), h.findLandmark);

      // Approach Fun House & start Neon Shooting Gallery (E)
      await h.teleport(page, pois.funHouse.x, pois.funHouse.z - 11, Math.PI);
      await h.walk(page, ['KeyW'], 1500);
      await h.pressKey(page, 'KeyE', 150);
      await h.wait(700);

      // Shoot up to 4 active targets
      const targets = await h.getTargets(page);
      const galleryTargets = targets.slice(0, 4);
      if (galleryTargets.length > 0) {
        for (const t of galleryTargets) {
          await h.aimAndShootTarget(page, { x: t.x, y: t.y, z: t.z }, 2);
          await h.wait(250);
        }
      } else {
        await h.fireShots(page, 4, 260);
      }

      // Turn toward Ball Toss / Holo-Ball area and swing Energy Sword + blaster
      await h.panCamera(page, Math.PI, Math.PI + 0.85, -0.14, 900);
      await h.walk(page, ['KeyW'], 1400);
      await h.swordCombo(page);
      await h.wait(600);
      await h.fireShots(page, 2, 240);
      await h.panCamera(page, Math.PI + 0.85, Math.PI - 0.4, -0.15, 2200);
    },
  },

  hunt: {
    description: '20s Robot Hunting Preserve: track & tag live Robo-Critters with Space Gun & Energy Sword',
    async run(page, h) {
      await h.enterGame(page);
      await h.setTimeOfDay(page, 16.8);
      const pois = resolvePois(await h.getLandmarks(page), h.findLandmark);

      await h.teleport(page, pois.hunting.x - 10, pois.hunting.z + 12, -0.65);
      await h.walk(page, ['KeyW', 'ShiftLeft'], 1600);

      // Query live targets and engage 3 Robo-Critters
      let targets = await h.getTargets(page);
      for (let i = 0; i < Math.min(3, targets.length); i++) {
        const t = targets[i];
        await h.aimAndShootTarget(page, { x: t.x, y: t.y, z: t.z }, 3);
        await h.wait(300);
        if (i === 1) {
          await h.walk(page, ['KeyW', 'ShiftLeft'], 900);
          await h.swordCombo(page);
        }
        targets = await h.getTargets(page);
      }

      if (targets.length === 0) {
        await h.fireShots(page, 3, 240);
        await h.swordCombo(page);
      }

      // Brief Jetpack hop toward flying Glint-Drone / upper ridge
      await h.jetpackFly(page, 2200, true);
      await h.panCamera(page, -0.65, 0.55, -0.18, 2200);
    },
  },

  jetpack: {
    description: '18s Jetpack sunset flight: Promenade launch over rooftops toward Skyglass Observatory',
    async run(page, h) {
      await h.enterGame(page);
      await h.setTimeOfDay(page, 18.1);
      const pois = resolvePois(await h.getLandmarks(page), h.findLandmark);

      // Launch from Horizon Promenade looking toward city & bay
      await h.teleport(page, pois.promenade.x, pois.promenade.z + 10, -0.45);
      await h.wait(700);
      await h.jetpackFly(page, 4200, true);
      await h.panCamera(page, -0.45, 0.25, -0.12, 1600);

      // Second glide up toward Skyglass Observatory cliff
      await h.teleport(page, pois.observatory.x, pois.observatory.z + 32, 0.0);
      await h.jetpackFly(page, 3600, true);

      // Slow panoramic sunset sweep over bay & Orbital Ring
      await h.panCamera(page, -0.8, 1.1, -0.05, 5200);
    },
  },

  explore: {
    description: '22s scenic island tour: Launchpad, Promenade, Beach, Relic Garden, Bot-Dock, Observatory & Map',
    async run(page, h) {
      await h.enterGame(page);
      await h.setTimeOfDay(page, 9.8);
      const pois = resolvePois(await h.getLandmarks(page), h.findLandmark);

      const stops = [
        { pos: pois.launchpad, ox: 8, oz: -6, yaw: 0.4, pan: 0.7 },
        { pos: pois.promenade, ox: 0, oz: 12, yaw: 0.0, pan: 0.7 },
        { pos: pois.beach, ox: 12, oz: 4, yaw: Math.PI / 2, pan: 0.8 },
        { pos: pois.relics, ox: 8, oz: 10, yaw: 0.5, pan: 0.7 },
        { pos: pois.botDock, ox: -14, oz: 0, yaw: -Math.PI / 2, pan: 0.6 },
        { pos: pois.observatory, ox: 0, oz: 12, yaw: 0.2, pan: 0.9 },
      ];

      for (const stop of stops) {
        await h.teleport(page, stop.pos.x + stop.ox, stop.pos.z + stop.oz, stop.yaw);
        await h.panCamera(page, stop.yaw - stop.pan * 0.5, stop.yaw + stop.pan * 0.5, -0.15, 2200);
      }

      // Show 100% explored Solterra map briefly
      await h.pressKey(page, 'KeyM', 120);
      await h.wait(2200);
      await h.pressKey(page, 'KeyM', 120);
      await h.wait(600);
    },
  },
};
