import { createCanvas } from "@napi-rs/canvas";
import { patterns } from "./patterns.mjs";
const W = 512,
  H = 352,
  canvas = createCanvas(W, H),
  c = canvas.getContext("2d");
const mint = "#bcfa77",
  skin = "#ffc599",
  shirt = "#e0f4ed",
  pant = "#416880",
  ink = "#102f2b",
  steel = "#6d9c96",
  faint = "#305952",
  white = "#f4fff9",
  ball = "#ff9c53";
const { sin, cos, PI, sqrt, hypot, max, abs } = Math;
function add([x, y], dx, dy) {
  return [x + dx, y + dy];
}
function vec(p, d, a) {
  return add(p, d * sin((a * PI) / 180), d * cos((a * PI) / 180));
}
function joint(a, b, l, sign = 1) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    r = hypot(dx, dy) || 1,
    h = sign * sqrt(max(0, l * l - (r * r) / 4));
  return add(a, dx / 2 + (h * dy) / r, dy / 2 - (h * dx) / r);
}
function line(a, b, w, color) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(...a);
  c.lineTo(...b);
  c.stroke();
}
function dot(p, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(...p, r, 0, 2 * PI);
  c.fill();
}
function ring(p, r, w, color) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.arc(...p, r, 0, 2 * PI);
  c.stroke();
}
function text(s, x, y, size, color = white, bold = false, limit = 475) {
  c.font = (bold ? "bold " : "") + size + "px Arial";
  c.textAlign = "center";
  c.fillStyle = color;
  c.fillText(s, x, y, limit);
}
function path(ps, w, col) {
  for (let i = 1; i < ps.length; i++) line(ps[i - 1], ps[i], w, col);
}
function orb(p, r = 14) {
  dot(p, r, ball);
  line(add(p, -r, 0), add(p, r, 0), 1.6, ink);
  line(add(p, 0, -r), add(p, 0, r), 1.6, ink);
}
function bench(x, y, w) {
  line([x, y], [x + w, y], 11, steel);
  for (const i of [x + 8, x + w - 8]) line([i, y + 6], [i, 271], 5, faint);
}
function label(s) {
  const lines = [""];
  c.font = "16px Arial";
  for (const word of s.split(" ")) {
    if (c.measureText(lines.at(-1) + " " + word).width > 475) lines.push(word);
    else lines[lines.length - 1] = (lines.at(-1) + " " + word).trim();
  }
  lines.forEach((s, i) =>
    text(s, 256, 318 + (i - (lines.length - 1) / 2) * 18, 16),
  );
}
export function paint([id, sec, name, target, , , tech], frame) {
  const kind = patterns[id],
    u = frame / 48,
    theta = u * 2 * PI,
    t = (1 - cos(theta)) / 2,
    f = sin(theta * 2);
  const is = (...a) => a.includes(kind),
    has = (...a) => a.includes(id);
  c.lineCap = c.lineJoin = "round";
  c.fillStyle = ink;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 7; j++) dot([16 + i * 32, 62 + j * 32], 1, faint);
  text(name.replace(/\s+\([^)]*\)$/, ""), 256, 29, 20, white, true);
  line([21, 46], [491, 46], 1, faint);
  line([22, 282], [490, 282], 3, faint);
  line([22, 282], [22 + 468 * u, 282], 3, mint);
  dot([22 + 468 * u, 282], 4, mint);
  label(tech);
  c.save();
  c.beginPath();
  c.rect(0, 47, W, 231);
  c.clip();
  if (
    is(
      "course",
      "route",
      "pool",
      "mobility",
      "massage",
      "ankle",
      "wrist",
      "neck",
      "breath",
    )
  ) {
    diagram(kind, id, t, u, theta, target);
    c.restore();
    return canvas;
  }
  c.translate(256, 267);
  const scale =
    is(
      "press",
      "shoot",
      "arc",
      "tricep",
      "jump",
      "lateral",
      "clean",
      "reach",
      "pullup",
      "lat",
    ) || has(165, 170, 178, 187, 222, 369, 377, 661, 662)
      ? 0.84
      : 0.97;
  c.scale(scale, scale);
  c.translate(-256, -267);
  line([95, 275], [417, 275], 2, faint);
  const front =
    is(
      "lateral",
      "reverse",
      "fly",
      "side",
      "spread",
      "abduct",
      "rotation",
      "chop",
      "twist",
      "reach",
      "rope",
      "dribble",
      "waves",
    ) || has(30, 31, 503, 505, 506, 507);
  let hip = [242, 172],
    lean = 0,
    torso = 65;
  let legs = [],
    arms = [];
  const leg = (i, a, b) => {
    let knee = vec(hip, 46, a);
    legs[i] = [knee, vec(knee, 46, b)];
  };
  const foot = (i, p, sign = 1) => {
    legs[i] = [joint(hip, p, 46, sign), p];
  };
  const arm = (i, a, b) => {
    let elbow = vec(S, 32, a);
    arms[i] = [elbow, vec(elbow, 32, b)];
  };
  const hand = (i, p, sign = -1) => {
    arms[i] = [joint(S, p, 32, sign), p];
  };
  const seated =
    (is("chest") && id < 8) ||
    is("legcurl", "extend", "lat", "spread", "legpress") ||
    has(
      20,
      21,
      22,
      23,
      24,
      33,
      34,
      43,
      84,
      88,
      107,
      251,
      394,
      413,
      414,
      542,
      674,
      800,
    );
  if (seated) {
    hip = [226, 217];
    bench(197, 231, 57);
    if (is("chest", "lat", "press", "curl"))
      line([206, 227], [206, 149], 9, steel);
  }
  if (front) hip[0] = 256;
  if (is("squat") || id === 626) {
    const b = has(455, 706) ? 1 : t;
    hip = [242 - 31 * b, 173 + 44 * b];
    lean = b * 23;
    foot(0, [244, 264]);
    foot(1, [250, 264]);
    if (id === 429) bench(170, 231, 52);
  } else if (is("lunge") || id === 627) {
    hip = [242, 196 + t * 32];
    lean = 9;
    foot(0, [296, 264]);
    foot(1, [195, 262], 1);
    if (has(65, 128, 422, 459)) {
      foot(1, [173, 218]);
      bench(146, 233, 40);
    }
  } else if (is("step")) {
    hip = [243 + 22 * t, 184 - 46 * t];
    foot(0, [278, 212]);
    foot(1, [221 + 36 * t, 264 - 49 * t]);
    bench(263, 224, 62);
  } else if (is("side")) {
    hip = [256 + 45 * t, 188 + 37 * t];
    foot(0, [319, 264]);
    foot(1, [193, 264], -1);
    lean = 13 * t;
  } else if (is("hinge", "bentrow", "kickback", "clean", "swing")) {
    const p = is("hinge") ? t : is("clean", "swing") ? 1 - t : 0.88;
    hip = [
      237 - 32 * p,
      173 + (has(323, 324, 326, 432, 433, 640) ? 35 : 14) * p,
    ];
    lean = 62 * p;
    foot(0, [242, 264]);
    foot(1, [236, 264]);
    if (has(424, 606)) leg(1, -64 * p, -64 * p);
  } else if (is("calf") && !seated) {
    hip[1] -= 9 * t;
    leg(0, 0, 0);
    leg(1, 0, 0);
  } else if (is("jump", "rope")) {
    const h = is("rope") ? 15 : 39;
    hip[1] += 17 * (1 - t) - h * t;
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      if (is("jump")) foot(i, [242 + side * 6, 264 - h * t]);
      else
        leg(
          i,
          side * (5 + (id === 303 ? 18 * t : 0)) +
            (has(299, 301, 302, 318) ? side * f * 30 : 0),
          side * 6,
        );
    }
  } else if (
    is("walk", "sled", "waves", "dribble", "shoot", "pass") &&
    !seated
  ) {
    const stride = is("walk", "sled") ? sin(theta * 2) : 0;
    hip[1] = is("dribble", "waves")
      ? 192
      : is("shoot")
        ? 195 - 37 * t
        : 180 + abs(stride) * 4;
    lean = is("sled") ? 31 : is("dribble") ? 5 : 4;
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      foot(
        i,
        [
          hip[0] + side * (front ? 34 : 16) + side * stride * 21,
          264 -
            max(0, side * cos(theta * 2)) * abs(stride) * 11 -
            (is("shoot") ? 15 * t : 0),
        ],
        front ? side : 1,
      );
    }
  } else if (is("pullup", "hangleg", "dip")) {
    const pull = has(499, 668, 669)
      ? 0
      : has(500, 501, 296)
        ? t * 0.2
        : id === 506
          ? 1 - t
          : id === 507
            ? 1
            : t;
    hip[1] = is("dip")
      ? 152 + 29 * (id === 512 ? 0 : t)
      : is("hangleg")
        ? 181
        : 181 - 51 * pull;
    torso = 57;
    if (is("dip") || has(235, 513)) line([204, 151], [282, 151], 6, steel);
    else line([175, 61], [310, 61], 6, steel);
    for (let i = 0; i < 2; i++) {
      if (is("hangleg"))
        leg(
          i,
          id === 513 ? 90 : (id === 510 ? 145 : 100) * t,
          id === 513 ? 90 : has(233, 235, 508) ? 0 : 95 * t,
        );
      else leg(i, 6, -32);
    }
  } else if (
    is(
      "push",
      "plank",
      "climber",
      "rollout",
      "quad",
      "back",
      "sideplank",
      "pronecurl",
    )
  ) {
    const q = is("push") ? (has(257, 470) ? 0.18 * t : t) : 0;
    const quad = is("quad") || has(211, 212, 477);
    hip = [
      231,
      quad
        ? 211
        : has(469, 382)
          ? 170 + 12 * q
          : is("back", "pronecurl")
            ? 248
            : 220 + 22 * q,
    ];
    lean = quad
      ? 90
      : is("pronecurl")
        ? 90
        : is("back")
          ? 90 - 13 * t
          : has(469, 382)
            ? 120 + 18 * q
            : has(198, 203, 204, 474)
              ? 84
              : 74 + 14 * q;
    if (id === 466) {
      hip[1] -= 25;
      lean = 58;
      bench(276, 218, 74);
    }
    if (is("rollout")) {
      hip[1] = 181 + 41 * t;
      lean = 34 + 51 * t;
    }
    for (let i = 0; i < 2; i++) {
      if (quad) {
        leg(i, 0, -90);
        if (!i && has(144, 160, 209, 210, 295, 472)) leg(i, -90 * t, -90);
        if (id === 143 && !i) leg(i, -42 * t, -90);
      } else if (is("pronecurl")) leg(i, -90, -90 - 76 * t);
      else if (is("climber")) {
        const p = i ? t : 1 - t;
        legs[i] = [
          [190 + 84 * p, 240],
          [151 + 81 * p, 261],
        ];
      } else if (has(467, 205, 207, 214))
        legs[i] = [
          [191, 260],
          [146, 245],
        ];
      else leg(i, -lean, -lean);
    }
  } else if (
    is(
      "bridge",
      "backleg",
      "deadbug",
      "crunch",
      "bench",
      "skull",
      "clams",
      "crab",
    )
  ) {
    const raised = is("bench", "skull") && !has(399, 442, 346);
    hip = [246, raised ? 211 : 250];
    lean = -90;
    if (raised) {
      bench(144, 225, 122);
      lean = has(397, 440) ? -60 : -90;
    }
    if (is("crunch")) lean = -90 + 33 * t;
    if (is("bridge", "crab")) {
      hip[1] -= is("crab") ? 44 + 6 * f : 42 * t;
      lean = -90 - (is("crab") ? 34 : 36 * t);
    }
    for (let i = 0; i < 2; i++) {
      if (is("backleg")) {
        const a = has(247, 248)
          ? 102 + 18 * (i ? f : -f)
          : has(196, 197)
            ? 111 + 6 * f
            : 102 + 64 * t;
        leg(i, a, has(194, 226, 548, 558) ? 90 : a);
      } else if (is("deadbug"))
        leg(i, 180 - 67 * (i ? t : 1 - t), 90 + 21 * (i ? t : 1 - t));
      else if (is("clams"))
        leg(i, 90 + (i ? 0 : 34 * t), id === 136 ? 90 + (i ? 0 : 34 * t) : 38);
      else if (is("bridge") && !i && has(462, 389)) leg(i, 132, 132);
      else if (raised) foot(i, [302, 264]);
      else foot(i, [311 + (is("crab") ? (i ? 1 : -1) * 15 * f : 0), 264]);
    }
  } else if (is("swim")) {
    hip = [248, 169];
    lean = 90;
    line([40, 153], [472, 153], 2, "#67bdbb");
    for (let i = 0; i < 2; i++) {
      const a = has(708, 709)
        ? 0
        : sec === 29 && id >= 733 && id <= 739
          ? 25 * t
          : 12 * f * (id >= 740 || i ? 1 : -1);
      leg(i, -90 + a, -90 + a * 1.5);
    }
  } else if (is("bike")) {
    hip = [222, 153 - (has(860, 881, 897, 898, 907) ? 18 : 0)];
    lean = 46;
    for (const x of [181, 332]) {
      ring([x, 219], 46, 5, steel);
      ring([x, 219], 38, 1, faint);
    }
    const o = [246, 218],
      s = [221, 167],
      h = [309, 157];
    path([[181, 219], o, s, [181, 219]], 4, mint);
    path([s, h, o], 4, mint);
    path([[332, 219], h, [304, 136], [325, 136]], 4, steel);
    line([204, 165], [228, 165], 6, steel);
    ring(o, 14, 3, steel);
    for (let i = 0; i < 2; i++) {
      const p = vec(
        o,
        20,
        ((theta * 180) / PI) * (id === 893 ? 1 : 2) + 180 * i,
      );
      line(o, p, 4, steel);
      foot(i, p);
    }
  }
  if (is("reach")) lean = 24 * t;
  if (is("bend")) lean = 34 * t;
  if (is("legpress")) lean = -28;
  if (is("pullover") && id === 401) {
    lean = -90;
    hip = [244, 212];
    bench(141, 227, 125);
  }
  const S = vec(hip, torso, 180 - lean);
  for (let i = 0; i < 2; i++) {
    const d = i ? -1 : 1;
    if (!legs[i]) {
      if (is("legpress")) {
        foot(i, [263 + 33 * t, 188 - 24 * t]);
        if (!i)
          line(add(legs[i][1], -17, -22), add(legs[i][1], 24, 18), 7, steel);
      } else if (is("extend", "legcurl"))
        leg(i, 90, 87 * (is("extend") ? t : 1 - t));
      else if (is("spread")) leg(i, d * (23 + 43 * (id === 73 ? 1 - t : t)), 0);
      else if (seated) leg(i, 90, 0);
      else if (is("standingcurl") && !i) leg(i, 0, -97 * t);
      else if (is("hip", "abduct", "knee") && !i) {
        const a = is("abduct")
          ? 38 * (id === 77 ? 1 - t : t)
          : is("knee")
            ? 95 * (id === 603 ? 1 : t)
            : has(279, 525)
              ? 57 * f
              : -28 * t;
        leg(i, a, is("knee") ? 0 : a);
      } else leg(i, front ? d * 9 : d * 3, front ? d * 4 : 0);
    }
    if (is("press")) arm(i, 42 + 121 * t, 178 - 8 * t);
    else if (is("lateral", "reverse", "fly")) {
      const a = is("lateral")
        ? (has(38, 117, 392, 487) ? 133 : 90) * t + 5
        : 90;
      if (is("lateral")) arm(i, a * d, (a - 5) * d);
      else {
        const w = is("reverse") ? t : 1 - t;
        arms[i] = [
          add(S, d * (23 + 31 * w), 6),
          add(
            S,
            d * (5 + 76 * w),
            has(8, 9) ? (id === 8 ? 1 : -1) * 30 * t : 0,
          ),
        ];
      }
    } else if (is("rotation")) {
      const v = has(40, 99) ? 1 - t : t;
      arms[i] = [add(S, d * 23, 31), add(S, d * (6 + 42 * v), 26)];
    } else if (is("chest", "pallof"))
      hand(i, add(S, 21 + 42 * (id === 153 ? 1 : t), 5));
    else if (is("row"))
      hand(i, add(S, 62 - 48 * t, has(29, 97, 112) ? -4 : 13 + 11 * t));
    else if (is("bentrow")) hand(i, add(S, -28 * t, 64 - 40 * t), -1);
    else if (is("lat")) hand(i, add(S, 22, -59 + 64 * t));
    else if (is("pullover", "front", "arc")) {
      const a = is("arc")
        ? 165 + 116 * f
        : is("front")
          ? 95 * t
          : id === 401
            ? 265 - 85 * t
            : 157 - 145 * t;
      arm(i, a, a);
    } else if (is("clean")) arm(i, 20 + 13 * t, 12 + 160 * t);
    else if (is("curl")) arm(i, 12, 12 + 137 * t);
    else if (is("down")) arm(i, 7, 98 - 94 * t);
    else if (is("tricep")) arm(i, 185, has(564) ? -43 : -43 - 132 * t);
    else if (is("kickback")) arm(i, -80, -86 * t);
    else if (is("skull")) arm(i, 183, 260 - 80 * t);
    else if (is("shrug")) {
      S[1] -= 4 * t;
      arm(i, 0, 0);
    } else if (is("twist", "chop")) {
      const y = is("chop") ? (has(94, 157, 242) ? 1 : -1) * 43 * f : 16;
      arms[i] = [add(S, d * 26 + 16 * f, 18), add(S, 47 * f, y)];
    } else if (is("swing")) arm(i, -29 + 121 * t, -29 + 121 * t);
    else if (is("bench")) hand(i, add(S, 5, -12 - 51 * t), 1);
    else if (is("push", "plank", "climber", "quad", "sideplank")) {
      if (has(198, 203, 204, 474, 213, 475))
        arms[i] = [
          [S[0], 261],
          [S[0] + 31, 261],
        ];
      else if (!i && has(209, 210, 295, 472, 202)) arm(i, 107 * t, 107 * t);
      else if (id === 200 && !i) hand(i, add(S, -4 * t, 62 - 48 * t));
      else hand(i, [S[0] + 4, id === 466 ? 207 : 260], -1);
    } else if (is("rollout")) {
      hand(i, [S[0] + 43 * t, 248]);
      ring(arms[i][1], 16, 6, mint);
    } else if (is("back")) arm(i, 90 + 11 * t, 90 + 11 * t);
    else if (is("backleg", "bridge", "pronecurl", "clams"))
      arm(i, has(196, 197, 227) ? -105 : 90, has(196, 197, 227) ? -105 : 90);
    else if (is("crab")) hand(i, [171 + (i ? -1 : 1) * 10 * f, 257]);
    else if (is("deadbug"))
      arm(i, 180 + 69 * (i ? t : 1 - t), 180 + 69 * (i ? t : 1 - t));
    else if (is("crunch", "bend")) arm(i, 50, 194);
    else if (is("pullup", "hangleg"))
      hand(
        i,
        has(235, 513) ? [242, 151] : [hip[0] + (front ? d * 39 : 6), 61],
        front ? -d : -1,
      );
    else if (is("dip")) hand(i, [230, 151]);
    else if (is("rope")) arm(i, 20 * d, 34 * d);
    else if (is("swim")) {
      const fixed =
        has(708, 709, 710, 711, 726, 727, 733, 734, 740, 741, 742, 765, 766) ||
        (i && has(715, 716, 728, 743));
      const a = fixed
        ? id === 727 || id === 716
          ? -90
          : 90
        : [718, 719, 720, 732, 747].includes(id)
          ? 25 + 18 * f
          : 90 +
            (id >= 726 && id <= 732 ? 1 : -1) * 360 * u +
            (i && id < 733 ? 180 : 0);
      arm(i, a, a + (fixed ? 0 : 15 * sin(theta)));
    } else if (is("bike")) hand(i, [321, 134]);
    else if (is("pass", "shoot")) {
      const a = is("shoot")
        ? 111 + 48 * t
        : has(355, 356, 804)
          ? 151 - 35 * t
          : id === 357
            ? 172 - 127 * t
            : 19 + 70 * t;
      arm(i, a, is("shoot") ? 175 : has(355, 356, 357, 804) ? a : 151 - 60 * t);
    } else if (is("dribble")) {
      const b =
        i && !has(798, 799)
          ? has(785)
            ? 1
            : -1
          : has(785)
            ? -1
            : has(787, 790, 791, 794)
              ? f
              : d;
      const high = id === 786 ? 35 + 19 * f : 50;
      const p = [
        hip[0] + b * 55,
        S[1] + high + (id === 799 && i ? -f : f) * 12,
      ];
      arms[i] = [add(S, d * 46, 26), p];
      if (!i || has(798, 799))
        orb(
          [
            p[0],
            p[1] +
              14 +
              (236 - p[1]) *
                abs(sin(theta * 2 + (id === 799 && i ? PI / 2 : 0))),
          ],
          13,
        );
    } else if (is("sled")) arm(i, 83, 83);
    else if (is("waves")) arm(i, 40, 80 + 39 * (id === 619 ? f : d * f));
    else if (is("reach") || has(165, 170, 178, 187, 222, 369, 377, 661, 662))
      arm(i, front ? d * 166 : 180, front ? d * 171 : 180);
    else if (is("jump")) arm(i, -45 + 198 * t, -45 + 198 * t);
    else if (
      is("squat", "side", "lunge") ||
      has(221, 352, 376, 643, 644, 660, 663, 664)
    )
      arm(i, 42, 152);
    else
      arm(
        i,
        is("walk") &&
          ![219, 220, 223, 351, 425, 658, 659, 665, 667].includes(id)
          ? 22 * d * f
          : 0,
        0,
      );
  }
  if (
    is(
      "plank",
      "sideplank",
      "back",
      "knee",
      "pullup",
      "pallof",
      "squat",
      "swim",
      "walk",
      "quad",
      "dip",
      "spread",
      "pronecurl",
      "calf",
      "clams",
      "crunch",
    )
  )
    ring(hip, 19 + 9 * t, 2, "#85b299");
  if (has(710, 733)) line([355, 157], [407, 157], 9, mint);
  if (is("rope")) {
    c.beginPath();
    c.ellipse(hip[0], S[1] + 51, 72, abs(cos(theta * 2)) * 115, 0, 0, PI * 2);
    c.strokeStyle = mint;
    c.lineWidth = 2;
    c.stroke();
  }
  if (is("waves"))
    for (let i = 0; i < 2; i++)
      path(
        Array.from({ length: 81 }, (_, j) =>
          add(
            arms[i][1],
            (i ? -1 : 1) * j * 1.75,
            j * 0.55 + sin(j * 0.21 - 4 * theta) * 12,
          ),
        ),
        4,
        mint,
      );
  if (is("sled")) {
    const p = arms[0][1];
    line(p, [p[0] + 30, 257], 6, steel);
    line([p[0], 262], [p[0] + 83, 262], 9, steel);
  }
  if (is("row", "lat", "down") && sec === 1)
    line(arms[0][1], [381, is("row") ? S[1] + 8 : 56], 3, steel);
  if (sec === 2 && is("curl", "press", "front", "lateral"))
    line(legs[0][1], arms[0][1], 3, mint);
  const shoulder = (i) => (front ? add(S, i ? -20 : 20, 0) : S);
  if (is("shoot", "pass")) {
    const p = arms[0][1],
      z = max(0, (t - 0.65) / 0.35);
    orb(add(p, 12 + 132 * z, has(803, 357) ? 89 * z : -46 * sin(z * PI * 0.9)));
  }
  function limb(i) {
    const [k, a] = legs[i],
      [e, h] = arms[i],
      far = i && !front;
    const origin = front ? add(hip, i ? -9 : 9, 0) : hip;
    line(origin, k, 17, far ? "#304c60" : pant);
    line(k, a, 12, far ? "#704f40" : skin);
    line(
      a,
      add(a, front ? (i ? -9 : 9) : is("swim") ? -12 : 12, 4),
      9,
      far ? steel : shirt,
    );
    line(shoulder(i), e, 13, far ? steel : shirt);
    line(e, h, 10, far ? "#936e52" : skin);
    dot(h, 6, far ? "#936e52" : skin);
    if (
      ((sec === 10 || sec === 7 || sec === 11 || sec === 25) &&
        !is("squat", "lunge", "bridge", "hinge")) ||
      (is("hinge") &&
        has(323, 324, 325, 326, 423, 432, 433, 434, 435, 640, 641))
    ) {
      dot(h, sec === 11 ? 15 : 11, "#061b1b");
      ring(h, sec === 11 ? 14 : 10, 2, mint);
      dot(h, 3, steel);
    }
    if (
      !i &&
      is(
        "hinge",
        "squat",
        "lat",
        "row",
        "bentrow",
        "curl",
        "press",
        "extend",
        "chest",
        "bench",
        "side",
        "lunge",
        "front",
        "lateral",
        "down",
        "legcurl",
        "fly",
        "reverse",
        "tricep",
        "hip",
        "abduct",
        "step",
      )
    ) {
      const j = is("squat", "hinge", "side", "lunge", "step")
        ? hip
        : is("extend", "legcurl", "hip", "abduct")
          ? a
          : h;
      ring(j, 10, 2, mint);
    }
  }
  limb(1);
  const neck = vec(S, 9, 180 - lean),
    head = vec(S, 24, 180 - lean);
  line(hip, S, front ? 33 : 26, shirt);
  line(hip, vec(hip, 13, 180 - lean), front ? 33 : 26, pant);
  if (front) line(shoulder(1), shoulder(0), 18, shirt);
  line(S, neck, 12, skin);
  dot(head, 13, skin);
  const hair = vec(head, 5, 180 - lean);
  dot(hair, 11, "#173337");
  if (!front) dot(vec(head, 11, 90 - lean), 3, skin);
  limb(0);
  if (id === 513) ring(legs[0][1], 12 + 7 * t, 2, mint);
  if (id === 564) ring(arms[0][0], 11 + 7 * t, 2, mint);
  if (sec === 11 && is("squat", "lunge", "calf")) {
    dot(S, 19, "#0a1c21");
    ring(S, 18, 2, mint);
    dot(S, 5, steel);
  }
  if (sec === 13) line(arms[0][1], [376, 52], 3, mint);
  c.restore();
  return canvas;
}

