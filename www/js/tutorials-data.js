// Original step-by-step drawing tutorials (all artwork authored for SketchSathi).
// Each step adds strokes. Path entries: 'd string' | { d, fill: true } | { d, guide: true }.
// viewBox for every tutorial: 0 0 200 200.

const C = (cx, cy, r) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
const E = (cx, cy, rx, ry) => `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
const F = d => ({ d, fill: true });
const G = d => ({ d, guide: true });

// Petal shape pointing outwards from (cx,cy) at angle deg.
function petal(cx, cy, deg, inner, len, w) {
  const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const p = (r, side) => [cx + ca * r - sa * side, cy + sa * r + ca * side].map(v => v.toFixed(1)).join(' ');
  return `M${p(inner, 0)} Q${p(inner + len * 0.5, w)} ${p(inner + len, 0)} Q${p(inner + len * 0.5, -w)} ${p(inner, 0)}`;
}

export const CATEGORIES = ['All', 'Animals', 'Nature', 'People', 'Objects', 'Vehicles', 'Cartoon', 'Food'];

export const TUTORIALS = [
  {
    id: 'cat', title: 'Cute Cat Face', cat: 'Animals', level: 'Easy',
    steps: [
      { t: 'Draw a wide oval for the head. Keep it a little wider than it is tall.', p: [E(100, 112, 56, 46)] },
      { t: 'Add two triangle ears on top. Let them overlap the head line slightly.', p: ['M56 92 L60 42 L88 72', 'M112 72 L140 42 L144 92'] },
      { t: 'Draw the inner ears as smaller triangles inside.', p: ['M64 80 L66 54 L81 72', 'M119 72 L134 54 L136 80'] },
      { t: 'Place the eyes on the middle line of the head. Fill in round pupils.', p: [E(80, 106, 10, 12), E(120, 106, 10, 12), F(C(82, 108, 5)), F(C(122, 108, 5))] },
      { t: 'Add a small triangle nose and a "w" shaped mouth below it.', p: ['M94 124 L106 124 L100 131 Z', 'M100 131 Q100 140 90 141', 'M100 131 Q100 140 110 141'] },
      { t: 'Finish with three whiskers on each cheek.', p: ['M72 126 L36 116', 'M72 131 L34 131', 'M72 136 L38 146', 'M128 126 L164 116', 'M128 131 L166 131', 'M128 136 L162 146'] },
    ],
  },
  {
    id: 'house', title: 'Little House', cat: 'Objects', level: 'Easy',
    steps: [
      { t: 'Draw a square for the walls of the house.', p: ['M50 100 L150 100 L150 170 L50 170 Z'] },
      { t: 'Add a triangle roof that sticks out a little on both sides.', p: ['M40 102 L100 50 L160 102'] },
      { t: 'Draw the door in the centre, touching the bottom.', p: ['M88 170 L88 132 L112 132 L112 170', C(107, 152, 2)] },
      { t: 'Add two square windows with a cross in each.', p: ['M60 114 h22 v22 h-22 Z', 'M71 114 v22 M60 125 h22', 'M118 114 h22 v22 h-22 Z', 'M129 114 v22 M118 125 h22'] },
      { t: 'Put a chimney on the roof with curly smoke.', p: ['M124 70 L124 50 L139 50 L139 83', 'M131 44 q-9 -8 0 -15 q9 -7 0 -15'] },
      { t: 'Draw the ground line, a path to the door and some grass.', p: ['M15 170 L185 170', 'M88 170 L78 192 M112 170 L122 192', 'M30 170 l3 -8 l3 8 M160 170 l3 -8 l3 8 M170 170 l3 -6 l3 6'] },
    ],
  },
  {
    id: 'tree', title: 'Leafy Tree', cat: 'Nature', level: 'Easy',
    steps: [
      { t: 'Draw two lines for the trunk, wider at the bottom.', p: ['M88 182 L94 112', 'M114 182 L106 112'] },
      { t: 'Draw a big bumpy cloud shape for the leaves.', p: ['M62 112 Q40 104 48 82 Q42 56 70 50 Q78 26 104 32 Q130 22 140 48 Q166 54 156 82 Q166 106 140 114 Q120 124 100 114 Q80 124 62 112 Z'] },
      { t: 'Add branches going up from the trunk into the leaves.', p: ['M95 122 L80 100 M80 100 L72 92', 'M106 120 L122 98', 'M100 116 L100 94'] },
      { t: 'Draw a few leaf clusters inside the crown.', p: ['M70 70 q8 -6 14 0', 'M110 52 q8 -6 14 0', 'M128 82 q8 -6 14 0', 'M60 92 q8 -6 14 0'] },
      { t: 'Add apples and bark lines on the trunk.', p: [C(78, 62, 5), C(132, 64, 5), C(116, 92, 5), C(64, 86, 5), 'M97 140 q4 6 0 12 M104 160 q-4 6 0 12'] },
      { t: 'Finish with the ground and grass.', p: ['M30 182 L170 182', 'M60 182 l3 -7 l3 7 M140 182 l3 -7 l3 7 M150 182 l3 -5 l3 5'] },
    ],
  },
  {
    id: 'fish', title: 'Happy Fish', cat: 'Animals', level: 'Easy',
    steps: [
      { t: 'Draw a long oval body.', p: [E(95, 100, 55, 33)] },
      { t: 'Add a tail shaped like a "V" at the right end.', p: ['M148 100 L182 74 L174 100 L182 126 Z'] },
      { t: 'Draw the eye near the front with a dark pupil.', p: [C(64, 92, 7), F(C(65, 92, 3))] },
      { t: 'Add a smiling mouth and a curved gill line.', p: ['M42 106 Q48 110 54 105', 'M80 79 Q90 100 80 121'] },
      { t: 'Draw a fin on top and a smaller one at the bottom.', p: ['M84 68 Q100 46 122 71', 'M96 132 Q106 148 118 130'] },
      { t: 'Add scales with small "U" curves.', p: ['M96 88 q6 7 12 0', 'M110 98 q6 7 12 0', 'M96 106 q6 7 12 0', 'M124 88 q6 7 12 0', 'M124 108 q6 7 12 0'] },
      { t: 'Finish with bubbles coming from the mouth.', p: [C(30, 72, 5), C(22, 54, 3.5), C(32, 40, 2.5)] },
    ],
  },
  {
    id: 'owl', title: 'Wise Owl', cat: 'Animals', level: 'Medium',
    steps: [
      { t: 'Draw an egg shape for the body.', p: [E(100, 115, 50, 60)] },
      { t: 'Add pointy ear tufts on top of the head.', p: ['M62 78 L64 46 L86 64', 'M114 64 L136 46 L138 78'] },
      { t: 'Draw two big eyes with circles around them.', p: [C(80, 94, 18), C(120, 94, 18), C(80, 94, 9), C(120, 94, 9)] },
      { t: 'Fill the pupils and add a small triangle beak.', p: [F(C(80, 94, 6)), F(C(120, 94, 6)), 'M94 110 L106 110 L100 123 Z'] },
      { t: 'Draw the wings along the sides.', p: ['M53 112 Q40 150 70 166', 'M147 112 Q160 150 130 166'] },
      { t: 'Add little "V" feathers on the belly.', p: ['M86 136 l5 5 l5 -5', 'M104 136 l5 5 l5 -5', 'M95 148 l5 5 l5 -5', 'M80 152 l5 5 l5 -5', 'M110 152 l5 5 l5 -5'] },
      { t: 'Finish with a branch and toes.', p: ['M40 176 L165 176 M40 182 L165 182', 'M84 170 v10 M90 170 v10 M110 170 v10 M116 170 v10'] },
    ],
  },
  {
    id: 'rocket', title: 'Space Rocket', cat: 'Vehicles', level: 'Easy',
    steps: [
      { t: 'Draw the body: a tall shape with a pointed nose.', p: ['M100 28 Q132 60 125 130 L75 130 Q68 60 100 28 Z'] },
      { t: 'Add a round window with a double ring.', p: [C(100, 80, 14), C(100, 80, 9)] },
      { t: 'Draw fins on both sides at the bottom.', p: ['M76 104 L54 142 L77 131', 'M124 104 L146 142 L123 131'] },
      { t: 'Add the engine nozzle.', p: ['M86 130 L82 142 L118 142 L114 130'] },
      { t: 'Draw flames with an inner flame.', p: ['M85 142 Q90 170 100 186 Q110 170 115 142', 'M93 142 Q97 160 100 168 Q103 160 107 142'] },
      { t: 'Finish with stars around the rocket.', p: ['M40 50 v10 M35 55 h10', 'M160 40 v10 M155 45 h10', 'M150 110 v8 M146 114 h8', 'M38 120 v8 M34 124 h8'] },
    ],
  },
  {
    id: 'flower', title: 'Six-Petal Flower', cat: 'Nature', level: 'Easy',
    steps: [
      { t: 'Draw a circle for the centre of the flower.', p: [C(100, 78, 14)] },
      { t: 'Draw six petals around the centre, evenly spaced.', p: [0, 60, 120, 180, 240, 300].map(a => petal(100, 78, a - 90, 14, 40, 15)) },
      { t: 'Draw a curved stem going down.', p: ['M100 118 Q94 150 100 188'] },
      { t: 'Add two leaves on the stem.', p: ['M98 145 Q70 128 62 148 Q82 158 98 145', 'M100 165 Q130 148 140 166 Q120 176 100 165'] },
      { t: 'Add seeds in the centre and veins on the leaves.', p: [F(C(96, 74, 2)), F(C(104, 76, 2)), F(C(99, 83, 2)), 'M96 146 L70 146', 'M102 164 L132 165'] },
    ],
  },
  {
    id: 'mug', title: 'Coffee Mug', cat: 'Objects', level: 'Easy',
    steps: [
      { t: 'Draw a flat oval for the opening of the mug.', p: [E(95, 60, 40, 10)] },
      { t: 'Draw the sides and a curved bottom.', p: ['M55 60 L60 150 Q95 166 130 150 L135 60'] },
      { t: 'Add the handle with an outer and inner curve.', p: ['M133 80 Q170 80 165 110 Q160 136 131 128', 'M134 92 Q154 92 152 110 Q150 122 132 118'] },
      { t: 'Draw the coffee line inside the opening.', p: ['M60 63 Q95 74 130 63'] },
      { t: 'Add a heart on the mug and steam curls.', p: ['M95 112 C95 100 78 100 80 112 C82 122 95 128 95 132 C95 128 108 122 110 112 C112 100 95 100 95 112', 'M80 44 q-8 -10 0 -20 q8 -10 0 -20', 'M108 44 q-8 -10 0 -20 q8 -10 0 -20'] },
    ],
  },
  {
    id: 'mountains', title: 'Mountain Landscape', cat: 'Nature', level: 'Medium',
    steps: [
      { t: 'Draw the horizon line across the page.', p: ['M10 150 L190 150'] },
      { t: 'Draw a big mountain and a smaller one behind it.', p: ['M20 150 L80 60 L140 150', 'M122 117 L145 85 L190 150'] },
      { t: 'Add zig-zag snow caps on the peaks.', p: ['M68 78 L74 86 L80 78 L86 86 L92 78', 'M137 96 L141 102 L145 96 L149 102 L153 96'] },
      { t: 'Draw the sun with short rays.', p: [C(160, 40, 13), 'M160 20 v-8 M180 40 h8 M174 26 l6 -6 M146 26 l-6 -6 M174 54 l6 6'] },
      { t: 'Draw a winding river coming towards you.', p: ['M72 150 Q92 165 82 175 Q72 188 96 200', 'M90 150 Q112 165 102 175 Q94 188 124 200'] },
      { t: 'Add pine trees on the left.', p: ['M24 178 L32 156 L40 178 Z M32 178 v6', 'M42 190 L51 164 L60 190 Z M51 190 v6', 'M140 178 L148 158 L156 178 Z M148 178 v6'] },
      { t: 'Finish with birds in the sky.', p: ['M40 40 q5 -5 10 0 q5 -5 10 0', 'M64 28 q4 -4 8 0 q4 -4 8 0'] },
    ],
  },
  {
    id: 'face', title: 'Face Proportions', cat: 'People', level: 'Medium',
    steps: [
      { t: 'Draw an egg-shaped oval for the head (narrower at the chin).', p: ['M100 33 C140 33 150 70 148 100 C146 135 125 158 100 158 C75 158 54 135 52 100 C50 70 60 33 100 33 Z'] },
      { t: 'Draw light guide lines: a vertical centre line and the eye line exactly halfway down.', p: [G('M100 33 L100 158'), G('M52 96 L148 96')] },
      { t: 'Add guides for the nose (halfway between eyes and chin) and the mouth (a third below the nose).', p: [G('M64 126 L136 126'), G('M74 138 L126 138')] },
      { t: 'Draw almond-shaped eyes. The gap between them is one eye wide.', p: ['M68 96 Q79 87 90 96 Q79 102 68 96 Z', 'M110 96 Q121 87 132 96 Q121 102 110 96 Z', F(C(79, 95.5, 4)), F(C(121, 95.5, 4))] },
      { t: 'Draw the eyebrows slightly above the eyes.', p: ['M66 85 Q79 78 92 84', 'M108 84 Q121 78 134 85'] },
      { t: 'Draw the nose on the nose line.', p: ['M97 101 L93 122 Q100 129 107 122', 'M92 124 q-3 -2 -2 -5 M108 124 q3 -2 2 -5'] },
      { t: 'Draw the lips on the mouth line.', p: ['M86 138 Q93 134 100 136 Q107 134 114 138', 'M86 138 Q100 147 114 138'] },
      { t: 'Ears go between the eye line and the nose line.', p: ['M52 96 Q41 100 45 113 Q49 126 56 124', 'M148 96 Q159 100 155 113 Q151 126 144 124'] },
      { t: 'Add hair and the neck to finish.', p: ['M52 92 Q46 38 100 30 Q154 38 148 92 Q140 60 110 54 Q80 52 62 70 Q55 80 52 92', 'M80 152 L78 186 M120 152 L122 186'] },
    ],
  },
  {
    id: 'eye', title: 'Realistic Eye', cat: 'People', level: 'Hard',
    steps: [
      { t: 'Draw an almond shape. The top curve is higher than the bottom.', p: ['M40 100 Q100 55 160 100 Q100 132 40 100 Z'] },
      { t: 'Draw a circle for the iris. The top of it hides under the eyelid.', p: ['M79.2 86 A24 24 0 1 0 120.8 86'] },
      { t: 'Fill the pupil and leave a small highlight.', p: [F(C(100, 98, 10)), C(108, 90, 4)] },
      { t: 'Draw the crease of the upper eyelid.', p: ['M44 92 Q100 44 158 90'] },
      { t: 'Add eyelashes curving outwards along the top lid.', p: ['M56 89 q-4 -8 -10 -10', 'M70 79 q-3 -9 -7 -13', 'M86 73 q-1 -10 -4 -14', 'M102 71 q1 -10 1 -15', 'M118 73 q3 -9 6 -13', 'M134 80 q5 -8 10 -11', 'M148 90 q6 -6 12 -7'] },
      { t: 'Draw lines from the pupil to the edge of the iris for texture.', p: ['M100 88 L100 76', 'M90 94 L80 88', 'M110 94 L120 88', 'M91 104 L81 110', 'M109 104 L119 110', 'M100 108 L100 120'] },
      { t: 'Finish with the eyebrow above.', p: ['M35 60 Q100 24 170 62 Q100 38 35 60 Z'] },
    ],
  },
  {
    id: 'car', title: 'Simple Car', cat: 'Vehicles', level: 'Medium',
    steps: [
      { t: 'Draw the body of the car with a rounded roof.', p: ['M25 130 L25 106 Q28 95 48 92 L70 70 Q78 62 98 62 L128 62 Q142 62 150 74 L162 92 Q178 95 178 108 L178 130 Z'] },
      { t: 'Draw two wheels with hubs.', p: [C(60, 132, 17), C(145, 132, 17), C(60, 132, 7), C(145, 132, 7)] },
      { t: 'Add the windows.', p: ['M58 92 L74 72 Q80 68 95 68 L98 68 L98 92 Z', 'M106 68 L128 68 Q138 68 144 78 L152 92 L106 92 Z'] },
      { t: 'Draw the door line and handle.', p: ['M102 92 L102 126', 'M108 100 h10'] },
      { t: 'Add the head and tail lights.', p: ['M168 100 h10 v8 h-10 Z', 'M25 102 h7 v8 h-7 Z'] },
      { t: 'Finish with the road and motion lines.', p: ['M8 150 L192 150', 'M2 110 h14 M5 120 h10'] },
    ],
  },
  {
    id: 'butterfly', title: 'Butterfly', cat: 'Animals', level: 'Easy',
    steps: [
      { t: 'Draw a thin oval body and a small round head.', p: [E(100, 102, 5, 35), C(100, 61, 7)] },
      { t: 'Add two curly antennae.', p: ['M97 55 Q88 35 80 32', 'M103 55 Q112 35 120 32', C(79, 31, 2.5), C(121, 31, 2.5)] },
      { t: 'Draw the big upper wings.', p: ['M96 86 Q60 40 35 60 Q24 96 96 100', 'M104 86 Q140 40 165 60 Q176 96 104 100'] },
      { t: 'Draw the smaller lower wings.', p: ['M96 104 Q55 110 60 140 Q75 160 97 118', 'M104 104 Q145 110 140 140 Q125 160 103 118'] },
      { t: 'Decorate the wings with circles (keep both sides the same!).', p: [C(60, 72, 9), C(140, 72, 9), C(76, 132, 6), C(124, 132, 6), F(C(60, 72, 4)), F(C(140, 72, 4))] },
    ],
  },
  {
    id: 'penguin', title: 'Baby Penguin', cat: 'Animals', level: 'Easy',
    steps: [
      { t: 'Draw a tall oval for the body.', p: [E(100, 110, 46, 62)] },
      { t: 'Draw a smaller oval for the white belly.', p: [E(100, 124, 30, 44)] },
      { t: 'Add two eyes and rosy cheeks.', p: [F(C(88, 76, 4.5)), F(C(112, 76, 4.5)), C(80, 90, 5), C(120, 90, 5)] },
      { t: 'Draw a small triangle beak.', p: ['M92 86 L108 86 L100 97 Z'] },
      { t: 'Add flippers on both sides.', p: ['M56 100 Q38 132 62 152', 'M144 100 Q162 132 138 152'] },
      { t: 'Draw the feet and the ice it stands on.', p: [E(85, 174, 12, 5), E(115, 174, 12, 5), 'M30 180 L170 180'] },
    ],
  },
  {
    id: 'robot', title: 'Bolt the Robot', cat: 'Cartoon', level: 'Easy',
    steps: [
      { t: 'Draw a rounded square for the head.', p: ['M60 50 h80 q10 0 10 10 v50 q0 10 -10 10 h-80 q-10 0 -10 -10 v-50 q0 -10 10 -10 Z'] },
      { t: 'Add round eyes and a mouth with teeth.', p: [C(82, 80, 10), C(118, 80, 10), F(C(82, 80, 4)), F(C(118, 80, 4)), 'M84 100 h32 v8 h-32 Z M92 100 v8 M100 100 v8 M108 100 v8'] },
      { t: 'Draw an antenna with a ball on top.', p: ['M100 50 L100 32', C(100, 27, 5)] },
      { t: 'Draw the neck and a box body.', p: ['M92 120 v6 M108 120 v6', 'M64 126 h72 v46 h-72 Z'] },
      { t: 'Add arms with claw hands.', p: ['M64 136 L44 160', 'M136 136 L156 160', C(41, 164, 5), C(159, 164, 5)] },
      { t: 'Decorate the chest panel.', p: [C(100, 142, 7), 'M80 158 h40', F(C(82, 166, 2)), F(C(92, 166, 2))] },
      { t: 'Draw the legs and feet.', p: ['M84 172 v16 M116 172 v16', 'M72 188 h22 M106 188 h22'] },
    ],
  },
  {
    id: 'cupcake', title: 'Cupcake', cat: 'Food', level: 'Easy',
    steps: [
      { t: 'Draw the wrapper: wider at the top than the bottom.', p: ['M60 112 L70 172 L130 172 L140 112 Z'] },
      { t: 'Add folds on the wrapper.', p: ['M75 112 L80 172', 'M90 112 L92 172', 'M100 112 L100 172', 'M110 112 L108 172', 'M125 112 L120 172'] },
      { t: 'Draw a fluffy swirl of frosting on top.', p: ['M55 114 Q44 96 66 90 Q60 70 86 70 Q90 50 112 58 Q136 55 132 78 Q156 86 145 114 Z'] },
      { t: 'Put a cherry with a stem on top.', p: [C(108, 50, 9), 'M108 41 Q112 30 120 27'] },
      { t: 'Add sprinkles on the frosting.', p: ['M74 98 l6 -3', 'M96 86 l5 4', 'M120 92 l-6 3', 'M88 104 l6 1', 'M128 104 l4 -5', 'M108 74 l6 2'] },
    ],
  },
  {
    id: 'cube3d', title: '3D Cube', cat: 'Objects', level: 'Medium',
    steps: [
      { t: 'Draw a horizon line and mark two vanishing points on it, far apart.', p: [G('M0 60 L200 60'), F(C(10, 60, 3)), F(C(190, 60, 3))] },
      { t: 'Draw the front vertical edge of the cube.', p: ['M100 100 L100 170'] },
      { t: 'From the top and bottom of the edge, draw light lines to both vanishing points.', p: [G('M100 100 L10 60'), G('M100 100 L190 60'), G('M100 170 L10 60'), G('M100 170 L190 60')] },
      { t: 'Draw the two side edges where the cube should end.', p: ['M58 81 L58 119', 'M142 81 L142 119'] },
      { t: 'Connect the edges along the guide lines to make the two visible faces.', p: ['M58 81 L100 100 L142 81', 'M58 119 L100 170 L142 119'] },
      { t: 'Close the top face using lines towards the opposite vanishing points.', p: ['M58 81 L100 74.5 L142 81'] },
      { t: 'Shade the side away from the light to make it look solid.', p: ['M104 165 L138 122 M110 160 L138 128 M116 152 L138 134 M122 144 L138 140'] },
    ],
  },
];

export const tutorialById = id => TUTORIALS.find(t => t.id === id);
