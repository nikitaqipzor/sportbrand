import { patterns } from "../../scripts/technique/patterns.mjs";

// Regions for the instructional overlay, not measured activity or effort.
export const muscleNames = {
  core: "Корпус",
  back: "Спина",
  hamstring: "Задняя часть бедра",
  triceps: "Трицепсы",
  forearm: "Предплечья",
  chest: "Грудные",
  quad: "Квадрицепсы",
  glute: "Ягодичные",
  biceps: "Бицепсы",
  trap: "Трапеции",
  calf: "Икроножные",
  shoulder: "Дельты",
  adductor: "Приводящие",
  serratus: "Передняя зубчатая",
  foot: "Стопы",
  hipFlexor: "Сгибатели бедра",
};

// A movement template also drives drills with different targets. Only use a
// template for assistance when both the template AND the main region match.
const pairs = {
  chest: {
    chest: "triceps shoulder",
    bench: "triceps shoulder",
    fly: "shoulder",
    push: "triceps shoulder",
    dip: "triceps",
  },
  back: {
    lat: "biceps",
    row: "biceps shoulder",
    bentrow: "biceps shoulder",
    pullup: "biceps",
    reverse: "shoulder",
  },
  shoulder: { press: "triceps", lateral: "trap", waves: "core" },
  triceps: { dip: "chest shoulder", push: "chest", bench: "chest" },
  biceps: { curl: "forearm" },
  quad: {
    squat: "glute",
    legpress: "glute",
    lunge: "glute",
    step: "glute",
    jump: "glute calf",
    bike: "glute",
    route: "glute",
  },
  hamstring: { hinge: "glute", swing: "glute core", clean: "glute" },
  glute: { bridge: "hamstring", hinge: "hamstring", sled: "quad" },
  core: {
    plank: "shoulder",
    sideplank: "shoulder",
    rollout: "back",
    climber: "shoulder",
  },
};

const variants = new Map();
function group(ids, primary, support = "") {
  for (const id of ids) variants.set(id, { primary, support });
}
group([28, 29, 97, 409], "shoulder", "back");
group([73, 77, 560, 561, 575], "adductor");
group([143, 558, 559], "glute");
group([167, 281, 524, 554], "hamstring");
group([101, 260, 531], "serratus", "trap");
group([102, 257, 470], "serratus");
group([296, 500, 501], "back", "trap");
group([553], "hamstring");
group([555, 557], "quad");
group([78, 523, 556], "hipFlexor");
group([583, 584, 585], "calf", "quad");
group([580, 681, 682, 683], "foot");
group([562], "chest");
group([563], "back");
group([565], "shoulder");
group([220, 351, 425, 658], "forearm", "trap core");
group([292, 437, 438, 461, 462], "glute", "hamstring");
group([327, 418, 419, 426, 427, 428, 429, 430, 431], "quad", "glute core");
group([342], "glute", "hamstring shoulder");
group([349], "core", "shoulder glute");
group([432, 433], "glute", "quad hamstring");
group([423, 424, 434, 436, 606], "hamstring", "glute");
group([441, 468, 511], "triceps", "chest shoulder");
group([469], "shoulder", "triceps");
group([503, 504, 505], "back", "biceps");
group([626, 627], "shoulder", "quad glute");
group([499, 668, 669], "forearm", "back");

export function muscleMap(id, focus) {
  const variant = variants.get(id);
  const primary = variant?.primary ?? focus;
  const support = variant?.support ?? pairs[primary]?.[patterns[id]] ?? "";
  return { primary, secondary: support ? support.split(" ") : [] };
}
