"use strict";

// Follow the flight path with a wider look-ahead than the hero's steering.
// Transport the camera's up vector along that direction so turns add no roll.
const FlightCamera = (() => {
  const { Vector3, Quaternion, Matrix4, MathUtils } = THREE;
  const STEPS_PER_SECOND = 60;
  const TURN_LIMIT = MathUtils.degToRad(62);

  function flightProgress(t) {
    return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
  }

  // The pace of a flight (issue #51, Moshe 2.12.2026: "toward the landing, show the planet you land
  // on whole; slow down near it so it shows we are getting closer"). Cruise as before, then slow
  // down from 7 to 4.6 radii of the destination, drift in at three quarters of a radius a second while the whole
  // planet fills the middle of the screen, and settle softly onto the landing spot.
  // Returns the length of the flight and progress(k): the share of the route flown at share k of the time.
  function timing(curve, seconds, center, radius) {
    const N = 600, length = curve.getLength(), ds = length / N;
    const cruise = 1.6 * length / seconds;
    const speed = s => {
      const d = curve.getPointAt(Math.min(1, s / length)).distanceTo(center) / radius;
      const launch = 0.12 + 0.88 * MathUtils.smoothstep(s, 0, 0.12 * length);
      const near = radius * (0.35 + 0.4 * MathUtils.smoothstep(d, 1, 2.2));
      return Math.min(cruise * launch, MathUtils.lerp(near, cruise, MathUtils.smoothstep(d, 4.6, 7)));
    };
    const times = [0];
    for (let i = 1; i <= N; i++) times.push(times[i - 1] + ds / speed((i - 0.5) * ds));
    const duration = times[N];
    function progress(k) {
      const t = MathUtils.clamp(k, 0, 1) * duration;
      let lo = 0, hi = N;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
      return (lo + (t - times[lo]) / Math.max(1e-6, times[hi] - times[lo])) / N;
    }
    return { duration, progress, cruise };
  }

  function prepare(curve, duration, launchUp, landingUp, reducedMotion, pace, destination) {
    const steps = Math.ceil(duration * STEPS_PER_SECOND);
    const progress = pace || flightProgress;
    const point = (t) => curve.getPointAt(progress(MathUtils.clamp(t, 0, 1)));
    const bearing = curve.getPointAt(1).sub(curve.getPointAt(0)).normalize();
    const from = bearing.clone().projectOnPlane(launchUp).normalize();
    const to = bearing.clone().projectOnPlane(landingUp).normalize();
    const forward = from.clone();
    const up = launchUp.clone();
    const transport = new Quaternion();
    const noTurn = new Quaternion();
    const samples = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const here = point(t);
      const target = point(t + 0.14).sub(point(t - 0.14)).normalize();
      if (destination) {
        // the take-off by the clock (the first 1.3 s), then the planet ahead by its distance:
        // look at its middle from 6 radii in, and turn toward the landing below 2.3 radii
        const d = here.distanceTo(destination.center) / destination.radius;
        target.lerp(from, 1 - MathUtils.smoothstep(t * duration, 0, 1.3));
        target.lerp(destination.center.clone().sub(here).normalize(), 1 - MathUtils.smoothstep(d, 4.6, 6));
        target.lerp(to, 1 - MathUtils.smoothstep(d, 1.3, 2.3)).normalize();
      } else {
        target.lerp(from, 1 - MathUtils.smoothstep(t, 0, 0.24));
        target.lerp(to, MathUtils.smoothstep(t, 0.70, 1)).normalize();
      }
      const next = new Vector3().lerpVectors(
        forward, target, 1 - Math.exp(-5 * duration / steps)
      ).normalize();
      transport.setFromUnitVectors(forward, next);
      const turn = 2 * Math.acos(MathUtils.clamp(transport.w, -1, 1));
      const limit = TURN_LIMIT * duration / steps;
      if (turn > limit) transport.slerp(noTurn, 1 - limit / turn);
      forward.applyQuaternion(transport);
      up.applyQuaternion(transport);
      samples.push({ forward: forward.clone(), up: up.clone() });
    }

    const last = samples[steps];
    const landingScreenUp = landingUp.clone().projectOnPlane(last.forward).normalize();
    const roll = Math.atan2(
      last.forward.dot(new Vector3().crossVectors(last.up, landingScreenUp)),
      last.up.dot(landingScreenUp)
    );
    const maxRoll = MathUtils.degToRad(reducedMotion ? 55 : 90);
    const tilt = MathUtils.clamp(roll * (reducedMotion ? 0.55 : 1), -maxRoll, maxRoll);
    const position = new Vector3();
    const aim = new Vector3();
    const frame = new Matrix4();
    const orientations = samples.map(({ forward, up }, i) => {
      const k = MathUtils.smoothstep(i / steps, 0.18, 0.88);
      up.applyAxisAngle(forward, tilt * k);
      position.copy(forward).multiplyScalar(-13).addScaledVector(up, 3.5);
      return new Quaternion().setFromRotationMatrix(frame.lookAt(position, aim, up));
    });
    const offset = new Vector3();
    const focus = new Vector3();

    return (camera, position, progress, ambush) => {
      const index = MathUtils.clamp(progress, 0, 1) * steps;
      const i = Math.min(steps - 1, Math.floor(index));
      camera.quaternion.slerpQuaternions(orientations[i], orientations[i + 1], index - i);
      camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      focus.copy(position).addScaledVector(camera.up, 0.9);
      // Let the attacker share the shot without overriding the camera rotation.
      const close = ambush && !reducedMotion
        ? MathUtils.smoothstep(progress, 0.24, 0.39) * (1 - MathUtils.smoothstep(progress, 0.53, 0.69))
        : 0;
      offset.set(-0.9 * close, 0, 13.5 - 6 * close).applyQuaternion(camera.quaternion);
      camera.position.copy(focus).add(offset);
    };
  }

  return { prepare, flightProgress, timing };
})();
