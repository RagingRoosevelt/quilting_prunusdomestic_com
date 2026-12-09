// Prototype I's sample blocks (block units, patches as polygons) and the owner's 85-patch drawing.
import { readFileSync } from 'node:fs';
import type { FppShape, Pt } from '@/model/fpp/sew';

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const shape = (size: [number, number], patches: [string, Pt[]][]): FppShape => ({
  size,
  patches: patches.map(([id, poly]) => ({ id, poly })),
});

export function logCabin(): FppShape {
  const p: [string, Pt[]][] = [['c', rect(3, 3, 6, 6)]];
  const logs = [
    rect(3, 2, 6, 3),
    rect(6, 2, 7, 6),
    rect(3, 6, 7, 7),
    rect(2, 2, 3, 7),
    rect(2, 1, 7, 2),
    rect(7, 1, 8, 7),
    rect(2, 7, 8, 8),
    rect(1, 1, 2, 8),
    rect(1, 0, 8, 1),
    rect(8, 0, 9, 8),
    rect(1, 8, 9, 9),
    rect(0, 0, 1, 9),
  ];
  logs.forEach((r, i) => p.push([`l${i + 1}`, r]));
  return shape([9, 9], p);
}
export function kaleidoscope(): FppShape {
  const ring: Pt[] = [
    [0, 0],
    [4, 0],
    [8, 0],
    [8, 4],
    [8, 8],
    [4, 8],
    [0, 8],
    [0, 4],
  ];
  return shape(
    [8, 8],
    ring.map((a, i): [string, Pt[]] => [`w${i + 1}`, [[4, 4], a, ring[(i + 1) % 8]!]]),
  );
}
export function sawtooth(): FppShape {
  return shape(
    [12, 12],
    [
      ['tl', rect(0, 0, 3, 3)],
      ['tr', rect(9, 0, 12, 3)],
      ['bl', rect(0, 9, 3, 12)],
      ['br', rect(9, 9, 12, 12)],
      ['ctr', rect(3, 3, 9, 9)],
      [
        'tB',
        [
          [3, 0],
          [9, 0],
          [6, 3],
        ],
      ],
      [
        'tL',
        [
          [3, 0],
          [6, 3],
          [3, 3],
        ],
      ],
      [
        'tR',
        [
          [9, 0],
          [9, 3],
          [6, 3],
        ],
      ],
      [
        'bB',
        [
          [3, 12],
          [6, 9],
          [9, 12],
        ],
      ],
      [
        'bL',
        [
          [3, 9],
          [6, 9],
          [3, 12],
        ],
      ],
      [
        'bR',
        [
          [6, 9],
          [9, 9],
          [9, 12],
        ],
      ],
      [
        'lB',
        [
          [0, 3],
          [3, 6],
          [0, 9],
        ],
      ],
      [
        'lT',
        [
          [0, 3],
          [3, 3],
          [3, 6],
        ],
      ],
      [
        'lD',
        [
          [3, 6],
          [3, 9],
          [0, 9],
        ],
      ],
      [
        'rB',
        [
          [12, 3],
          [12, 9],
          [9, 6],
        ],
      ],
      [
        'rT',
        [
          [9, 3],
          [12, 3],
          [9, 6],
        ],
      ],
      [
        'rD',
        [
          [9, 6],
          [12, 9],
          [9, 9],
        ],
      ],
    ],
  );
}
export function squareInSquare(): FppShape {
  return shape(
    [8, 8],
    [
      [
        'c',
        [
          [4, 2],
          [6, 4],
          [4, 6],
          [2, 4],
        ],
      ],
      [
        'r1a',
        [
          [2, 2],
          [4, 2],
          [2, 4],
        ],
      ],
      [
        'r1b',
        [
          [4, 2],
          [6, 2],
          [6, 4],
        ],
      ],
      [
        'r1c',
        [
          [6, 4],
          [6, 6],
          [4, 6],
        ],
      ],
      [
        'r1d',
        [
          [2, 4],
          [4, 6],
          [2, 6],
        ],
      ],
      [
        'r2a',
        [
          [2, 2],
          [4, 0],
          [6, 2],
        ],
      ],
      [
        'r2b',
        [
          [6, 2],
          [8, 4],
          [6, 6],
        ],
      ],
      [
        'r2c',
        [
          [6, 6],
          [4, 8],
          [2, 6],
        ],
      ],
      [
        'r2d',
        [
          [2, 6],
          [0, 4],
          [2, 2],
        ],
      ],
      [
        'k1',
        [
          [0, 0],
          [4, 0],
          [0, 4],
        ],
      ],
      [
        'k2',
        [
          [4, 0],
          [8, 0],
          [8, 4],
        ],
      ],
      [
        'k3',
        [
          [8, 4],
          [8, 8],
          [4, 8],
        ],
      ],
      [
        'k4',
        [
          [0, 4],
          [4, 8],
          [0, 8],
        ],
      ],
    ],
  );
}
export function tumbling(): FppShape {
  const h = Math.sqrt(3);
  const c: Pt = [2 * h, 4],
    top: Pt = [2 * h, 0],
    ur: Pt = [4 * h, 2],
    lr: Pt = [4 * h, 6];
  const bot: Pt = [2 * h, 8],
    ll: Pt = [0, 6],
    ul: Pt = [0, 2];
  return shape(
    [4 * h, 8],
    [
      ['top', [top, ur, c, ul]],
      ['left', [ul, c, bot, ll]],
      ['right', [c, ur, lr, bot]],
    ],
  );
}
/** The owner's 85-patch drawing (test/fixtures/fpp/owner-85.json). */
export function owner85(): FppShape {
  const d = JSON.parse(readFileSync('test/fixtures/fpp/owner-85.json', 'utf8')) as FppShape;
  return { size: d.size, patches: d.patches };
}
