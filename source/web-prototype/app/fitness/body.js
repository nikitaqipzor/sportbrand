// Bilateral anatomy: the two halves of a muscle share one keyboard target.
let mapIndex = 0;
const labels = {shoulders: 'Плечи', arms: 'Руки', chest: 'Грудь', abs: 'Пресс и мышцы корпуса', back: 'Спина', legs: 'Ноги', glutes: 'Ягодицы'};

export function bodyMap(side = 'front', selected = '') {
  const rear = side === 'back';
  const active = new Set(Array.isArray(selected) ? selected : [selected]);
  const id = 'ath-anatomy-' + (++mapIndex) + '-';
  const grad = key => 'url(#' + id + key + ')';
  const path = (d, fill, opacity = 1, attrs = '') =>
    '<path d="' + d + '" fill="' + fill + '" opacity="' + opacity + '"' + attrs + '/>';
  const line = (d, color, w = 1, alpha = 1) =>
    path(d, 'none', alpha, ' stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"');
  const pair = content => content + '<g transform="scale(-1 1)">' + content + '</g>';
  const stops = colors => colors.map((c, n) =>
    '<stop offset="' + (100*n/(colors.length-1)) + '%" stop-color="' + c + '"/>').join('');
  const linear = (key, colors, x = 1, y = 0) =>
    '<linearGradient id="' + id + key + '" x2="' + x + '" y2="' + y + '">' + stops(colors) + '</linearGradient>';
  const radial = (key, colors, cx, cy) =>
    '<radialGradient id="' + id + key + '" cx="' + cx + '" cy="' + cy + '" r=".78">' + stops(colors) + '</radialGradient>';
  // Keep the active shape readable over both light skin and dark shorts.
  const defs = [
    radial('skull', ['#edf3ef','#d2deda','#94aca3','#69867c'], '.44','.35'),
    linear('neck', ['#b5c7c1','#9cb0ab','#78948b'], .35,1),
    linear('skin', ['#758f87','#c9d8d2','#a5bbb4','#657f77']),
    radial('belly', ['#e4ece8','#c6d6ce','#99b0a7','#819d92'], '.40','.24'),
    radial('edge', ['#bdcfc8','#a3bcb3','#829e94','#607f76'], '.44','.37'),
    linear('limb', ['#8ba69b','#d1ded7','#bdcec7','#a2b9af','#708e84']),
    linear('flat', ['#d7e4de','#bccfc6','#a2b9ae','#7f9e91'], .2,1),
    linear('activeStem', ['#005a42','#009365','#0bab79','#006746']),
    radial('activebelly', ['#54e5ac','#19c88e','#009866','#007053'], '.40','.24'),
    radial('activeedge', ['#11be85','#00ae77','#008a60','#006546'], '.44','.37'),
    linear('activelimb', ['#006343','#2bd09a','#18be87','#059766','#006346']),
    linear('activeflat', ['#6fe8b4','#21cb95','#04ad79','#00774f'], .2,1),
    linear('fabric', ['#192e2b','#2d4541','#354e48','#263c39','#112824']),
    linear('waist', ['#142a26','#283f3b','#1b312d','#0c231e'], .12,1),
    radial('seat', ['#405a54','#324d48','#253c37','#192d29'], '.49','.40'),
  ].join('');
  const zone = (key, draw) => {
    const yes = active.has(key), mode = yes ? 'active' : '';
    const light = yes ? '#d1ffe4' : '#f8fffb';
    const dark = yes ? '#004b34' : '#37574c';
    const muscle = (d, paint = 'belly') => path(d, grad(mode + paint), 1,
      ' stroke="' + (yes ? '#006243' : '#739084') + '" stroke-width=".92" stroke-linejoin="round"');
    const shade = (d, op = .23) => path(d, dark, op, ' pointer-events="none"');
    const shine = (d, op = .33) => path(d, light, op, ' pointer-events="none"');
    const fibers = (d, w = .8, op = .38) => line(d, light, w, op);
    const seam = (d, w = 1.1, op = .55) => line(d, dark, w, op);
    const base = (d) => path(d, grad(yes ? 'activeStem' : 'skin'));
    return '<g data-zone="' + key + '" role="button" tabindex="0" focusable="true" aria-pressed="' + yes +
      '" aria-label="' + labels[key] + '" style="cursor:pointer;touch-action:manipulation">' +
      pair(draw({muscle, shade, shine, fibers, seam, base, yes})) + '</g>';
  };
  // A small bridge around each articulation prevents exposed seams on rotation.
  const figure = pair(
    path('M-.3 67H17L20 78Q30 87 60 92C83 92 92 107 93 134Q101 149 101 173L107 198Q119 214 121 231L134 275Q136 287 144 298L147 316Q145 341 135 340L125 319 117 295 115 284Q108 268 103 262L90 239Q83 224 84 210L80 198Q68 181 65 164L60 142Q59 158 53 178L47 204 51 236Q60 254 63 292L65 347Q63 383 52 419L50 445Q57 468 54 495L46 541 47 579 56 603 68 622Q63 633 39 631L29 618 27 594 26 560 18 519Q9 498 12 474L17 449Q13 421 11 410L5 367 1 321H-.3Z',grad('skin')) +
    line('M60 141L53 175M60 141L66 165M94 138Q102 158 101 174L107 198M84 210L80 198M12 473L17 450', '#527669',1.3,.68)
  );
  const face = path('M0 2C18 2 27 13 27 32L25 47 20 62 9 73Q0 77-9 73L-20 62-25 47-27 32C-27 13-18 2 0 2Z',grad('skull'),1,' stroke="#76968a" stroke-width="1.4"') +
    pair(path('M24 36Q31 32 29 43L26 51Q21 57 22 49Z','#9ab1a7') +
      line('M27 38Q28 41 25 46','#6a8d82',1.2) +
      (rear ? path('M1 68Q18 61 24 43L22 55 17 68 0 77Z','#587769',.31) :
        path('M24 30Q19 42 20 46Q15 52 12 65L5 72 17 65 21 57 25 42Z','#67867a',.23) +
        path('M8 8Q20 12 23 26Q17 15 8 8Z','#f8fffe',.5))) +
    (rear ? '' : path('M-13 61L-6 64H6L13 61 8 70Q0 73-8 70Z','#f6fffc',.26));
  const neck = pair(
    path('M-.4 52H18Q16 75 25 79L56 92Q34 93 0 108Z',grad('neck')) +
    path('M17 61L17 79 4 98 10 79Z','#44695c',.32) +
    line('M17 62Q19 78 4 98M24 81L13 96','#d0dfd8',1.5,.64)
  );
  const shoulders = zone('shoulders', ({muscle, shine, shade, fibers, seam, base}) =>
    base('M49 93Q84 87 91 116L94 146 73 156Q61 137 57 120Z') +
    muscle(rear ? 'M46 96Q57 88 73 94C94 101 94 127 93 143Q81 135 69 129Q53 121 46 96Z' :
      'M44 95C56 89 74 91 83 100Q94 110 93 143Q82 130 70 128C57 124 52 107 44 95Z') +
    muscle('M64 94C79 96 87 108 89 122L93 144Q85 135 81 124L73 104Z','edge') +
    muscle('M62 125Q76 127 84 139L77 156Q71 150 68 141Z','flat') +
    shade('M50 95Q69 91 79 104L72 100Q60 95 50 95ZM67 129L78 139 75 146Z') +
    shine('M48 96C60 94 71 101 73 116Q66 104 57 104Z') +
    fibers('M53 96Q67 101 73 122M59 96Q76 105 78 128M66 97Q81 105 84 124M70 97Q87 106 88 128') +
    seam('M49 95L59 111M64 126Q72 130 78 135M84 138L93 145')
  );
  const arms = zone('arms', ({muscle, base, shade, shine, fibers, seam}) =>
    base('M62 132L76 125 93 139Q102 158 102 181L109 200C122 213 123 244 128 255L135 280 116 288 92 246Q81 227 84 210L81 201 68 179Z') +
    (rear ?
      muscle('M68 128C78 130 90 137 95 150Q104 165 100 191L98 201Q91 188 89 171C84 154 70 156 68 128Z','limb') +
      muscle('M64 138Q72 133 82 150C92 165 91 181 90 195Q66 182 64 138Z','belly') +
      shade('M76 137Q82 150 87 150L96 179 90 170Q85 159 77 153Z') +
      shine('M71 143Q71 165 84 182L82 161Z') +
      fibers('M69 148Q73 171 85 181M82 151Q87 170 87 179M88 145Q96 162 98 185') :
      muscle('M81 132Q97 141 101 178L99 196Q89 189 86 171Z','edge') +
      muscle('M63 140Q69 147 72 154L85 189 84 201Q71 185 67 169Z','edge') +
      muscle('M70 134Q82 129 90 152C96 174 93 187 95 198C87 191 78 184 72 166Q67 145 70 134Z','limb') +
      shine('M74 138Q84 142 86 168L84 178Q73 157 74 138Z') +
      fibers('M72 141Q71 166 88 184M78 138Q88 159 89 183M84 144Q90 156 92 169') +
      seam('M72 165Q76 181 93 197M93 186L94 194')
    ) +
    muscle('M85 188Q90 194 94 197L102 190 106 208 93 216 84 205Z','flat') +
    muscle('M98 189C115 195 118 214 122 237L133 277 123 265C116 245 98 228 98 189Z','limb') +
    muscle('M89 204C104 215 108 242 119 264L122 282C110 265 82 235 84 216Z','edge') +
    muscle('M90 202Q101 200 110 222L119 253 128 280 122 284Q112 251 103 242Q88 224 90 202Z','flat') +
    shade('M85 208Q89 201 104 203L94 207 90 221Z') +
    shine('M105 201Q114 206 117 228L120 242 112 224Z') +
    fibers('M87 216Q96 242 113 261M95 211Q101 228 117 259M101 211L122 264M108 207Q119 235 125 266') +
    seam('M87 206Q94 200 101 204M112 253L123 280M121 254L130 279') +
    path('M116 280L132 274C136 286 143 287 146 298L149 315Q151 322 148 324L146 332Q144 338 142 336Q140 344 136 342L134 341Q131 344 129 338L122 313Q121 309 119 311L119 319Q115 327 113 322L112 301Q116 289 116 280Z',grad('skin'),1,' stroke="#668777" stroke-width="1.2"') +
    seam('M119 311L123 303M124 312L129 337M130 309L134 339M136 307L141 335M142 305L147 324M119 284L129 281',1,.65) +
    (rear ? fibers('M121 287L125 305M125 285L131 303M128 285L139 302',1.6) :
      seam('M118 300Q126 297 132 305M126 289Q132 296 143 299',1,.45))
  );
  const torso = rear ?
    zone('back', ({base, muscle, shade, shine, fibers, seam}) =>
      base('M-.3 75L16 68Q22 81 47 88L61 92 66 138 51 182Q43 218 51 240H-.3Z') +
      muscle('M1 77L15 68Q19 81 35 85L57 93Q36 96 20 110L5 130Q0 107 1 77Z','flat') +
      muscle('M5 124Q21 96 53 96C49 114 42 115 35 127Q20 156 4 171Z','belly') +
      muscle('M31 111L54 98Q62 105 67 122Q53 113 39 125L27 135Z','limb') +
      muscle('M28 132Q39 118 61 118L64 135Q54 144 35 136Z') +
      muscle('M23 140Q37 126 63 132L57 155Q45 149 23 140Z','flat') +
      muscle('M25 143Q43 150 59 148Q57 166 48 189L46 211 33 224 9 189 2 179Z','belly') +
      muscle('M1 145Q7 164 18 182Q32 207 15 234L3 243Z','limb') +
      muscle('M20 196Q38 214 45 188L50 231 19 244 10 229Z','edge') +
      muscle('M1 183Q13 204 7 239L1 240Z','edge') +
      shade('M2 119Q8 107 29 96L8 122 2 143ZM34 150Q56 162 50 179L56 151ZM16 239L29 211 25 235Z') +
      shine('M26 148L54 153Q49 177 39 189Q29 168 26 148ZM5 92L17 73Q16 86 37 90L15 99Z',.25) +
      fibers('M5 89L17 76M5 96L20 81M5 104L24 85M4 112L31 90M10 137L34 110M10 143L40 106M9 152L43 112M45 124L59 121M35 131L58 124M34 136L55 131M40 143L55 139M10 179L26 149M13 187L34 150M19 192L40 155M25 195L48 155M33 198L54 155M12 182Q22 205 11 225M19 186Q27 208 19 223M6 185Q12 206 6 234') +
      seam('M0 82V236M7 140L7 160M29 138Q34 150 48 148M63 125L54 138M20 209L13 234',1.3)
    ) :
    zone('abs', ({base, muscle, shade, shine, fibers, seam}) =>
      base('M-.3 110H61L53 174 47 205 52 241H-.3Z') +
      muscle('M57 133Q58 152 46 189L41 217Q30 193 28 155Z','edge') +
      muscle('M21 152Q35 145 58 144L47 157 30 167Z','flat') +
      muscle('M26 164L54 155 47 170 32 178Z','flat') +
      muscle('M30 177L49 168 44 183 35 191Z','flat') +
      muscle('M22 158Q36 172 38 188L33 224 19 213Z','limb') +
      muscle('M39 185Q48 175 51 167L47 208Q51 227 47 237L22 241Q31 223 39 185Z','flat') +
      muscle('M2 150L16 147Q26 149 26 158L24 167Q13 165 2 166Z') +
      muscle('M2 169Q12 166 24 169L25 184Q14 181 2 184Z') +
      muscle('M2 186Q15 182 24 187L23 205Q11 200 2 203Z') +
      muscle('M2 206Q12 204 23 208L17 237 1 250Z','flat') +
      shade('M1 160Q9 155 23 155L20 146 2 147ZM23 206Q31 190 27 174Q37 186 23 206ZM29 233Q43 214 45 209L47 226Z') +
      shine('M5 172Q16 169 21 173L18 177 8 180ZM3 188Q14 185 20 190L19 194 5 197ZM37 203L44 184 42 203 31 227Z') +
      fibers('M27 156L50 147M30 167L49 160M34 179L45 173M37 193L47 177M34 205L47 186M32 217L44 198M27 229L45 211M4 211L4 241M11 211L7 236M17 211L12 235') +
      seam('M0 146V199M0 208L0 241M1 204L1 205M34 217L22 238M47 226L30 242',1.4) +
      path('M-.3 201Q5 202 0 206Z','#3c5b51',.6)
    ) +
    zone('chest', ({base, muscle, shade, shine, fibers, seam}) =>
      base('M-.3 99L48 93 65 123 58 142Q39 151 0 150Z') +
      muscle('M2 101Q19 91 47 94Q57 107 64 126Q59 122 53 122Q28 102 3 115Z','flat') +
      muscle('M3 108C18 98 36 100 50 111L65 127Q56 130 51 140C41 153 23 154 7 148Q2 145 2 137Z') +
      shade('M4 141Q25 149 45 135L60 125 50 140Q32 158 5 145Z') +
      shine('M6 110Q32 99 52 119Q22 109 6 131Z') +
      fibers('M5 112Q32 102 57 121M5 118Q34 110 58 123M5 125Q33 116 57 124M6 132Q37 131 57 125M9 140Q34 142 52 131M14 145Q34 146 48 138',.9,.49) +
      seam('M1 105L1 144M6 147Q34 159 52 139M50 111L64 125',1.25,.61)
    );
  const legs = zone('legs', ({base, muscle, shade, shine, fibers, seam}) =>
    base('M2 303L62 296C67 336 67 378 54 414L51 444Q60 470 50 524L46 553 48 583 29 591 25 556 12 497Q8 478 17 448L10 397 3 342Z') +
    (rear ?
      muscle('M7 309Q33 316 31 357Q24 382 28 403L19 431Q7 377 7 309Z','edge') +
      muscle('M15 309Q37 328 37 358Q35 383 22 410L21 421Q19 386 21 361Z','limb') +
      muscle('M30 306L59 312Q63 362 51 409L49 431Q44 383 38 366L32 337Z','belly') +
      muscle('M53 308Q70 337 61 383L53 410Q60 364 53 308Z','edge') +
      muscle('M37 361L49 422 32 447 22 419Z','flat') +
      shade('M20 395L34 390 29 411 43 401 36 372 30 395ZM39 416Q46 401 50 410L48 428 32 442Z') +
      shine('M40 315L54 318Q56 354 48 383L41 352ZM14 326L23 339 26 380 18 362Z') +
      fibers('M12 325L20 381M22 332Q35 364 24 384M28 331Q37 368 30 387M36 326L46 383M43 324Q53 359 48 390M53 328Q58 366 50 397M40 385L46 415M33 389L25 421') +
      muscle('M19 418Q33 434 46 419L50 445 33 466 17 446Z','edge') +
      muscle('M30 433C23 441 6 457 13 493Q19 513 29 516C35 498 39 452 30 433Z','limb') +
      muscle('M40 432Q51 437 55 464C58 491 47 509 40 507Q30 493 35 462Z','belly') +
      muscle('M15 501Q28 522 33 497Q39 514 53 494L44 551 45 583 33 585 28 540Z','flat') +
      fibers('M24 447Q11 464 23 499M27 446Q21 476 29 505M40 447Q33 471 42 495M44 447Q54 474 45 496M28 520L37 565M40 514L40 569M47 512L42 549') +
      seam('M21 430L32 436 45 427M33 438L33 478M22 512Q32 520 33 500Q38 514 46 506M34 533L37 573') :
      muscle('M5 307L29 316Q32 358 23 373L16 393Q7 364 5 307Z','edge') +
      muscle('M47 304Q62 338 60 372C58 392 48 407 42 417L32 414Q41 365 35 339Z','limb') +
      muscle('M49 311L61 306Q69 350 61 384L53 417 47 420Q55 404 56 369Z','edge') +
      muscle('M24 307L39 310Q51 326 45 359L33 402C23 393 17 375 17 349Z','belly') +
      muscle('M12 364Q23 368 32 393L30 420C21 426 14 415 12 402Z','limb') +
      muscle('M32 402L44 375Q54 360 58 337L52 386Q47 409 39 415Z','flat') +
      shade('M7 308L58 307 56 327 36 330 12 323ZM24 381L32 398 42 370 37 410 26 407Z') +
      shine('M25 327L40 330 35 363 30 378 24 354ZM48 356L56 342 50 382 43 389Z') +
      fibers('M9 327Q12 352 16 364M18 326L22 364M24 335L30 383M30 331L34 378M39 329L36 370M49 327Q50 357 42 375M59 321Q64 366 55 388M18 377L23 408M21 379L29 409M47 387L39 408') +
      muscle('M20 411Q33 403 47 411L52 426Q45 440 34 448L19 438Z','edge') +
      muscle('M24 417Q34 411 45 417L42 434 34 441 26 433Z','flat') +
      muscle('M19 434Q27 443 33 466L30 531C20 516 7 488 13 463Z','edge') +
      muscle('M47 432Q57 458 55 485L46 546 43 568 35 500 38 462Z','limb') +
      muscle('M25 435Q37 445 42 435L37 493 42 565 32 579Q26 520 24 499Z','belly') +
      muscle('M19 443Q25 453 24 493L31 540Q9 494 14 468Z','flat') +
      shine('M26 419L41 418 37 428 29 430ZM28 448L34 451 32 492 36 534 30 514Z') +
      shade('M22 432L34 442 47 428 43 444 32 450ZM22 498L34 549 28 541Z') +
      fibers('M17 450L18 480M21 451L22 489M43 453L40 490M47 452Q52 479 43 516M53 467L49 504M29 455L35 552M34 452L34 507') +
      seam('M23 411Q34 417 44 410M28 435Q32 440 38 436M28 459L37 564M45 531L42 561')
    ) +
    (rear ?
      path('M28 559Q34 566 45 557L46 580Q51 598 58 607L66 616Q68 621 61 625L49 634Q34 638 28 628L27 605 29 579Z', grad('skin'),1,' stroke="#739485" stroke-width="1.2"') +
      muscle('M30 598Q38 593 47 600L51 621Q49 633 39 631Q29 631 30 617Z','edge') +
      fibers('M33 568L35 593M40 567L41 591M47 596L54 613') :
      path('M27 554L46 553 47 575Q53 582 48 589C52 601 74 617 71 623Q70 626 66 625Q65 629 61 628Q59 632 54 630Q52 634 46 631Q39 636 35 631L32 619C25 607 27 599 28 592Q23 588 27 578Z',grad('skin'),1,' stroke="#759486" stroke-width="1.2"') +
      shine('M29 590L36 579 45 599 51 613 34 607Z') +
      seam('M31 584L39 609 44 622 46 631M39 589L56 618 54 630M46 597L60 617 61 628M47 578L45 587M56 607L65 618 66 625M33 620Q47 614 60 617',.95)
    )
  );
  const shorts = pair(
    path('M-.3 234L50 228Q62 261 63 285L66 322Q48 334 4 330L0 315Z',grad('fabric'),1,' stroke="#1b3530" stroke-width="1.4"') +
    path('M49 236Q60 269 62 319L54 322Q53 266 44 241Z','#839e95',.28) +
    line('M47 236Q56 272 58 318M6 326Q44 330 63 319','#94b1a9',.9,.68) +
    line('M4 246Q28 253 41 244M52 247L54 271M3 310L5 328','#0d2420',1.1) +
    path('M5 316L29 297 9 318 17 315 9 324Z','#112a26',.65) +
    path('M56 280L46 310 52 281 46 288Z','#091e1b',.48) +
    (rear ? '' :
      path('M5 252L36 257 4 260 9 278 38 272 8 285 3 309Z','#0b211e',.45) +
      line('M39 246L55 269M3 238L5 286L1 300','#101f1d',1.4) +
      line('M40 246L55 267M17 283L39 273M18 259L43 255','#647d74',.9,.76))
  );
  const seat = !rear ? '' : zone('glutes', ({yes,muscle,shade,shine,fibers,seam,base}) => {
    const d = 'M2 255Q21 241 47 239Q61 250 62 279C62 296 56 308 34 309C12 310 3 308 2 300Z';
    return (yes ? muscle(d) : path(d,grad('seat'),1,' stroke="#1b322c" stroke-width="1.1"')) +
      shade('M5 292C23 310 50 301 61 285Q58 309 33 308Q9 307 5 301Z') +
      shine('M9 261Q30 245 46 246L51 258Q27 258 9 273Z',yes?.27:.06) +
      fibers('M7 263L37 246M8 269L46 249M6 278Q26 262 51 254M9 286Q31 268 54 262M14 293L55 272M24 297L56 283',.95,yes?.53:.065) +
      seam('M4 253L4 299Q8 308 23 308',1.1,.53);
  });
  const belt = path('M-50 226Q0 241 50 226L53 242Q0 255-53 242Z',grad('waist'),1,' stroke="#17352c" stroke-width="1.2"') +
    line('M-49 230Q0 244 49 230M-51 240Q0 252 51 240','#79958f',.95,.63) +
    (rear ? path('M-9 238H9V245H-9Z','#132824') + path('M-5 243L-2 239H0L-2 243ZM0 243L3 239H5L3 243Z','#acd7bf') :
      line('M-1 240C-13 245-6 253-2 240L-5 262M1 240C13 245 6 253 2 240L5 258','#b2c9bf',1.6));
  const view = rear ? 'вид со спины' : 'вид спереди';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="-152 0 304 636" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Мышцы, ' + view + '" style="display:block;overflow:visible">' +
    '<defs>' + defs + '</defs>' + figure + neck + torso + arms + shoulders + legs + shorts + seat + belt + face + '</svg>';
}
