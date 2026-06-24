/*
 * 2026 João Vitor Coelho
 * Demo grade com Ruído na GPU + Interação Mouse/Bordas alteração feita por Julia Paiva
 * Adicionado: Efeito de Explosão em Onda de Choque ao Clicar
 */

const CFG = {
  largura: 1920,
  altura: 1080,

  espacamento: 15,
  velocidadeTempo: 0.002,
  escalaRuido: 0.002,

  multiplicadorAngulo: 2.5,

  offsetXAmplitude: 50.0,
  offsetYAmplitude: 50.0,

  diametroBase: 10.0,
  diametroOscilacao: 5.0,

  fundoR: 64,
  fundoG: 224,
  fundoB: 208,
  fundoAlpha: 255,

  preenchimentoR: 0,
  preenchimentoG: 31,
  preenchimentoB: 69,
  preenchimentoA: 255,

  bordaR: 255,
  bordaG: 255,
  bordaB: 255,
  bordaA: 255,

  espessuraBorda: 1.0,

  pixelDensityValue: 1
};

let gl, program, pointBuffer, totalPoints = 0, aGrid;
let uResolution, uFrame, uVelocidadeTempo, uEscalaRuido, uMultiplicadorAngulo;
let uOffsetXAmplitude, uOffsetYAmplitude, uDiametroBase, uDiametroOscilacao;
let uFillColor, uStrokeColor, uStrokeWeight, uMouse;

// NOVAS VARIÁVEIS PARA A EXPLOSÃO
let uMouseClickPos, uExplosionProgress;
let clickX = 0, clickY = 0;
let explosionProgress = 0.0; // Vai de 0.0 (sem explosão) até 1.0 (fim da onda)

const vert = `
precision highp float;

attribute vec2 aGrid;

uniform vec2 uResolution;
uniform float uFrame;
uniform vec2 uMouse;

// Uniforms da Explosão
uniform vec2 uMouseClickPos;
uniform float uExplosionProgress;

uniform float uVelocidadeTempo;
uniform float uEscalaRuido;
uniform float uMultiplicadorAngulo;
uniform float uOffsetXAmplitude;
uniform float uOffsetYAmplitude;
uniform float uDiametroBase;
uniform float uDiametroOscilacao;

varying float vDiametro;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

void main() {
  float tempo = uFrame * uVelocidadeTempo;

  float valorRuido = snoise(vec3(aGrid.x * uEscalaRuido - tempo, aGrid.y * uEscalaRuido, tempo)) * 0.5 + 0.5;
  float angulo = valorRuido * 6.28318530718 * uMultiplicadorAngulo;

  float offsetX = cos(angulo) * uOffsetXAmplitude;
  float offsetY = sin(angulo) * uOffsetYAmplitude;
  float offsetD = cos(angulo) * uDiametroOscilacao;

  float diametro = max(1.0, uDiametroBase + offsetD);
  vec2 basePos = aGrid + vec2(offsetX, offsetY);

  // --- 1. SEGUIR O CURSOR ---
  float distMouse = length(uMouse - basePos);
  float forcaAtracao = 1.0 - smoothstep(0.0, 400.0, distMouse);
  vec2 pos = mix(basePos, uMouse + vec2(offsetX, offsetY) * 0.3, forcaAtracao * 0.9);

  // --- 2. ONDA DE CHOQUE AO CLICAR (NOVO) ---
  if (uExplosionProgress > 0.0) {
    vec2 dirExplosao = pos - uMouseClickPos;
    float distClick = length(dirExplosao);
    
    // A onda se expande até um raio de 800 pixels
    float raioOnda = uExplosionProgress * 800.0; 
    float larguraOnda = 120.0; // Espessura do anel da onda
    
    // Calcula a força baseada na proximidade com a crista da onda
    float distDaOnda = abs(distClick - raioOnda);
    float forcaOnda = smoothstep(larguraOnda, 0.0, distDaOnda);
    
    // Suaviza a força geral conforme a onda viaja para longe (fade out)
    forcaOnda *= (1.0 - uExplosionProgress);
    
    if (distClick > 0.0) {
      dirExplosao = normalize(dirExplosao);
      // Empurra as partículas para fora e aumenta o tamanho delas na crista da onda
      pos += dirExplosao * forcaOnda * 250.0;
      diametro += forcaOnda * 15.0;
    }
  }

  // --- 3. ENCOLHER NAS BORDAS ---
  float distBordaX = min(pos.x, uResolution.x - pos.x);
  float distBordaY = min(pos.y, uResolution.y - pos.y);
  float distBorda = min(distBordaX, distBordaY);

  float forcaExplosao = 1.0 - smoothstep(0.0, 20.0, distBorda);

  float anguloExplosao = snoise(vec3(pos.x * 0.1, pos.y * 0.1, tempo * 10.0)) * 6.28318;
  vec2 direcaoExplosao = vec2(cos(anguloExplosao), sin(anguloExplosao));

  pos += direcaoExplosao * forcaExplosao * 300.0;
  diametro = max(2.0, diametro - (forcaExplosao * 8.0)); 

  vec2 clip;
  clip.x = pos.x / uResolution.x * 2.0 - 1.0;
  clip.y = 1.0 - pos.y / uResolution.y * 2.0;
  gl_Position = vec4(clip, 0.0, 1.0);
  gl_PointSize = diametro;

  vDiametro = diametro;
}
`;

