import {
  attachDumbbells,
  createExerciseGroups as createEagerGroups,
  dumbbellGripTransform,
} from '../../tools/exercise-model/clips.mjs';
import exerciseIndex from 'virtual:exercise-index';

export { attachDumbbells, dumbbellGripTransform };

function captureTransforms(objects) {
  return objects.map((object) => [
    object,
    object.position.clone(),
    object.quaternion.clone(),
    object.scale.clone(),
  ]);
}

function restoreTransforms(root, saved) {
  for (const [object, position, quaternion, scale] of saved) {
    object.position.copy(position);
    object.quaternion.copy(quaternion);
    object.scale.copy(scale);
  }
  root.updateMatrixWorld(true);
}

export function createExerciseGroups(model, onlyGroup, onlyId) {
  if (onlyGroup !== undefined || onlyId !== undefined) {
    return createEagerGroups(model, onlyGroup, onlyId);
  }
  const rigObjects = [];
  model.scene.traverse((object) => rigObjects.push(object));
  const restPose = captureTransforms(rigObjects);

  return exerciseIndex.map(([label, items]) => [
    label,
    Object.fromEntries(
      items.map(([id, name]) => {
        let built;
        const materialize = () => {
          if (!built) {
            const currentPose = captureTransforms(rigObjects);
            restoreTransforms(model.scene, restPose);
            try {
              built = createEagerGroups(model, label, id)[0][1][id];
            } finally {
              restoreTransforms(model.scene, currentPose);
            }
          }
          return built;
        };
        const proxy = new Proxy(
          { name },
          {
            get(target, prop, receiver) {
              if (prop === 'name') return target.name;
              return Reflect.get(materialize(), prop, receiver);
            },
            has(target, prop) {
              return prop === 'name' || Reflect.has(materialize(), prop);
            },
            ownKeys() {
              return Reflect.ownKeys(materialize());
            },
            getOwnPropertyDescriptor(target, prop) {
              return Reflect.getOwnPropertyDescriptor(materialize(), prop);
            },
          },
        );
        return [id, proxy];
      }),
    ),
  ]);
}
