import * as T from "three";
import type { Actor } from "./assets";
import type { AnimalKind } from "./fauna";

export type WildlifeState =
  | "idle"
  | "alert"
  | "flee"
  | "fly"
  | "hop"
  | "cruise";

export type WildlifeActor = {
  actor: Actor;
  kind: AnimalKind;
  id: string;
  index: number;
  anchor: T.Vector3;
  pos: T.Vector3;
  vel: T.Vector3;
  state: WildlifeState;
  stateTimer: number;
  target: T.Vector3;
  hopPhase: number;
  yaw: number;
};

export type ObservationTarget = {
  key: string;
  name: string;
  latin: string;
  distance: number;
  behavior: string;
  kind: string;
};

export const wildlifeCatalog: Record<
  string,
  { name: string; latin: string }
> = {
  butterfly: { name: "林间彩蝶", latin: "Vanessa atalanta" },
  songbird: { name: "林间鸣禽", latin: "Fringilla coelebs" },
  rabbit: { name: "欧洲野兔", latin: "Oryctolagus cuniculus" },
  frog: { name: "林蛙", latin: "Rana temporaria" },
  "sea-turtle": { name: "绿海龟", latin: "Chelonia mydas" },
  "blue-whale": { name: "蓝鲸", latin: "Balaenoptera musculus" },
  "fish-school": { name: "珊瑚礁鱼群", latin: "Chromis viridis" },
  fish: { name: "礁栖雀鲷", latin: "Pomacentrus moluccensis" },
  "reef-boids": { name: "热带礁鱼群", latin: "Pseudanthias squamipinnis" },
  "forest-flock": { name: "林冠飞鸟群", latin: "Turdus philomelos" },
  "scarlet-macaw": { name: "绯红金刚鹦鹉", latin: "Ara macao" },
};

const stateLabels: Record<WildlifeState, string> = {
  idle: "觅食栖息",
  alert: "警觉张望",
  flee: "受惊奔逃",
  fly: "振翅惊飞",
  hop: "跃动前行",
  cruise: "自在巡游",
};

export function createWildlifeActor(
  actor: Actor,
  id: string,
  kind: AnimalKind,
  index: number,
  anchor: T.Vector3,
): WildlifeActor {
  return {
    actor,
    id,
    kind,
    index,
    anchor: anchor.clone(),
    pos: anchor.clone(),
    vel: new T.Vector3(),
    state: ["whale", "turtle", "school", "fish", "bird"].includes(kind)
      ? "cruise"
      : "idle",
    stateTimer: 1 + (index % 5) * 0.7,
    target: anchor.clone(),
    hopPhase: index * 1.37,
    yaw: index * 1.8,
  };
}

export function behaviorLabel(state: WildlifeState, kind: AnimalKind): string {
  if (kind === "insect") return "翩跹采蜜";
  return stateLabels[state] || "自然活动";
}

