import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

const BONE_NAMES = [
  'body', 'neck', 'head', 'tail',
  'frontLeftHip', 'frontLeftKnee', 'frontRightHip', 'frontRightKnee',
  'backLeftHip', 'backLeftKnee', 'backRightHip', 'backRightKnee',
];

type MeshData = { positions: number[]; colors: number[]; parts: number[]; dyes: number[] };

function addPart(data: MeshData, center: Vector3, axis: Vector3, length: number, width: number, depth: number,
  sides: number, bone: number, dye: number, shade: number, taper: number) {
  const forward = axis.clone().normalize();
  const reference = Math.abs(forward.x) > 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const side = reference.addScaledVector(forward, -reference.dot(forward)).normalize();
  const up = forward.clone().cross(side);
  const a: Vector3[] = [];
  const b: Vector3[] = [];
  for (let index = 0; index < sides; index++) {
    const theta = (index + 0.5) * Math.PI * 2 / sides;
    const across = Math.cos(theta) * width;
    const vertical = Math.sin(theta) * depth;
    a.push(center.clone().addScaledVector(forward, -length).addScaledVector(side, across).addScaledVector(up, vertical));
    b.push(center.clone().addScaledVector(forward, length).addScaledVector(side, across * taper).addScaledVector(up, vertical * taper));
  }
  const face = (first: Vector3, second: Vector3, third: Vector3) => {
    const normal = second.clone().sub(first).cross(third.clone().sub(first));
    const fromCenter = first.clone().add(second).add(third).addScaledVector(center, -3);
    const vertices = normal.dot(fromCenter) > 0 ? [first, second, third] : [first, third, second];
    for (const vertex of vertices) {
      data.positions.push(vertex.x, vertex.y, vertex.z);
      data.colors.push(shade, shade, shade);
      data.parts.push(bone);
      data.dyes.push(dye);
    }
  };
  for (let index = 0; index < sides; index++) {
    const next = (index + 1) % sides;
    face(a[index], a[next], b[index]);
    face(a[next], b[next], b[index]);
  }
  for (let index = 1; index < sides - 1; index++) {
    face(a[0], a[index], a[index + 1]);
    face(b[0], b[index], b[index + 1]);
  }
}

export function makeFieldModel(detailed: boolean) {
  const data: MeshData = { positions: [], colors: [], parts: [], dyes: [] };
  const pivots = [
    new Vector3(0, .53, -.02), new Vector3(0, .62, .25), new Vector3(0, .81, .40), new Vector3(0, .66, -.41),
    new Vector3(-.101, .53, .25), new Vector3(-.109, .29, .27),
    new Vector3(.101, .53, .25), new Vector3(.109, .29, .27),
    new Vector3(-.104, .54, -.25), new Vector3(-.116, .29, -.29),
    new Vector3(.104, .54, -.25), new Vector3(.116, .29, -.29),
  ];
  const parents = [-1, 0, 1, 0, 0, 4, 0, 6, 0, 8, 0, 10];
  const add = (x: number, y: number, z: number, ax: number, ay: number, az: number,
    length: number, width: number, depth: number, bone: number, dye = 0, shade = 1, taper = 0.76, large = false) =>
    addPart(data, new Vector3(x, y, z), new Vector3(ax, ay, az), length, width, depth,
      detailed || large ? 4 : 3, bone, dye, shade, taper);

  add(0, .56, -.03, 0, .045, 1, .361, .212, .184, 0, 0, 1, .89, true);
  add(0, .707, .305, 0, 1, .54, .205, .125, .142, 1, 0, .95, .54, true);
  add(0, .842, .429, 0, -.32, 1, .12, .092, .105, 2, 0, .96, .71);
  add(0, .812, .528, 0, -.22, 1, .065, .069, .064, 2, 0, .73, .83);
  add(-.049, .93, .382, -.18, 1, -.12, .054, .027, .027, 2, 1, .96, .24);
  add(.049, .93, .382, .18, 1, -.12, .054, .027, .027, 2, 1, .96, .24);
  add(0, .774, .268, 0, 1, .63, .17, .047, .064, 1, 1, .60, .47);
  add(0, .493, -.472, 0, -1, -.3, .20, .062, .047, 3, 1, .56, .54);

  const legs = [
    [-.102, .25, 4, 5], [.102, .25, 6, 7], [-.113, -.27, 8, 9], [.113, -.27, 10, 11],
  ] as const;
  for (const [x, z, hip, knee] of legs) {
    const front = z > 0;
    add(x, .43, z, 0, -1, front ? .045 : -.12, .176, .068, .073, hip, 0, .93, .52);
    add(x, .235, z + (front ? .016 : -.022), 0, -1, front ? .12 : .15, .105, .041, .048, knee, 0, .89, .69);
    add(x, .104, z + (front ? .035 : -.001), 0, -1, .09, detailed ? .072 : .101,
      .036, .037, knee, 0, .9, .91);
    if (detailed) add(x, .043, z + (front ? .035 : -.002), 0, -1, .22, .040, .043, .059, knee, 3, .052, 1);
  }
  if (detailed) add(0, .853, .513, 0, -.44, 1, .068, .019, .012, 2, 2, 1, .77);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(data.colors, 3));
  geometry.setAttribute('part', new Float32BufferAttribute(data.parts, 1));
  geometry.setAttribute('dye', new Float32BufferAttribute(data.dyes, 1));
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const length = bounds.max.z - bounds.min.z;
  const offset = new Vector3(0, bounds.min.y, (bounds.min.z + bounds.max.z) / 2);
  geometry.translate(-offset.x, -offset.y, -offset.z);
  geometry.scale(1 / length, 1 / length, 1 / length);
  geometry.computeVertexNormals();
  for (const pivot of pivots) pivot.sub(offset).divideScalar(length);
  return { geometry, boneNames: BONE_NAMES, pivots, parents };
}
