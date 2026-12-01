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

  function prepare(curve, duration, launchUp, landingUp, reducedMotion) {
    const steps = Math.ceil(duration * STEPS_PER_SECOND);
    const point = (t) => curve.getPointAt(flightProgress(MathUtils.clamp(t, 0, 1)));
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
      const target = point(t + 0.14).sub(point(t - 0.14)).normalize();
      target.lerp(from, 1 - MathUtils.smoothstep(t, 0, 0.24));
      target.lerp(to, MathUtils.smoothstep(t, 0.70, 1)).normalize();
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
      const shoulder = ambush && !reducedMotion
        ? -1.15 * MathUtils.smoothstep(progress, 0.28, 0.38) * (1 - MathUtils.smoothstep(progress, 0.54, 0.66))
        : 0;
      offset.set(shoulder, 0, 13.5).applyQuaternion(camera.quaternion);
      camera.position.copy(focus).add(offset);
    };
  }

  return { prepare, flightProgress };
})();