export function updateSmallWildlife(
  w: WildlifeActor,
  dt: number,
  elapsed: number,
  playerPos: T.Vector3,
  seaLevel: number,
  ground: (x: number, z: number) => number,
  relocate: (anchor: T.Vector3, kind: AnimalKind, index: number) => void,
) {
  const { actor, kind, index, anchor } = w;
  const groundOffset = actor.root.userData.groundOffset || 0.08;

  if (Math.hypot(w.pos.x - playerPos.x, w.pos.z - playerPos.z) > 135) {
    relocate(anchor, kind, index);
    const fy = ground(anchor.x, anchor.z);
    w.pos.set(
      anchor.x,
      fy + groundOffset + (kind === "insect" ? 0.9 : 0),
      anchor.z,
    );
    w.state = "idle";
    w.vel.set(0, 0, 0);
  }

  const dxPlayer = w.pos.x - playerPos.x;
  const dzPlayer = w.pos.z - playerPos.z;
  const distPlayer = Math.hypot(dxPlayer, dzPlayer);
  const t = elapsed + index * 2.73;

  if (kind === "insect") {
    actor.mixer && (actor.mixer.timeScale = 1.05 + (index % 3) * 0.15);
    actor.mixer?.update(dt);
    let tx = anchor.x + Math.sin(t * 0.42) * 2.4 + Math.cos(t * 0.19) * 1.1;
    let tz = anchor.z + Math.cos(t * 0.31) * 2.1 + Math.sin(t * 0.23) * 0.9;
    let lift = 0.85 + Math.sin(t * 1.6) * 0.28;
    if (distPlayer < 2.8 && distPlayer > 0.05) {
      const push = (1 - distPlayer / 2.8) * 2.2;
      tx += (dxPlayer / distPlayer) * push;
      tz += (dzPlayer / distPlayer) * push;
      lift += push * 0.45;
    }
    const prevX = w.pos.x;
    const prevZ = w.pos.z;
    w.pos.x = T.MathUtils.lerp(w.pos.x, tx, Math.min(1, dt * 2.6));
    w.pos.z = T.MathUtils.lerp(w.pos.z, tz, Math.min(1, dt * 2.6));
    const floor = ground(w.pos.x, w.pos.z);
    w.pos.y = T.MathUtils.lerp(w.pos.y, floor + lift, Math.min(1, dt * 3.5));
    const vx = w.pos.x - prevX;
    const vz = w.pos.z - prevZ;
    if (vx * vx + vz * vz > 1e-6) {
      w.yaw = Math.atan2(vx, vz);
    }
    actor.root.position.copy(w.pos);
    actor.root.rotation.set(Math.sin(t * 2.4) * 0.08, w.yaw, Math.cos(t * 2.1) * 0.14);
    actor.root.visible = floor >= seaLevel + 0.05;
    return;
  }

  if (kind === "ground") {
    // Rabbit AI: idle grazing -> alert freeze -> bounding flee
    w.stateTimer -= dt;
    if (distPlayer < 5.8 && w.state !== "flee") {
      w.state = "flee";
      w.stateTimer = 3.2;
      const fleeAngle =
        Math.atan2(dzPlayer, dxPlayer) + (index % 2 ? 0.35 : -0.35);
      const fleeDist = 16 + (index % 3) * 4;
      w.target.set(
        w.pos.x + Math.cos(fleeAngle) * fleeDist,
        0,
        w.pos.z + Math.sin(fleeAngle) * fleeDist,
      );
    } else if (distPlayer < 11.5 && w.state === "idle") {
      w.state = "alert";
      w.stateTimer = 2.0;
    } else if (w.state === "alert" && distPlayer >= 13.5) {
      w.state = "idle";
    } else if (w.state === "flee" && w.stateTimer <= 0) {
      w.state = "idle";
      anchor.copy(w.pos);
      w.stateTimer = 2.5;
    }

    let hopHeight = 0;
    if (w.state === "flee") {
      const toX = w.target.x - w.pos.x;
      const toZ = w.target.z - w.pos.z;
      const d = Math.hypot(toX, toZ);
      if (d > 0.6) {
        const spd = 4.6;
        w.pos.x += (toX / d) * spd * dt;
        w.pos.z += (toZ / d) * spd * dt;
        w.yaw = Math.atan2(toX, toZ);
        w.hopPhase += dt * 11;
        hopHeight = Math.abs(Math.sin(w.hopPhase)) * 0.36;
      } else {
        w.state = "idle";
        anchor.copy(w.pos);
      }
      if (actor.mixer) actor.mixer.timeScale = 1.65;
    } else if (w.state === "alert") {
      // Turn to watch player, freeze body
      const targetYaw = Math.atan2(-dxPlayer, -dzPlayer);
      w.yaw = T.MathUtils.lerp(w.yaw, targetYaw, Math.min(1, dt * 6));
      if (actor.mixer) actor.mixer.timeScale = 0.05;
    } else {
      // Gentle intermittent grazing hops
      const active = Math.sin(t * 0.24) > 0.35;
      if (active) {
        w.hopPhase += dt * 4.5;
        const gx = anchor.x + Math.sin(w.hopPhase * 0.25) * 1.8;
        const gz = anchor.z + Math.cos(w.hopPhase * 0.21) * 1.5;
        const vx = gx - w.pos.x;
        const vz = gz - w.pos.z;
        w.pos.x += vx * Math.min(1, dt * 1.4);
        w.pos.z += vz * Math.min(1, dt * 1.4);
        if (vx * vx + vz * vz > 1e-5) w.yaw = Math.atan2(vx, vz);
        hopHeight = Math.abs(Math.sin(w.hopPhase)) * 0.1;
      }
      if (actor.mixer) actor.mixer.timeScale = active ? 0.65 : 0.12;
    }
    actor.mixer?.update(dt);
    const floor = ground(w.pos.x, w.pos.z);
    w.pos.y = floor + groundOffset + hopHeight;
    actor.root.position.copy(w.pos);
    actor.root.rotation.set(
      w.state === "alert" ? -0.1 : Math.sin(w.hopPhase) * (w.state === "flee" ? 0.14 : 0.03),
      w.yaw,
      0,
    );
    actor.root.visible = floor >= seaLevel + 0.05;
    return;
  }

  if (kind === "perched") {
    // Songbird AI: perched with head-turns/small hops -> startle-flight when player gets close
    w.stateTimer -= dt;
    if (distPlayer < 5.5 && w.state !== "fly") {
      w.state = "fly";
      w.stateTimer = 3.0;
      const ang = Math.atan2(dzPlayer, dxPlayer) + (index % 2 ? 0.6 : -0.6);
      const dist = 22 + (index % 4) * 5;
      w.target.set(
        w.pos.x + Math.cos(ang) * dist,
        0,
        w.pos.z + Math.sin(ang) * dist,
      );
      w.hopPhase = 0;
    }

    if (w.state === "fly") {
      w.hopPhase = Math.min(1, w.hopPhase + dt / 2.6);
      const toX = w.target.x - anchor.x;
      const toZ = w.target.z - anchor.z;
      const curX = T.MathUtils.lerp(anchor.x, w.target.x, w.hopPhase);
      const curZ = T.MathUtils.lerp(anchor.z, w.target.z, w.hopPhase);
      const floor = ground(curX, curZ);
      const arcY = Math.sin(w.hopPhase * Math.PI) * 5.8;
      w.pos.set(curX, floor + groundOffset + arcY, curZ);
      w.yaw = Math.atan2(toX, toZ);
      actor.root.position.copy(w.pos);
      actor.root.rotation.set(
        Math.cos(w.hopPhase * Math.PI) * 0.35,
        w.yaw,
        Math.sin(elapsed * 22 + index) * 0.25,
      );
      if (w.hopPhase >= 1) {
        w.state = "idle";
        anchor.set(w.target.x, floor + groundOffset, w.target.z);
        w.stateTimer = 4;
      }
      actor.root.visible = floor >= seaLevel + 0.05;
      return;
    }

    // Idle perched: lively head turns + occasional little hop
    const floor = ground(w.pos.x, w.pos.z);
    const hop = Math.sin(t * 0.9) > 0.88 ? Math.abs(Math.sin(t * 9)) * 0.09 : 0;
    w.pos.y = floor + groundOffset + hop;
    const lookTurn = Math.sin(t * 0.55) * 0.6 + Math.sin(t * 1.9) * 0.18;
    actor.root.position.copy(w.pos);
    actor.root.rotation.set(Math.sin(t * 3.1) * 0.06, w.yaw + lookTurn, 0);
    actor.root.visible = floor >= seaLevel + 0.05;
    return;
  }

  if (kind === "amphibian") {
    // Frog AI: breathing + startled leaps when player approaches
    w.stateTimer -= dt;
    if ((distPlayer < 4.5 || w.stateTimer <= 0) && w.state !== "hop") {
      w.state = "hop";
      w.hopPhase = 0;
      const ang =
        distPlayer < 4.5
          ? Math.atan2(dzPlayer, dxPlayer) + (index % 2 ? 0.3 : -0.3)
          : t * 1.3;
      const jumpDist = distPlayer < 4.5 ? 2.4 : 0.9;
      w.target.set(
        w.pos.x + Math.cos(ang) * jumpDist,
        0,
        w.pos.z + Math.sin(ang) * jumpDist,
      );
      anchor.copy(w.pos);
    }

    if (w.state === "hop") {
      w.hopPhase = Math.min(1, w.hopPhase + dt * 2.2);
      const curX = T.MathUtils.lerp(anchor.x, w.target.x, w.hopPhase);
      const curZ = T.MathUtils.lerp(anchor.z, w.target.z, w.hopPhase);
      const floor = ground(curX, curZ);
      const arcY = Math.sin(w.hopPhase * Math.PI) * 0.42;
      w.pos.set(curX, floor + groundOffset + arcY, curZ);
      w.yaw = Math.atan2(w.target.x - anchor.x, w.target.z - anchor.z);
      actor.root.position.copy(w.pos);
      actor.root.rotation.set(-Math.cos(w.hopPhase * Math.PI) * 0.4, w.yaw, 0);
      if (w.hopPhase >= 1) {
        w.state = "idle";
        w.stateTimer = 3.5 + (index % 4) * 1.4;
        anchor.copy(w.pos);
      }
      actor.root.visible = floor >= seaLevel + 0.05;
      return;
    }

    const floor = ground(w.pos.x, w.pos.z);
    w.pos.y = floor + groundOffset;
    actor.root.position.copy(w.pos);
    actor.root.rotation.set(Math.sin(t * 2.4) * 0.04, w.yaw, 0);
    actor.root.visible = floor >= seaLevel + 0.05;
  }
}
