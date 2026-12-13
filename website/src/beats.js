// Le cinque tappe della storia: posizione di camera, punto guardato, rotazione, stato della scena.
// Il soggetto sta sul lato opposto al testo: look spostato a sinistra = soggetto a destra.
export const beats = [
  { name: "Il terreno",   pos: [5.2, 5.6, 7.4], look: [-1.6, 0.1, 0],  yaw: 0,    state: { terrain: 1, plan: 0, house: 0, energy: 0 } },
  { name: "La pianta",    pos: [0.9, 5.2, 3.8], look: [0.9, 0, 0],     yaw: 0,    state: { terrain: 1, plan: 1, house: 0, energy: 0 } },
  { name: "L'edificio",   pos: [0.4, 1.6, 8.4], look: [-1.3, 0.8, 0], yaw: 0.35, state: { terrain: 1, plan: 1, house: 1, energy: 0 } },
  { name: "L'energia",    pos: [-5.2, 3.2, 6.6], look: [2.3, 0.9, 0], yaw: 0.9,  state: { terrain: 1, plan: 1, house: 1, energy: 1 } },
  { name: "La consegna",  pos: [5.8, 2.4, 8.8], look: [2.0, 0.8, 0],  yaw: 0.2,  state: { terrain: 1, plan: 1, house: 1, energy: 1 } },
];