const frag = `
precision highp float;
uniform vec4 uFillColor;
uniform vec4 uStrokeColor;
uniform float uStrokeWeight;
varying float vDiametro;

void main() {
  vec2 p = gl_PointCoord - vec2(0.5);
  float dist = length(p);
  if (dist > 0.5) { discard; }
  float strokeNorm = uStrokeWeight / vDiametro;
  float borderStart = 0.5 - strokeNorm;
  vec4 colorFinal = uFillColor;
  if (dist >= borderStart) { colorFinal = uStrokeColor; }
  gl_FragColor = colorFinal;
}
`;

function setup() {
  pixelDensity(CFG.pixelDensityValue);
  createCanvas(CFG.largura, CFG.altura, WEBGL);
  gl = drawingContext;
  program = createShaderProgram(vert, frag);

  aGrid = gl.getAttribLocation(program, "aGrid");
  uResolution = gl.getUniformLocation(program, "uResolution");
  uFrame = gl.getUniformLocation(program, "uFrame");
  uMouse = gl.getUniformLocation(program, "uMouse");

  // Mapeia os novos uniforms da explosão
  uMouseClickPos = gl.getUniformLocation(program, "uMouseClickPos");
  uExplosionProgress = gl.getUniformLocation(program, "uExplosionProgress");

  uVelocidadeTempo = gl.getUniformLocation(program, "uVelocidadeTempo");
  uEscalaRuido = gl.getUniformLocation(program, "uEscalaRuido");
  uMultiplicadorAngulo = gl.getUniformLocation(program, "uMultiplicadorAngulo");
  uOffsetXAmplitude = gl.getUniformLocation(program, "uOffsetXAmplitude");
  uOffsetYAmplitude = gl.getUniformLocation(program, "uOffsetYAmplitude");
  uDiametroBase = gl.getUniformLocation(program, "uDiametroBase");
  uDiametroOscilacao = gl.getUniformLocation(program, "uDiametroOscilacao");
  uFillColor = gl.getUniformLocation(program, "uFillColor");
  uStrokeColor = gl.getUniformLocation(program, "uStrokeColor");
  uStrokeWeight = gl.getUniformLocation(program, "uStrokeWeight");

  createPointBuffer();
  background(CFG.fundoR, CFG.fundoG, CFG.fundoB);
}

function draw() {
  resetMatrix();
  noStroke();
  fill(CFG.fundoR, CFG.fundoG, CFG.fundoB, CFG.fundoAlpha);
  rectMode(CENTER);
  rect(0, 0, width, height);

  // ANIMA O PROGRESSO DA EXPLOSÃO
  if (explosionProgress > 0.0) {
    explosionProgress += 0.025; // Controle de velocidade da onda (maior = mais rápida)
    if (explosionProgress > 1.0) {
      explosionProgress = 0.0; // Desativa quando chega no limite
    }
  }

  gl.useProgram(program);
  gl.viewport(0, 0, width, height);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  sendConfigToGPU();

  gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
  gl.enableVertexAttribArray(aGrid);
  gl.vertexAttribPointer(aGrid, 2, gl.FLOAT, false, 0, 0);

  gl.drawArrays(gl.POINTS, 0, totalPoints);
}

// FUNÇÃO DO P5.JS DETECTA O CLIQUE E DISPARA A ONDA
function mousePressed() {
  clickX = mouseX;
  clickY = mouseY;
  explosionProgress = 0.01; // Inicia o timer da animação
}

function sendConfigToGPU() {
  gl.uniform2f(uResolution, width, height);
  gl.uniform1f(uFrame, frameCount);
  gl.uniform2f(uMouse, constrain(mouseX, 0, width), constrain(mouseY, 0, height));

  // Envia os dados de clique e progresso atual da animação para a GPU
  gl.uniform2f(uMouseClickPos, clickX, clickY);
  gl.uniform1f(uExplosionProgress, explosionProgress);

  gl.uniform1f(uVelocidadeTempo, CFG.velocidadeTempo);
  gl.uniform1f(uEscalaRuido, CFG.escalaRuido);
  gl.uniform1f(uMultiplicadorAngulo, CFG.multiplicadorAngulo);
  gl.uniform1f(uOffsetXAmplitude, CFG.offsetXAmplitude);
  gl.uniform1f(uOffsetYAmplitude, CFG.offsetYAmplitude);
  gl.uniform1f(uDiametroBase, CFG.diametroBase);
  gl.uniform1f(uDiametroOscilacao, CFG.diametroOscilacao);
  gl.uniform4f(uFillColor, CFG.preenchimentoR / 255.0, CFG.preenchimentoG / 255.0, CFG.preenchimentoB / 255.0, CFG.preenchimentoA / 255.0);
  gl.uniform4f(uStrokeColor, CFG.bordaR / 255.0, CFG.bordaG / 255.0, CFG.bordaB / 255.0, CFG.bordaA / 255.0);
  gl.uniform1f(uStrokeWeight, CFG.espessuraBorda);
}

function createPointBuffer() {
  let pontos = [];
  for (let x = 0; x <= width; x += CFG.espacamento) {
    for (let y = 0; y <= height; y += CFG.espacamento) {
      pontos.push(x, y);
    }
  }
  totalPoints = pontos.length / 2;
  pointBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pontos), gl.STATIC_DRAW);
}

function createShaderProgram(vertexSource, fragmentSource) {
  const vertexShader = compileShader(gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
  const shaderProgram = gl.createProgram();
  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  gl.linkProgram(shaderProgram);
  return shaderProgram;
}

function compileShader(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}