function diagram(kind, id, t, u, theta, target) {
  if (["pool", "route", "course"].includes(kind)) {
    const pool = kind === "pool",
      team = id >= 824 && id < 859;
    if (pool) {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 19; j++)
          line(
            [73 + j * 20, 76 + i * 56],
            [87 + j * 20, 76 + i * 56],
            4,
            j % 2 ? steel : "#266a73",
          );
      line([63, 72], [63, 252], 7, shirt);
      line([450, 72], [450, 252], 7, shirt);
    } else if (team) {
      path(
        [
          [85, 80],
          [427, 80],
          [427, 249],
          [85, 249],
          [85, 80],
        ],
        2,
        steel,
      );
      line([256, 80], [256, 249], 2, steel);
      ring([256, 164], 33, 2, steel);
    } else {
      for (let j = 0; j < 6; j++)
        for (const y of [90, 235]) dot([90 + j * 66, y], 6, ball);
    }
    let route = [
      [105, 165],
      [398, 165],
    ];
    if (pool)
      route =
        id < 759
          ? [
              [180, 105],
              [413, 105],
              [434, 125],
              [414, 161],
              [180, 161],
            ]
          : id <= 764
            ? [
                [72, 101],
                [126, 99],
                [194, 153],
                [398, 153],
              ]
            : id === 780
              ? [
                  [95, 211],
                  [340, 211],
                  [393, 167],
                  [340, 108],
                  [180, 108],
                ]
              : route;
    else if ([694, 868].includes(id))
      route = Array.from({ length: 72 }, (_, j) => [
        256 + 145 * sin((j * PI) / 35),
        165 + 63 * sin((j * PI) / 17.5),
      ]);
    else if ([867, 697, 832, 795].includes(id))
      route = [
        [99, 221],
        [177, 109],
        [253, 219],
        [325, 110],
        [409, 219],
      ];
    else if ([695, 841].includes(id))
      route = [
        [132, 115],
        [365, 115],
        [365, 215],
        [132, 215],
        [132, 115],
      ];
    else if ([692, 842].includes(id))
      route = [
        [256, 160],
        [115, 160],
        [397, 160],
        [256, 160],
      ];
    else if ([693, 833].includes(id))
      route = [
        [256, 225],
        [256, 100],
        [130, 100],
        [375, 100],
        [256, 100],
        [256, 225],
      ];
    else if ((id >= 866 && id <= 878) || id === 904)
      route = [
        [121, 220],
        [240, 212],
        [295, 174],
        [314, 101],
        [397, 94],
      ];
    else if (id >= 685 && id <= 690) {
      for (let j = 0; j < 9; j++)
        line([98 + j * 40, 112], [98 + j * 40, 215], 2, steel);
      route = Array.from({ length: 16 }, (_, j) => [
        112 + 19 * j,
        165 + (j % 2 ? 1 : -1) * (id === 689 && j % 4 < 2 ? 64 : 24),
      ]);
    }
    path(route, 3, faint);
    const pos = u * (route.length - 1),
      k = Math.floor(pos),
      a = route[k],
      b = route[k + 1],
      p = a.map((v, i) => v + (b[i] - v) * (pos - k));
    path([...route.slice(0, k + 1), p], 4, mint);
    dot(p, 10, mint);
    ring(p, 16, 2, white);
    if (
      (id >= 850 && id <= 858) ||
      (id >= 883 && id <= 888) ||
      id === 778 ||
      id === 779
    )
      for (let n = 1; n <= 2; n++)
        dot(add(p, -27 * n, team ? n * 28 : 0), 8, steel);
    text("СХЕМА ЗАДАНИЯ", 256, 266, 12, steel, true);
    return;
  }
  const breathe = kind === "breath";
  const radius = 47 + 22 * t;
  if (breathe) {
    ring([256, 151], 76, 1, steel);
    dot([256, 151], radius, "#28554a");
    ring([256, 151], radius, 4, mint);
    text("Дыхание", 256, 157, 17, shirt, true);
  } else {
    const parts =
      kind === "massage"
        ? [
            "Икры",
            "Передняя поверхность бедра",
            "Задняя поверхность бедра",
            "Ягодицы",
            "Приводящие мышцы",
            "Наружная сторона бедра",
            "Широчайшие",
            "Верх спины",
            "Грудной отдел",
            "Стопа",
            "Грудные мышцы",
            "Задняя поверхность плеча",
          ][id - 571]
        : target;
    const s =
      kind === "neck"
        ? "Шея"
        : kind === "wrist"
          ? "Кисть и предплечье"
          : kind === "ankle"
            ? "Стопа и голеностоп"
            : parts;
    text(s, 256, 101, 22, white, true, 410);
    const p = [256, 202];
    if (kind === "massage") {
      line([147, 155], [365, 155], 26, shirt);
      const q = [161 + 190 * t, 192];
      dot(q, 21, mint);
      line(q, vec(q, 17, 540 * t), 4, ink);
    } else if (kind === "mobility") {
      for (let i = 0; i < 3; i++) {
        const p = [173 + 83 * i, 172];
        ring(p, 26, 2, i === Math.floor(u * 3) ? mint : steel);
        text(String(i + 1), p[0], 179, 19, shirt, true);
      }
    } else {
      const angle = kind === "ankle" ? 87 : kind === "neck" ? 169 : 112;
      const v = angle + (id % 2 === 0 ? 1 : -1) * 29 * t;
      line(
        add(p, kind === "neck" ? 0 : -62, kind === "neck" ? 24 : 0),
        p,
        14,
        steel,
      );
      line(p, vec(p, 68, angle), 4, faint);
      line(p, vec(p, 68, v), 13, shirt);
      dot(p, 9, mint);
      dot(vec(p, 68, v), 7, mint);
    }
  }
  text(
    "ОРИЕНТИР  /  " + (breathe ? "РИТМ" : "ЗОНА ВНИМАНИЯ"),
    256,
    257,
    13,
    steel,
    true,
  );
}

