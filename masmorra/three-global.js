// A ilha usa o three.js 0.147 como script comum; isto o oferece aos módulos que importam 'three' (armaduras/vestir.js).
const T = self.THREE;
export const { Vector3, Matrix4, Quaternion, Euler, Line3, Group, Mesh, Bone, Shape, Skeleton, SkinnedMesh, AnimationClip, AnimationMixer, QuaternionKeyframeTrack, VectorKeyframeTrack, CatmullRomCurve3,
  BufferGeometry, CylinderGeometry, ExtrudeGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry, Float32BufferAttribute, Uint16BufferAttribute, MeshStandardMaterial, DoubleSide } = T;
export const mergeGeometries = () => { throw Error('Aqui as armaduras só chegam prontas, em GLB.'); };
