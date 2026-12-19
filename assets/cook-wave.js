// Weiter per Handbewegung (Dez. 2026, 100er-Liste C32): im Kochmodus mit nassen Händen vor der Frontkamera wischen.
// Die Kamera liefert nur 64 × 48 Graustufen-Bilder, die auf dem Gerät verglichen werden – nichts wird gespeichert oder gesendet.
// Erkennt: viel Bewegung, deren Schwerpunkt in kurzer Zeit quer durchs Bild wandert. Aus Sicht der Person (Frontkamera spiegelt nicht):
// Hand nach links = weiter, nach rechts = zurück (wie Wischen auf dem Bildschirm). Wird nur auf Knopfdruck geladen.
(()=>{
  "use strict";
  const W = 64, H = 48, STEP_MS = 80;
  let stream = null, video = null, timer = 0, prev = null, track = [], quietUntil = 0, cb = null;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d", { willReadFrequently: true });

  function frame(){
    if(!video || video.readyState < 2) return;
    ctx.drawImage(video, 0, 0, W, H);
    const px = ctx.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H);
    for(let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (px[j] * 3 + px[j + 1] * 4 + px[j + 2]) >> 3;
    const now = performance.now();
    if(prev){
      let mass = 0, sx = 0;
      for(let i = 0; i < g.length; i++){ if(Math.abs(g[i] - prev[i]) > 28){ mass++; sx += i % W; } }
      const share = mass / g.length;
      // 4–55 % des Bilds bewegt sich: eine Hand. Mehr = Licht an/aus oder Gerät bewegt → ignorieren
      if(share > 0.04 && share < 0.55) track.push({ t: now, x: sx / mass / W });
      track = track.filter((p)=> now - p.t < 700);
      if(now > quietUntil && track.length >= 3){
        const dx = track[track.length - 1].x - track[0].x;
        if(Math.abs(dx) > 0.38){
          quietUntil = now + 1200; track = [];
          // Frontkamera: Hand der Person nach links erscheint im Bild rechts → dx > 0 = weiter
          cb?.(dx > 0 ? "next" : "prev");
        }
      }
    }
    prev = g;
  }

  async function start(onWave){
    cb = onWave;
    if(stream) return true;
    try{
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15 } }, audio: false });
    }catch{ stream = null; return false; }
    video = document.createElement("video");
    video.muted = true; video.playsInline = true; video.setAttribute("playsinline", ""); video.srcObject = stream;
    try{ await video.play(); }catch{}
    prev = null; track = []; quietUntil = performance.now() + 800;
    timer = setInterval(frame, STEP_MS);
    return true;
  }
  function stop(){
    clearInterval(timer); timer = 0;
    stream?.getTracks().forEach((t)=> t.stop()); stream = null;
    if(video){ video.srcObject = null; video = null; }
    prev = null; track = []; cb = null;
  }
  window.KOCHBUCH_WAVE = { start, stop, get on(){ return !!stream; } };
})();
