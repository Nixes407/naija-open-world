import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

const [dir, output] = process.argv.slice(2);
const desktop = process.argv.includes('--desktop');
fs.mkdirSync(output, { recursive: true });
const server = http.createServer((req, res) => {
  let pathname = decodeURIComponent(req.url.split('?')[0]);
  if (pathname === '/') pathname = '/index.html';
  const file = path.join(dir, pathname);
  try {
    res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.html') ? 'text/html' : file.endsWith('.json') ? 'application/json' : 'application/octet-stream');
    res.end(fs.readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport(desktop ? { width: 1280, height: 720, deviceScaleFactor: 1 } : { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/?gfx=low&drs=0`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.Naija, { timeout: 120000 });
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await new Promise(resolve => setTimeout(resolve, 1500));
  await page.waitForFunction(() => {
    const n = Naija, water = n.graphics.systems.water;
    let ready = !!n.renderer._skyTextures.night;
    water._group.traverse(o => { if (o.isMesh) for (const key of ['map', 'normalMap', 'roughnessMap']) {
      const t = o.material[key]; if (t && !t.image?.width) ready = false;
    } });
    return ready;
  }, { timeout: 60000 });
  const inventory = await page.evaluate(async () => {
    const n = Naija, water = n.graphics.systems.water, g = water._group;
    g.updateMatrixWorld(true);
    const materials = new Map(), geometries = new Map(), textures = new Map(), meshRows = [], canonical = [];
    const shaderProps = m => ({ type: m.type, color: m.color?.getHexString(), roughness: m.roughness, metalness: m.metalness,
      transparent: m.transparent, opacity: m.opacity, side: m.side, depthWrite: m.depthWrite, depthTest: m.depthTest,
      vertexColors: m.vertexColors, emissive: m.emissive?.getHexString(), emissiveIntensity: m.emissiveIntensity,
      normalScale: m.normalScale?.toArray(), maps: ['map','normalMap','roughnessMap'].map(key => {
        const t=m[key]; if(!t)return null;
        return {key,source:t.image?.src?new URL(t.image.src).pathname:'canvas',width:t.image?.width,height:t.image?.height,
          repeat:t.repeat.toArray(),offset:t.offset.toArray(),wrap:[t.wrapS,t.wrapT],filter:[t.minFilter,t.magFilter],colorSpace:t.colorSpace};
      }) });
    g.traverse(o => {
      if (!o.isMesh) return;
      materials.set(o.material.uuid,o.material); geometries.set(o.geometry.uuid,o.geometry);
      for(const t of Object.values(o.material))if(t?.isTexture)textures.set(t.uuid,t);
      const geo=o.geometry, triangles=(geo.index?.count||geo.attributes.position.count)/3;
      meshRows.push({name:o.name,parent:o.parent.name,color:o.material.color?.getHexString(),triangles,position:o.getWorldPosition(o.position.clone()).toArray(),cast:o.castShadow,receive:o.receiveShadow,transparent:o.material.transparent,attributes:Object.keys(geo.attributes)});
      const transformed=geo.clone().applyMatrix4(o.matrixWorld),p=transformed.attributes.position,norm=transformed.attributes.normal,uv=transformed.attributes.uv;
      const material=JSON.stringify(shaderProps(o.material)),flags=[o.castShadow,o.receiveShadow,o.renderOrder];
      for(let i=0;i<(transformed.index?.count||p.count);i+=3){const vertices=[];for(let j=0;j<3;j++){const k=transformed.index?transformed.index.getX(i+j):i+j;vertices.push([
        ...[p.getX(k),p.getY(k),p.getZ(k)].map(v=>Math.round(v*1e4)/1e4),
        ...[norm.getX(k),norm.getY(k),norm.getZ(k),uv.getX(k),uv.getY(k)].map(v=>Math.round(v*1e6)/1e6)
      ])}canonical.push(JSON.stringify([material,flags,vertices]))}transformed.dispose();
    });
    canonical.sort();const bytes=new TextEncoder().encode(canonical.join('\n'));
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
    let geometryBytes=0;for(const geo of geometries.values()){const arrays=new Set();for(const a of Object.values(geo.attributes)){const ar=a.array||a.data?.array;if(!arrays.has(ar)){arrays.add(ar);geometryBytes+=ar.byteLength}}if(geo.index)geometryBytes+=geo.index.array.byteLength}
    const bounds=[];g.traverse(o=>{if(!o.isMesh)return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();const box=o.geometry.boundingBox;bounds.push({name:o.name,parent:o.parent.name,size:box.getSize(o.position.clone().set(0,0,0)).toArray(),frustumCulled:o.frustumCulled,finite:Number.isFinite(o.geometry.boundingSphere.radius)})});
    return {meshCount:meshRows.length,materialCount:materials.size,geometryCount:geometries.size,textureCount:textures.size,totalTriangles:meshRows.reduce((sum,m)=>sum+m.triangles,0),geometryBytes,canonicalHash:hash,meshRows,bounds,materials:[...materials.values()].map(shaderProps),waterStats:water.getGraphicsStats()};
  });
  const results = [];
  for (const mode of ['LOW','MEDIUM','HIGH','RECOMMENDED']) {
    const row = await page.evaluate(async mode => {
      const n=Naija,r=n.renderer,w=n.graphics.systems.water;
      await n.graphics.setMode(mode);
      n.time.setHours(12);n.player.position.set(0,.2,420);r.updateEnvironment(n.time.environment(),n.player.position);
      // Isolate waterfront + sky/lights so full-city animation does not contaminate image comparisons.
      for(const child of r.scene.children)child.visible=child===w._group||child===r.sky||child.isLight||child===r.sunLight.target||child===r.moonLight.target;
      const surface=w._group.getObjectByName('lagoon');w._normalTex.offset.set(.125,.25);
      const views=[['overview',[0,100,850],[0,0,432]],['approach',[0,8,390],[0,0,480]],['near',[0,3,420],[95,0,455]],['away',[0,8,390],[0,8,250]],['west',[-350,4,420],[-330,0,435]]];
      const counts=[];let tally=null;w._group.traverse(o=>{if(!o.isMesh)return;o.onBeforeRender=(_r,_s,_c,geo,_m,group)=>{if(!tally)return;tally.calls++;tally.triangles+=(group?group.count:Math.min(geo.drawRange.count,geo.index?.count||geo.attributes.position.count))/3;tally.objects.push(o.name||o.parent.name)}});
      const images={};for(const [name,pos,target]of views){r.camera.position.set(...pos);r.camera.lookAt(...target);r.camera.updateMatrixWorld(true);r.prepareFrameShadows();tally={calls:0,triangles:0,objects:[]};r.render();counts.push({view:name,camera:pos,target,...tally});if(name==='approach'||name==='near'||name==='west')images[name]=r.canvas.toDataURL('image/png');tally=null;}
      const old=w._normalTex.offset.clone();w.update();const changes=w._normalTex.offset.distanceTo(old);w._normalTex.offset.copy(old);
      return {mode,activeTier:n.graphics.activeTier,waterStats:w.getGraphicsStats(),buffer:[r.canvas.width,r.canvas.height],wavesChanged:changes>0,surface:{position:surface.position.toArray(),normalScale:surface.material.normalScale.toArray(),roughness:surface.material.roughness,metalness:surface.material.metalness,mapSize:[w._normalTex.image.width,w._normalTex.image.height]},counts,images};
    }, mode);
    for(const [view,data]of Object.entries(row.images))fs.writeFileSync(path.join(output,`${mode}-${view}.png`),Buffer.from(data.split(',')[1],'base64'));
    delete row.images;results.push(row);
  }
  fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({viewport:desktop?'desktop':'android-landscape',inventory,results,errors},null,2));
  console.log(JSON.stringify({inventory:{...inventory,meshRows:undefined,bounds:undefined,materials:undefined},results:results.map(x=>({...x,counts:x.counts.map(y=>({...y,objects:undefined}))})),errors},null,2));
  if(errors.length)throw Error(errors.join(';'));
} finally { await browser.close();server.close(); }
