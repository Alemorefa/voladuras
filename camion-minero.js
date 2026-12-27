/*
 * <camion-minero> — un camión minero entra, vuelca su carga de piedras y se va.
 * Sin dependencias. Atributos (todos opcionales):
 *   fondo="mina | transparente"   escenario completo o solo camión y piedras
 *   tema="oscuro"                 aclara chasis y ruedas para páginas de fondo oscuro
 *   color="#f2b01e"               color de la carrocería
 *   logo="ruta.png"              imagen cuadrada para el costado de la tolva
 *   velocidad="1"                 multiplicador de velocidad
 *   una-vez                       se reproduce una sola vez y deja el montón de piedras
 *   guiado-por-scroll            el desplazamiento de la página mueve al camión (bajar avanza, subir retrocede);
 *                                cruza todo el ancho del elemento y la altura la pone el CSS.  Siempre sin paisaje
 * Métodos: play(), pause(), reiniciar(), irA(segundos)
 * Eventos: "volcado" (empieza a caer la carga) y "fin" (termina cada ciclo)
 */
(() => {
  const W = 1600, H = 640, SUELO = 540, DT = 1 / 60, SUB = 8;
  const GRAV = 1100;

  // Línea de tiempo, en segundos
  const T = { frena: 2, para: 3.8, sube: 4.2, arriba: 7.2, baja: 8.5, abajo: 10.4, sale: 10, borra: 13.7, fin: 14.7 };
  const X0 = -420, CRUCERO = 412, ANG_MAX = -0.93;

  // Geometría del camión: origen en el suelo, bajo el eje trasero; avanza hacia +x
  const R_RUEDA = 60, EJE_DEL = 262;
  const PIVOTE = [-48, -122];
  const COLA = [-108, -150], FONDO = [190, -126], FRENTE = [212, -250];

  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  const suave = (a, b, v) => { const k = lim((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const azar = (s) => () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const tono = (hex, k) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
    return `rgb(${c})`;
  };

  const velocidadCamion = (t) => {
    if (t < T.para) return CRUCERO * (1 - suave(T.frena, T.para, t));
    if (t > 5.9 && t < 8.3) return 88 * Math.sin(((t - 5.9) / 2.4) * Math.PI) ** 2;
    if (t > T.sale) return 430 * suave(T.sale, T.sale + 2, t);
    return 0;
  };
  const anguloTolva = (t) => ANG_MAX * (suave(T.sube, T.arriba, t) - suave(T.baja, T.abajo, t));

  // Piedras ya asentadas en la tolva: [x, y, radio, giro, color, contorno]
  const CARGA = [
    [81.2,-146.8,12,0.3,"#a19b92",[13.7,3.7,5.7,12.8,-0.5,14,-12,6.9,-14.6,-3.1,-8.2,-11.9,3.8,-12.4,10.1,-8.7]],
    [101.1,-141.7,8.5,2.1,"#8d8a86",[9.4,2.4,4.3,9.6,-3.1,9,-8.1,4.6,-10.3,-0.3,-3.4,-8.8,0.7,-10.3,8,-5.9]],
    [-22.7,-159.8,16.6,1.9,"#a19b92",[17.2,2.6,15.4,13.7,-0.3,19.4,-11.3,15.6,-17.6,1.2,-14.4,-9.8,-6.8,-18.6,10,-16.2,16.2,-9.3]],
    [154.9,-144.2,15.3,1.2,"#a19b92",[16.5,4.6,4.2,15.9,-5.1,17.5,-16.2,2.3,-13.9,-10.2,4.5,-18.5,14.5,-9.6]],
    [128.8,-140.8,9.9,-2,"#8d8a86",[12.4,0,6.8,8.9,-0.6,10.4,-10.3,5.2,-10.3,-2.3,-6.1,-10.1,4.7,-11.6,10.1,-5.9]],
    [53,-150.9,13.8,1.3,"#77736f",[15.2,7,9.8,11.1,-4.8,16.9,-14,10.4,-16.6,-2.7,-7,-12.8,2,-16.4,13.8,-8.9]],
    [31.2,-147.1,8.3,-4.6,"#93806f",[8.9,1.5,4.4,9.5,-2.8,8.2,-8.5,5.8,-9.7,-2.4,-4.2,-7.5,2,-9.4,7.7,-6.7]],
    [112.5,-160.1,13.3,0.9,"#77736f",[15.9,5.3,6.6,12.3,1.7,15.6,-9.5,11.8,-13.8,2,-14.2,-5.6,-6.2,-13.8,6.6,-13.6,13.2,-8.4]],
    [180.7,-138.1,11.3,-4.9,"#8d8a86",[11.9,4.2,5.2,12.4,-2.7,11.8,-13,5,-12.1,-6.9,-1.7,-13.3,12.1,-6.5]],
    [72.2,-172.3,15.1,-4.5,"#a19b92",[16.9,0.9,11,15.3,-9.4,15.7,-18.2,3,-11.9,-12.2,2.5,-16.3,11.3,-11.6]],
    [-57.4,-164.4,18.4,1.3,"#a19b92",[22.6,4.6,16.2,14.2,-2.4,20.2,-15.5,12.3,-21.3,0.3,-17.9,-15.3,-7.8,-19.8,6.6,-18.5,15.9,-11.5]],
    [11.1,-153.2,12.7,-2.7,"#a19b92",[12.1,6,3.6,13.6,-3.7,14.1,-13.2,3.5,-11,-8.1,3.3,-14.7,12.8,-10.1]],
    [135.2,-159,9.4,-5,"#69615c",[9.6,4.2,5.9,9,-0.6,10.3,-8.6,4.8,-11.5,-0.5,-6.8,-7.8,2.2,-11.4,9.7,-5.6]],
    [178.9,-166.9,17.7,-1,"#77736f",[17.7,6.5,11.8,17,-10,16,-22.3,-0.1,-19.4,-11,-0.8,-21.5,17.8,-12.6]],
    [191.5,-191.6,10,-3.4,"#69615c",[10.1,2.8,6,8.8,0.1,12.2,-8.1,9.8,-10.7,0.7,-10,-4.1,-6.3,-11,3.2,-11.5,9.3,-6.2]],
    [139.5,-186.7,18.6,-4.2,"#a19b92",[20.4,7.4,11.9,16.8,-7.5,18.3,-18.1,11.1,-20.8,-6.2,-14.4,-17,2.5,-20.5,17.1,-15.7]],
    [115.5,-204.4,11.3,-0.4,"#69615c",[11.9,0.4,6.6,12.6,-5.9,12.9,-12.2,3.5,-8.6,-8,-0.6,-13.2,12,-6.6]],
    [46.7,-174.9,10.6,-4.5,"#77736f",[13.2,0.1,4.4,10.7,-1.7,11.1,-8.3,7.3,-12.7,-2.3,-5.2,-10.8,4.4,-11.3,10,-7.6]],
    [99.2,-184.4,14.5,-6,"#93806f",[16.3,2.9,5.8,15,-4.1,14.7,-13.5,7.6,-15.3,-4.3,-7.4,-15.9,1.6,-18.3,13.4,-9.3]],
    [31.2,-163.8,8.5,-8.1,"#69615c",[10,3.9,7.1,8.1,-1.7,9.9,-7.7,5.7,-8.9,-0.4,-5.6,-7,1.3,-10,7.8,-5.2]],
    [-51.4,-192.7,10.5,-9.1,"#69615c",[10.6,3.6,8,8.8,0.8,11.3,-8.5,7.7,-11,1.5,-10.6,-6.5,-2.9,-11.8,4.7,-12.4,10.2,-7.7]],
    [-87.2,-159.6,11.2,-7.5,"#a19b92",[11.9,1,8.3,11,-3.9,13.4,-9,8.1,-13.2,-0.2,-4.9,-12.6,1,-12.5,9.9,-6.5]],
    [19.4,-187.9,18.3,-0.5,"#8d8a86",[19.2,7.4,16,16.9,-5.3,18.8,-14.4,13.3,-21.8,-3,-9.8,-18.3,5.2,-21.2,18.3,-9.8]],
    [169.3,-195.7,12.6,-8,"#69615c",[15.2,5.2,9.1,10.8,-2.8,15.1,-11.4,10.8,-13.3,3.9,-11.4,-7.9,-5.1,-14.2,5.9,-14.7,10.7,-7.6]],
    [77.1,-198.9,11.9,-3.9,"#a19b92",[11.8,4.7,6.3,12.6,-4.7,12.4,-9.6,8.2,-13.5,-4.2,-4.7,-12.5,0.7,-13.7,12.9,-5.4]],
    [-0.5,-170.6,8.1,-15.1,"#8d8a86",[8.8,0.7,5.2,8.2,-1.7,8.6,-6.4,6.4,-9.6,-0.6,-4.2,-8.6,0.3,-9.7,6.5,-6.1]],
    [95.6,-206.9,8.2,-12.7,"#8d8a86",[8.8,0.6,4.4,7.7,1.4,10.4,-5.1,7.4,-10,0.3,-8.4,-5.8,-2.4,-10.2,4.2,-8,7.9,-4.8]],
    [41.5,-207.1,11,-8.7,"#69615c",[11.4,1,6.6,10.9,-0.4,12.9,-8.7,8.7,-13.4,1.9,-9.5,-8.5,-3,-13.7,2.7,-11.7,10.5,-4.8]],
    [56.4,-192.7,9.7,-11.7,"#93806f",[10.6,4.3,4.9,9.4,-3,10.5,-8.4,7.3,-12.3,-1.8,-5.6,-9,1.8,-11.9,9.5,-5.1]],
    [-24.7,-192.6,16.3,-5.6,"#a19b92",[18.1,2.5,9.5,14.6,-3.8,16.8,-14,12.9,-17.7,-3.5,-9,-16.2,7.6,-19.1,17.2,-7]],
    [193.1,-213.8,12.3,-10,"#69615c",[12.4,5.2,5.6,14.3,-3.2,12.5,-12,4.5,-15.3,-0.1,-8.7,-10.5,5.9,-13.3,12.2,-5.1]],
    [78.3,-228.1,17.3,-7.3,"#69615c",[20,9.1,9.5,17.6,-12.2,17,-19.7,6.9,-17.1,-12.8,-3.1,-20.9,19.4,-9.8]],
    [136.6,-214.2,9.1,-15.5,"#93806f",[10.2,1.8,5.7,8.7,-4.9,10.4,-11.1,3.6,-9.5,-5.1,0.1,-11,8.8,-6]],
    [-2.5,-202.4,8,-20.5,"#93806f",[8.6,0.4,2.5,8.1,-2.3,10,-10.2,0.7,-6.8,-5.9,0.5,-10,8,-4.7]],
    [-22.5,-220.5,11.7,-16.2,"#8d8a86",[13,6.3,5.2,13,-4.1,13,-14.2,3.5,-8.9,-8.5,3,-13.1,9.7,-10.3]],
    [60.4,-210,8.1,-19.9,"#a19b92",[9.7,2.3,7,7,0.7,9.2,-5.1,7.7,-9.8,2,-7.7,-5.5,-3.1,-9.7,2.6,-9.5,7.5,-5.6]],
    [110.8,-230.6,15.3,-9.8,"#a19b92",[15.4,5.1,7.8,17,-10.4,13.1,-17,3.4,-16.5,-8.2,-3.5,-18.9,12.3,-11.2]],
    [51.3,-224.2,8.7,-19.1,"#93806f",[10.6,2.5,2.5,10.7,-5.4,8.2,-9.3,3.8,-8.7,-5.9,0.4,-10.6,7.6,-5.1]],
    [136.9,-234.3,11,-14.4,"#a19b92",[12.9,1.1,7.1,11.3,-3,13.1,-10.4,5.6,-11.8,-1,-6.5,-10.2,0.5,-11.8,10,-9.8]],
    [164.4,-225.5,17.6,-11.8,"#77736f",[22.1,2.8,11.2,15.3,-3.7,21.8,-14,12.1,-18.6,4.9,-18.4,-11.4,-7.1,-20.5,4.1,-18.6,19.4,-6.7]],
    [124.9,-250.2,8.8,-25.6,"#69615c",[10.2,0.9,6.9,7.5,-0.8,10.2,-5.5,7.7,-9.6,1.4,-9.6,-3.9,-3,-9,4.7,-9.6,8.9,-6.4]],
    [94.5,-250,10,-17.6,"#a19b92",[12,2.1,6.3,11,-4.2,11,-11.6,4.7,-10.9,-2.1,-8.7,-9,2.5,-11.5,10.2,-5.7]],
    [81.1,-264.1,9.5,-21.5,"#a19b92",[10.2,1.8,5.9,10,-2.7,11.1,-10.2,5,-10.1,-1.6,-6.9,-9.7,3.1,-11.6,10.5,-6]],
    [194,-242.5,16.5,-9.4,"#a19b92",[17.7,0.4,15.5,13.4,0.5,18.3,-8.6,14.9,-17,5,-15.3,-9.3,-5,-17.6,5.1,-17.3,19.3,-6.5]],
    [68.4,-251.6,8.3,-27.6,"#a19b92",[9.9,2.6,5.9,7.7,-3.5,7.9,-8.5,2.7,-8.4,-6.5,1.7,-9.4,6.6,-7.2]],
    [150.8,-247.2,8,-23.8,"#77736f",[9.9,0.2,7,6.6,-1.5,9.4,-6.1,6.3,-9.4,1.9,-8.2,-5.2,-4.2,-8.8,3,-9.4,7.3,-4]],
    [-42.7,-209.6,8.5,-28.9,"#77736f",[9.3,2.5,6.4,8.5,-3.7,8.9,-10.3,0.9,-6.5,-8,2.5,-10.1,6.3,-6.6]],
    [181.2,-271.1,14.9,-12,"#69615c",[15.3,2.9,10.4,12.9,-0.7,16.6,-12.9,11.1,-17.8,-6,-8.1,-15.4,0.5,-18.1,13.4,-10.3]],
    [33.9,-249.6,15.5,-14.4,"#77736f",[16.8,6.5,9.4,16,-1.6,17.2,-11.8,15.6,-16.5,2.4,-14.1,-9.7,-9.1,-16.2,4.9,-16.5,16.9,-6.5]],
    [56,-240.6,8.3,-26.4,"#8d8a86",[10.1,1.3,4.6,8.8,-3.9,8.5,-9.5,1.5,-6.2,-7.3,1.8,-9.2,7,-6.8]],
    [110.4,-259.7,8.5,-23.9,"#a19b92",[9.6,2.3,7.2,6.4,0.3,10.4,-5.9,7.6,-9.4,2.3,-8.9,-4.5,-4.3,-9.8,5,-9.5,8.5,-3.8]],
    [167.1,-251.9,8.9,-26.3,"#77736f",[9.6,0.4,3.1,9.3,-6.6,8.5,-10.3,4.2,-7.8,-7.5,-1.8,-10.3,7.1,-6.2]],
    [140.1,-263.1,11.1,-16.3,"#a19b92",[11,3.7,7.2,10.9,-2.3,13.6,-9.8,8.7,-13.1,3.2,-10.5,-7.3,-3,-12,5.5,-12.7,11.5,-8.2]],
    [12.6,-223.6,18,-12.5,"#77736f",[22.2,1.6,6,19.9,-12.8,16.5,-18.9,3.8,-13.2,-17.8,0.3,-19.2,15.7,-11]],
  ];

  class Mundo {
    // margen: distancia extra que recorre el camión antes y después del tramo central
    constructor(margen = 0) {
      this.margen = margen;
      this.rozPiedra = 0.36;
      this.carga = CARGA.map(([lx, ly, r, giro, tono, f]) => ({
        lx, ly, r, giro, tono, fuera: false, golpe: false,
        forma: f.reduce((v, n, i) => (i % 2 ? v[v.length - 1].push(n) : v.push([n]), v), []),
      }));
      this.reiniciar();
    }

    reiniciar() {
      Object.assign(this, { t: -this.margen / CRUCERO, x: X0 - this.margen, v: CRUCERO, cab: 0, vcab: 0, reb: 0, ang: 0, polvo: [], rnd: azar(7), suelta: false });
      this.pose = this.calcularPose();
      this.piedras = this.carga.map((p) => ({ ...p }));
      this.llevar();
    }

    calcularPose() { return { x: this.x, cab: this.cab, reb: this.reb, ang: this.ang }; }

    // Coordenadas de la tolva (en reposo, relativas al camión) -> mundo
    aMundo(lx, ly, p = this.pose) {
      let c = Math.cos(p.ang), s = Math.sin(p.ang), x = lx - PIVOTE[0], y = ly - PIVOTE[1];
      [x, y] = [x * c - y * s + PIVOTE[0] - 130, x * s + y * c + PIVOTE[1] + 80];
      c = Math.cos(p.cab); s = Math.sin(p.cab);
      return [x * c - y * s + 130 + p.x, x * s + y * c - 80 + p.reb + SUELO];
    }
    aTolva(wx, wy, p = this.pose) {
      let x = wx - p.x - 130, y = wy - SUELO - p.reb + 80;
      let c = Math.cos(p.cab), s = Math.sin(p.cab);
      [x, y] = [x * c + y * s + 130 - PIVOTE[0], -x * s + y * c - 80 - PIVOTE[1]];
      c = Math.cos(p.ang); s = Math.sin(p.ang);
      return [x * c + y * s + PIVOTE[0], -x * s + y * c + PIVOTE[1]];
    }

    llevar() {
      for (const p of this.piedras) {
        [p.x, p.y] = this.aMundo(p.lx, p.ly);
        p.px = p.x; p.py = p.y;
      }
    }

    paso() {
      this.t += DT;
      const t = this.t, previa = this.pose;
      const v = velocidadCamion(t), ac = (v - this.v) / DT;
      this.v = v;
      this.x += v * DT;
      this.ang = anguloTolva(t);
      // La suspensión cabecea al frenar y al arrancar
      this.vcab += (-90 * this.cab - 7 * this.vcab - ac * 0.0055) * DT;
      this.cab += this.vcab * DT;
      const marcha = Math.min(1, v / 250);
      this.reb = marcha * (Math.sin(this.x * 0.043) * 1.5 + Math.sin(this.x * 0.101) * 0.9);
      this.pose = this.calcularPose();

      if (!this.suelta && t >= T.sube) this.suelta = true;
      if (this.suelta) this.fisica(previa, this.pose, 0.1);
      else this.llevar();
      this.emitirPolvo(v);
    }

    fisica(previa, actual, rozTolva) {
      const h = DT / SUB, ps = this.piedras, n = ps.length;
      const mezcla = (k) => ({
        x: previa.x + (actual.x - previa.x) * k, cab: previa.cab + (actual.cab - previa.cab) * k,
        reb: previa.reb + (actual.reb - previa.reb) * k, ang: previa.ang + (actual.ang - previa.ang) * k,
      });
      for (let s = 0; s < SUB; s++) {
        const p0 = mezcla(s / SUB), p1 = mezcla((s + 1) / SUB);
        const [cola, fondo, frente] = [COLA, FONDO, FRENTE].map(([x, y]) => this.aMundo(x, y, p1));
        for (const p of ps) {
          const vx = (p.x - p.px) * 0.9995, vy = (p.y - p.py) * 0.9995;
          p.px = p.x; p.py = p.y;
          p.x += vx; p.y += vy + GRAV * h * h;
        }
        for (let i = 0; i < n; i++) {
          const a = ps[i];
          for (let j = i + 1; j < n; j++) {
            const b = ps[j], dx = b.x - a.x, dy = b.y - a.y, R = a.r + b.r;
            if (dx > R || dx < -R || dy > R || dy < -R) continue;
            const d2 = dx * dx + dy * dy;
            if (d2 >= R * R || d2 === 0) continue;
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = R - d;
            const ma = a.r * a.r, mb = b.r * b.r, ka = mb / (ma + mb), kb = 1 - ka;
            a.x -= nx * pen * ka; a.y -= ny * pen * ka;
            b.x += nx * pen * kb; b.y += ny * pen * kb;
            // Rozamiento entre piedras: permite que el montón conserve su pendiente
            const rt = -(b.x - b.px - a.x + a.px) * ny + (b.y - b.py - a.y + a.py) * nx;
            const f = lim(rt, -pen * this.rozPiedra, pen * this.rozPiedra);
            a.x -= ny * f * ka; a.y += nx * f * ka;
            b.x += ny * f * kb; b.y -= nx * f * kb;
          }
        }
        for (const p of ps) {
          this.chocarTramo(p, cola, fondo, rozTolva, p0, p1);
          this.chocarTramo(p, fondo, frente, rozTolva, p0, p1);
          // Rueda trasera
          const dx = p.x - p1.x, dy = p.y - (SUELO - R_RUEDA), d = Math.hypot(dx, dy), R = p.r + R_RUEDA;
          if (p.fuera && dx < 0 && d < R) { p.x = p1.x + (dx / d) * R; p.y = SUELO - R_RUEDA + (dy / d) * R; }
          // Suelo
          if (p.y + p.r > SUELO) {
            const pen = p.y + p.r - SUELO;
            if (!p.golpe) { p.golpe = true; this.nube(p.x, SUELO - 4, 2, 26); }
            p.y -= pen;
            p.x -= lim(p.x - p.px, -pen * 0.9 - 0.02, pen * 0.9 + 0.02);
          }
          // Límite de velocidad por subpaso para que nada salga disparado
          const mx = p.x - p.px, my = p.y - p.py, m = Math.hypot(mx, my);
          if (m > 1.6) { p.px = p.x - (mx / m) * 1.6; p.py = p.y - (my / m) * 1.6; }
        }
      }
      for (const p of ps) {
        const vx = (p.x - p.px) * SUB, vy = (p.y - p.py) * SUB;
        if (Math.hypot(vx, vy) > 0.35) p.giro -= (Math.abs(vx) * 0.5 + Math.abs(vy) * 0.2) / p.r * 0.8;
        if (!p.fuera && this.aTolva(p.x, p.y)[0] < COLA[0]) p.fuera = true;
      }
    }

    chocarTramo(p, a, b, roz, p0, p1) {
      const ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey), tx = ex / L, ty = ey / L;
      const nx = ty, ny = -tx; // normal hacia dentro de la tolva
      const qx = p.x - a[0], qy = p.y - a[1], u = qx * tx + qy * ty, d = qx * nx + qy * ny;
      if (u < -p.r || u > L) return;
      if (u < 0) {
        const m = Math.hypot(qx, qy);
        if (m < p.r && m > 0) { p.x += (qx / m) * (p.r - m); p.y += (qy / m) * (p.r - m); }
        return;
      }
      if (d >= p.r || d < -10 - p.r) return;
      if (d < -10) { const k = -10 - p.r - d; p.x += nx * k; p.y += ny * k; return; }
      const pen = p.r - d;
      p.x += nx * pen; p.y += ny * pen;
      // El rozamiento se mide respecto al punto de la tolva, que también se mueve
      const [lx, ly] = this.aTolva(p.x, p.y, p1), [ox, oy] = this.aMundo(lx, ly, p0);
      const rt = (p.x - p.px - (p.x - ox)) * tx + (p.y - p.py - (p.y - oy)) * ty;
      const f = lim(rt, -pen * roz, pen * roz);
      p.x -= tx * f; p.y -= ty * f;
    }

    nube(x, y, n, r) {
      const a = this.rnd;
      for (let i = 0; i < n && this.polvo.length < 260; i++)
        this.polvo.push({ x: x + (a() - 0.5) * 30, y: y - a() * 8, vx: (a() - 0.5) * 70, vy: -12 - a() * 34, r: r * (0.5 + a() * 0.6), v: 0, d: 1.1 + a() * 1.3, humo: false });
    }

    emitirPolvo(v) {
      const a = this.rnd;
      if (a() < v / 620) this.nube(this.x - 50, SUELO - 3, 1, 22);
      if (a() < v / 900) this.nube(this.x + EJE_DEL - 45, SUELO - 3, 1, 15);
      const t = this.t, esfuerzo = (t > T.sube && t < T.arriba) || (t > T.sale && t < T.sale + 2.2);
      if (a() < (esfuerzo ? 0.4 : 0.07))
        this.polvo.push({ x: this.x + 226, y: SUELO - 172, vx: -14 - a() * 18 + v * 0.25, vy: -46 - a() * 30, r: 6 + a() * 5, v: 0, d: 1.2 + a() * 0.7, humo: true });
      for (const p of this.polvo) {
        p.v += DT / p.d; p.x += p.vx * DT; p.y += p.vy * DT;
        p.vx *= 0.985; p.vy *= 0.98;
      }
      this.polvo = this.polvo.filter((p) => p.v < 1);
    }
  }

  // Guarda cada paso de la simulación para poder recorrerla en ambos sentidos:
  // la física solo sabe avanzar, así que al retroceder se leen los pasos ya grabados.
  class Cinta {
    constructor(mundo) {
      this.mundo = mundo;
      this.pasos = [];
      this.grabar();
      this.vista = Object.assign(Object.create(mundo), { conservar: true, piedras: mundo.piedras.map((p) => ({ ...p })) });
      this.poner(0);
    }
    // Paso que corresponde a un avance del scroll de 0 a 1. La descarga ocupa siempre
    // la misma parte del recorrido, por ancha que sea la pantalla.
    pasoEn(k) {
      const ini = -this.mundo.margen / CRUCERO, fin = 13.6 + this.mundo.margen / 430;
      const t = k < 0.28 ? ini + (T.para - ini) * (k / 0.28)
        : k < 0.72 ? T.para + (T.sale - T.para) * ((k - 0.28) / 0.44)
        : T.sale + (fin - T.sale) * ((k - 0.72) / 0.28);
      return Math.max(0, Math.round((t - ini) / DT));
    }
    grabar() {
      const m = this.mundo, f = new Float32Array(m.piedras.length * 4);
      m.piedras.forEach((p, i) => f.set([p.x, p.y, p.giro, p.fuera ? 1 : 0], i * 4));
      this.pasos.push({ t: m.t, pose: m.pose, f, polvo: m.polvo.map((p) => ({ x: p.x, y: p.y, r: p.r, v: p.v, humo: p.humo })) });
    }
    poner(n) {
      while (this.pasos.length <= n) { this.mundo.paso(); this.grabar(); }
      const { t, pose, f, polvo } = this.pasos[n];
      this.n = n;
      Object.assign(this.vista, pose, { t, pose, polvo });
      this.vista.piedras.forEach((p, i) => { p.x = f[i * 4]; p.y = f[i * 4 + 1]; p.giro = f[i * 4 + 2]; p.fuera = f[i * 4 + 3] > 0; });
    }
  }

  /* ---------- Dibujo ---------- */

  const CLARO = { chasis: '#33353a', tanque: '#43464c', brillo: '#565a61', metal: '#3b3d42', detalle: '#2c2e32', goma: '#232427', flanco: '#303236', lejos: '#17181a' };
  // Grises más claros para que chasis y ruedas no se pierdan sobre un fondo oscuro
  const OSCURO = { chasis: '#4d5668', tanque: '#5d677b', brillo: '#76819a', metal: '#566074', detalle: '#39414f', goma: '#303847', flanco: '#3d4658', lejos: '#1d2330' };
  let P = CLARO;

  const poli = (c, pts, relleno) => {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    if (relleno) { c.fillStyle = relleno; c.fill(); }
  };
  const caja = (c, x, y, w, h, r, relleno) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = relleno; c.fill(); };
  const linea = (c, pts, color, g) => {
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.strokeStyle = color; c.lineWidth = g; c.stroke();
  };
  const disco = (c, x, y, r, color) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = color; c.fill(); };

  function pintarFondo(c) {
    const g = c.createLinearGradient(0, 0, 0, SUELO);
    g.addColorStop(0, '#8fb3bf'); g.addColorStop(1, '#f0dfc2');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // Bancos escalonados de la mina a cielo abierto
    const capas = [
      { y: 215, alto: 34, n: 9, cara: '#c9a88a', piso: '#d9bd9f', s: 3, dx: 66, x: 1010 },
      { y: 290, alto: 40, n: 6, cara: '#ab7d5f', piso: '#c2967a', s: 5, dx: 84, x: 560 },
    ];
    for (const k of capas) {
      const rnd = azar(k.s);
      for (let i = 0; i < k.n; i++) {
        const y = k.y + i * k.alto, izq = k.x - i * k.dx - 60, der = k.x + 170 + i * k.dx * 1.15;
        const borde = [];
        for (let j = 0; j <= 12; j++) borde.push([izq + ((der - izq) * j) / 12, y + (rnd() - 0.5) * 7]);
        poli(c, [[izq - 34, y + k.alto + 6], ...borde, [der + 34, y + k.alto + 6]], k.cara);
        poli(c, [...borde, ...borde.map(([x, yy]) => [x, yy + 7]).reverse()], k.piso);
      }
    }
    c.fillStyle = '#8a5f47'; c.fillRect(0, SUELO - 42, W, H);
    const rnd = azar(21);
    const loma = [[0, H]];
    for (let x = 0; x <= W; x += 40) loma.push([x, SUELO - 46 - rnd() * 14]);
    loma.push([W, H]);
    poli(c, loma, '#8a5f47');
    c.fillStyle = '#6d4938'; c.fillRect(0, SUELO - 8, W, H);
    c.fillStyle = '#5c3c2f'; c.fillRect(0, SUELO + 34, W, H);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * W, y = SUELO + 4 + rnd() * 90, r = 1.5 + rnd() * 4;
      c.beginPath(); c.ellipse(x, y, r * 1.6, r, 0, 0, 7);
      c.fillStyle = rnd() < 0.5 ? '#7d5644' : '#4d3227'; c.fill();
    }
  }

  function pintarPiedra(c, p) {
    c.save();
    c.translate(p.x, p.y);
    c.save(); c.rotate(p.giro); poli(c, p.forma); c.restore();
    c.fillStyle = p.tono; c.fill();
    // Luz fija desde arriba a la izquierda, aunque la piedra gire
    c.clip();
    disco(c, p.r * 0.75, p.r * 0.95, p.r * 1.15, 'rgba(38,26,22,.34)');
    disco(c, -p.r * 0.6, -p.r * 0.85, p.r * 0.75, 'rgba(255,244,224,.24)');
    c.restore();
  }

  function pintarRueda(c, x, giro, col, lejos) {
    c.save();
    c.translate(x, -R_RUEDA);
    c.rotate(giro);
    const n = 22;
    c.fillStyle = lejos ? P.lejos : P.goma;
    for (let i = 0; i < n; i++) { c.save(); c.rotate((i / n) * Math.PI * 2); c.fillRect(-5, -R_RUEDA, 10, 12); c.restore(); }
    disco(c, 0, 0, R_RUEDA - 3, lejos ? P.lejos : P.goma);
    if (!lejos) {
      disco(c, 0, 0, 45, P.flanco);
      disco(c, 0, 0, 33, tono(col, -0.35));
      disco(c, 0, 0, 29, col);
      disco(c, 0, 0, 18, tono(col, -0.3));
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; disco(c, Math.cos(a) * 23.5, Math.sin(a) * 23.5, 2, tono(col, -0.55)); }
      disco(c, 0, 0, 9, '#3a3c40');
      c.fillStyle = tono(col, -0.55); c.fillRect(-2, -17, 4, 8);
    }
    c.restore();
  }

  function pintar(c, m, { fondo, color, oscuro, logo }, imgFondo, margen = 0) {
    P = oscuro ? OSCURO : CLARO;
    c.clearRect(-margen, 0, W + 2 * margen, H);
    if (oscuro && !fondo) { c.fillStyle = '#303b4e'; c.fillRect(-margen, SUELO, W + 2 * margen, 2); }
    if (fondo) c.drawImage(imgFondo, 0, 0, W, H);
    const osc = tono(color, -0.22), muyOsc = tono(color, -0.48), claro = tono(color, 0.35);
    const giro = m.x / R_RUEDA;

    const alfaPiedras = 1 - suave(T.borra, T.fin - 0.15, m.conservar ? 0 : m.t);
    const cuerpo = () => { c.translate(m.x + 130, SUELO - 80 + m.reb); c.rotate(m.cab); c.translate(-130, 80); };
    const tolva = () => { cuerpo(); c.translate(...PIVOTE); c.rotate(m.ang); c.translate(-PIVOTE[0], -PIVOTE[1]); };

    // Sombras de contacto
    c.fillStyle = 'rgba(30,18,14,.34)';
    c.beginPath(); c.ellipse(m.x + 128, SUELO + 3, 245, 11, 0, 0, 7); c.fill();
    c.globalAlpha = alfaPiedras;
    for (const p of m.piedras) if (p.fuera) {
      const k = lim(1 - (SUELO - p.y) / 130, 0, 1);
      c.fillStyle = `rgba(30,18,14,${0.22 * k})`;
      c.beginPath(); c.ellipse(p.x + 3, SUELO + 2, p.r * 1.25, 4.5, 0, 0, 7); c.fill();
    }
    c.globalAlpha = 1;

    // Ruedas del lado lejano
    c.save(); c.translate(m.x, SUELO - 5);
    pintarRueda(c, 20, giro, color, true); pintarRueda(c, EJE_DEL + 18, giro, color, true);
    c.restore();

    // Cilindro hidráulico que empuja la tolva
    const [hx, hy] = m.aMundo(150, -136);
    c.save(); cuerpo();
    const bx = 84, by = -92;
    c.restore();
    const base = [m.x + bx, SUELO + by + m.reb], punta = [hx, hy];
    const mitad = [base[0] + (punta[0] - base[0]) * 0.52, base[1] + (punta[1] - base[1]) * 0.52];
    c.lineCap = 'round';
    if (m.ang < -0.02) {
      linea(c, [base, punta], '#c9ced2', 9);
      linea(c, [base, mitad], P.metal, 18);
    }

    // Pared interior y piedras dentro de la tolva
    c.save(); tolva();
    poli(c, [[-104, -154], [190, -130], [212, -262], [-52, -222]], muyOsc);
    c.restore();
    for (const p of m.piedras) if (!p.fuera) pintarPiedra(c, p);

    // Chasis
    c.save(); cuerpo();
    poli(c, [[-52, -112], [205, -112], [330, -98], [330, -66], [190, -62], [-40, -74]], P.chasis);
    caja(c, 88, -100, 92, 46, 8, P.tanque);
    caja(c, 94, -94, 80, 7, 3, P.brillo);
    // Plataforma, motor y parrilla
    poli(c, [[196, -152], [350, -152], [350, -62], [326, -54], [322, -100], [300, -126], [224, -126], [204, -104], [196, -104]], color);
    poli(c, [[326, -146], [350, -146], [350, -62], [326, -54]], osc);
    for (let i = 0; i < 6; i++) { c.fillStyle = P.detalle; c.fillRect(332, -138 + i * 9, 18, 5); }
    caja(c, 338, -80, 14, 11, 3, '#fff3c4');
    c.fillStyle = P.detalle; c.fillRect(190, -158, 166, 7);
    // Escape
    c.fillStyle = P.metal; c.fillRect(221, -176, 10, 20);
    // Cabina
    poli(c, [[244, -158], [244, -216], [316, -216], [326, -188], [326, -158]], color);
    poli(c, [[239, -216], [320, -216], [317, -223], [242, -223]], osc);
    poli(c, [[285, -209], [311, -209], [319, -187], [319, -173], [285, -173]], '#31505c');
    poli(c, [[251, -209], [278, -209], [278, -173], [251, -173]], '#31505c');
    poli(c, [[289, -209], [300, -209], [291, -184], [285, -184]], 'rgba(255,255,255,.28)');
    disco(c, 298, -190, 6.5, '#e2612c'); // casco
    poli(c, [[289, -173], [291, -183], [305, -183], [308, -173]], '#1d2b31');
    // Barandilla y escalera
    c.lineCap = 'butt';
    linea(c, [[330, -158], [330, -182], [354, -182], [354, -158]], '#eee6d2', 3);
    linea(c, [[330, -170], [354, -170]], '#eee6d2', 2);
    linea(c, [[208, -106], [200, -40]], '#eee6d2', 3); linea(c, [[190, -108], [182, -40]], '#eee6d2', 3);
    for (let i = 0; i < 5; i++) linea(c, [[188 - i * 1.5, -98 + i * 13], [206 - i * 1.5, -98 + i * 13]], '#eee6d2', 2.5);
    c.restore();

    // Costado de la tolva
    c.save(); tolva();
    poli(c, [[-84, -146], [-8, -134], [-38, -114], [-58, -114]], muyOsc); // soporte de la bisagra
    poli(c, [[-110, -148], [-104, -166], [-58, -214], [204, -240], [214, -254], [352, -258], [354, -246], [224, -238], [196, -118], [60, -124]], color);
    c.save(); c.clip();
    poli(c, [[-112, -160], [200, -135], [200, -110], [-112, -135]], osc);
    poli(c, [[-104, -168], [-58, -216], [204, -242], [214, -256], [352, -260], [352, -253], [216, -248], [206, -232], [-54, -206], [-98, -160]], claro);
    c.restore();
    for (const [x, yb, yt] of [[-32, -143, -208], [22, -139, -213], [76, -134, -219], [130, -130, -224]]) {
      poli(c, [[x, yb], [x + 4, yt], [x + 15, yt - 1], [x + 13, yb + 1]], osc);
      poli(c, [[x, yb], [x + 4, yt], [x + 7, yt], [x + 4, yb]], claro);
    }
    if (logo) { c.imageSmoothingQuality = 'high'; c.drawImage(logo, 33, -221, 90, 90); }
    c.restore();
    c.save(); cuerpo(); disco(c, PIVOTE[0], PIVOTE[1], 10, P.chasis); disco(c, PIVOTE[0], PIVOTE[1], 4, '#8b9096'); c.restore();

    c.save(); c.translate(m.x, SUELO);
    pintarRueda(c, 0, giro, color); pintarRueda(c, EJE_DEL, giro, color);
    c.restore();

    c.globalAlpha = alfaPiedras;
    for (const p of m.piedras) if (p.fuera) pintarPiedra(c, p);
    c.globalAlpha = 1;

    for (const p of m.polvo) {
      const a = (p.humo ? 0.3 : 0.36) * Math.sin(Math.min(1, p.v * 3 + 0.15) * Math.PI / 2) * (1 - p.v);
      disco(c, p.x, p.y, p.r * (0.7 + p.v * 1.7), p.humo ? `rgba(${oscuro ? '148,163,184' : '70,66,66'},${a})` : `rgba(214,184,152,${a})`);
    }
  }

  /* ---------- Elemento ---------- */

  class CamionMinero extends HTMLElement {
    static observedAttributes = ['fondo', 'color', 'tema', 'logo', 'velocidad', 'una-vez'];

    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML =
        `<style>:host{display:block;aspect-ratio:${W}/${H};overflow:hidden}canvas{display:block;width:100%;height:100%}</style>
         <canvas role="img" aria-label="Un camión minero llega, vuelca una carga de piedras y se marcha"></canvas>`;
      this.lienzo = this.shadowRoot.querySelector('canvas');
      this.c = this.lienzo.getContext('2d');
      this.mundo = new Mundo();
      this.activo = true; this.visible = true; this.resto = 0;
      this.cuadro = this.cuadro.bind(this);
    }

    connectedCallback() {
      this.ro = new ResizeObserver(() => this.medir()); this.ro.observe(this);
      this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.cinta) this.ajustarRecorrido(); this.arrancar(); }); this.io.observe(this);
      this.medir();
      // Con "reducir movimiento" activado se muestra una imagen fija del volcado
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { this.activo = false; this.irA(6.6); }
      else if (this.hasAttribute('guiado-por-scroll') && !this.guiado) { this.guiado = true; this.medir(); }
      this.arrancar();
    }
    disconnectedCallback() { this.ro.disconnect(); this.io.disconnect(); cancelAnimationFrame(this.raf); this.raf = 0; }
    attributeChangedCallback(nombre, antes, ahora) {
      if (nombre === 'logo' && antes !== ahora) {
        this.logo = null;
        if (ahora) {
          const img = new Image();
          img.onload = () => { if (this.getAttribute('logo') === ahora) { this.logo = img; this.dibujar(); } };
          img.src = ahora;
        }
      }
      if (this.isConnected) this.dibujar();
    }

    get opciones() {
      const col = this.getAttribute('color') || '';
      return { logo: this.logo, oscuro: this.getAttribute('tema') === 'oscuro', fondo: !this.guiado && this.getAttribute('fondo') !== 'transparente', color: /^#[0-9a-f]{6}$/i.test(col) ? col : '#f2b01e' };
    }

    medir() {
      const k = Math.min(devicePixelRatio || 1, 2), an = Math.round(this.clientWidth * k);
      if (!an) return;
      const al = this.guiado ? Math.round(this.clientHeight * k) : Math.round((an * H) / W);
      if (!al) return;
      if (this.guiado) {
        this.margen = ((an / al) * H - W) / 2;
        this.ajustarRecorrido();
      }
      if (this.lienzo.width !== an || this.lienzo.height !== al) {
        this.lienzo.width = an; this.lienzo.height = al;
        this.img = document.createElement('canvas'); this.img.width = an; this.img.height = al;
        if (!this.guiado) { const f = this.img.getContext('2d'); f.scale(an / W, an / W); pintarFondo(f); }
      }
      this.dibujar();
    }
    dibujar() {
      if (!this.img) return;
      const margen = this.cinta ? this.margen : 0;
      const k = this.lienzo.width / (W + 2 * margen);
      const m = this.cinta ? this.cinta.vista : this.mundo;
      if (!this.cinta) m.conservar = this.hasAttribute('una-vez');
      this.c.setTransform(k, 0, 0, k, margen * k, 0);
      pintar(this.c, m, this.opciones, this.img, margen);
    }

    arrancar() {
      if (this.raf || !this.activo || !this.visible || !this.isConnected) return;
      this.antes = performance.now();
      this.raf = requestAnimationFrame(this.cuadro);
    }
    cuadro(ahora) {
      this.raf = 0;
      if (!this.activo || !this.visible) return;
      if (this.cinta) {
        this.seguirScroll();
        this.raf = requestAnimationFrame(this.cuadro);
        return;
      }
      const vel = lim(parseFloat(this.getAttribute('velocidad')) || 1, 0.1, 4);
      this.resto += Math.min(0.05, Math.max(0, (ahora - this.antes) / 1000)) * vel;
      this.antes = ahora;
      while (this.resto >= DT && this.activo) { this.resto -= DT; this.avanzar(); }
      this.dibujar();
      if (this.activo) this.raf = requestAnimationFrame(this.cuadro);
    }
    // Adapta el recorrido al ancho de la pantalla. Con el camión a la vista se deja
    // para después: rehacerlo en ese momento lo mandaría de vuelta al principio.
    ajustarRecorrido() {
      const c = this.cinta;
      if (!c || (Math.abs(c.mundo.margen - this.margen) > 1 && (!this.visible || c.n === 0)))
        this.cinta = new Cinta(new Mundo(this.margen));
    }

    // Arranca cuando el camión asoma por abajo y termina cuando está por salir por arriba
    seguirScroll() {
      const alto = innerHeight, arriba = this.getBoundingClientRect().top;
      const k = lim((alto * 0.88 - arriba) / (alto * 0.72), 0, 1);
      const falta = this.cinta.pasoEn(k) - this.cinta.n;
      if (!falta) return;
      // Alcanza al scroll con suavidad, sin saltos aunque la rueda del ratón vaya a tirones
      const avance = Math.min(Math.ceil(Math.abs(falta) * 0.14), 16);
      this.cinta.poner(this.cinta.n + Math.sign(falta) * avance);
      this.dibujar();
    }
    avanzar() {
      const soltaba = this.mundo.suelta;
      this.mundo.paso();
      if (!soltaba && this.mundo.suelta) this.dispatchEvent(new CustomEvent('volcado', { bubbles: true }));
      if (this.mundo.t >= T.fin) {
        if (this.hasAttribute('una-vez')) this.activo = false; else this.mundo.reiniciar();
        this.dispatchEvent(new CustomEvent('fin', { bubbles: true }));
      }
    }

    play() { if (this.mundo.t >= T.fin) this.mundo.reiniciar(); this.activo = true; this.arrancar(); }
    pause() { this.activo = false; }
    reiniciar() { this.mundo.reiniciar(); this.resto = 0; this.dibujar(); this.play(); }
    irA(s) {
      this.mundo.reiniciar();
      const n = Math.round(lim(s, 0, T.fin) / DT);
      for (let i = 0; i < n; i++) this.mundo.paso();
      this.dibujar();
    }
  }

  if (!customElements.get('camion-minero')) customElements.define('camion-minero', CamionMinero);
})();
