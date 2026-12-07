import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(source, 'inline application script should exist');

function boot(search = '') {
  const elements = new Map();
  const element = (id = '') => ({ id, hidden:false, value:'', textContent:'', innerHTML:'', dataset:{}, style:{}, classList:{add(){},remove(){},toggle(){}}, addEventListener(){}, select(){}, click(){}, focus(){}, querySelector(){return null}, insertAdjacentHTML(){} });
  const get = id => { if (!elements.has(id)) elements.set(id, element(id)); return elements.get(id); };
  const document = {
    body:{dataset:{}}, querySelector:get, getElementById:get,
    querySelectorAll(selector) {
      if (selector === '#app>section') return ['dashboard','missions','modul','video','tes','studio','teacher'].map(get);
      if (selector === '.modal') return ['md','mg'].map(get);
      return [];
    }, createElement:() => element()
  };
  const store = new Map();
  const context = {
    document, localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    location:{search,hash:''}, history:{pushState(){}}, window:{addEventListener(){}},
    URLSearchParams, URL, Blob, Math, Date, setTimeout(){return 0}, clearTimeout(){},
    scrollTo(){}, navigator:{clipboard:{writeText(){}}}, console
  };
  vm.createContext(context);
  vm.runInContext(`${source}\nglobalThis.__api={missions:M,questions:{pre4:QPRE4,pre5:QPRE5,post4:QPOST4,post5:QPOST5},machine(grade,id){S.grade=grade;cur=M.find(m=>m.id===id);makeMachine();return JSON.parse(JSON.stringify(cur.challenge))},mark(ids){for(const id of ids)S.stars[id]=1},rate(l,n){for(const m of M.filter(x=>x.l===l))S.stars[m.id]=n;return levelRating(l)},missionScore(h,b,p){hintStep=h;BA=b;predictionCorrect=p;return missionStars(3)},teacherReport(logs,grade){S.log=logs;S.grade=grade;guru();return document.querySelector('#s-guru').innerHTML},teacherEntry(){pinM();return document.querySelector('#g').innerHTML},studioGuide(){S.prem.creator=true;ST={n:'Karya',c:0,w:0,a:[],guide:0};studio();const steps=[ST.guide];studioPickCharacter(1);steps.push(ST.guide);studioPickWorld(2);steps.push(ST.guide);studioAddMove(0);steps.push(ST.guide);playS();steps.push(ST.guide);saveP();steps.push(ST.guide);return JSON.stringify({steps,html:document.querySelector('#g').innerHTML,saved:S.proj[S.proj.length-1].n})},can(id){return missionOpen(M.find(m=>m.id===id))},message(){return msg},guardMaze(){S.grade=4;cur=M.find(m=>m.id==='1-a');prediction='';runM();return msg},levelNames:LV}`, context);
  return { api:context.__api, context };
}

test('application renders with fresh storage in normal and demo modes', () => {
  assert.doesNotThrow(() => boot());
  assert.doesNotThrow(() => boot('?demo=1'));
});

test('landing page includes the referenced package prices and Creator Studio benefits', () => {
  assert.match(html, /Paket Kelas · Smart Learning/);
  assert.match(html, /Rp39\.000/);
  assert.match(html, /Paket Keluarga · Creative Plus/);
  assert.match(html, /Rp19\.000/);
  assert.match(html, /Creator Studio Premium/);
  assert.match(html, /simpan sampai 8 proyek/);
  assert.match(html, /href="#video" onclick="go\('video'\)">Video belajar/);
  assert.match(html, /onclick="go\('video'\)">Tonton video/);
  assert.match(html, /href="#studio" onclick="go\('studio'\)">Creator Studio/);
});

test('video library uses direct watch links instead of search results or placeholders', () => {
  assert.match(source, /youtube\.com\/watch\?v=/);
  assert.doesNotMatch(source, /youtube\.com\/results\?search_query=/);
  assert.doesNotMatch(source, /Video segera hadir/);
});

test('Level 3 uses machine missions and map missions stay in enrichment', () => {
  const {api,context} = boot();
  const levels = JSON.parse(vm.runInContext('JSON.stringify(M.filter(m=>m.l===3).map(m=>m.k))', context));
  assert.equal(levels.length, 5);
  assert.ok(levels.every(k => k === 'machine'));
  const enrich = JSON.parse(vm.runInContext('JSON.stringify(M.filter(m=>m.enrichment).map(m=>m.k))', context));
  assert.deepEqual(enrich, ['ship','ship']);
  assert.equal(api.levelNames[3], 'Bilangan Hilang');
});

test('grade 4 and grade 5 machine challenges stay within their number ranges', () => {
  const {api} = boot();
  for (const [grade, max] of [[4,100],[5,1000]]) {
    for (const id of ['3-1','3-2','3-3','3-4','3-5']) {
      const c = api.machine(grade,id);
      assert.ok(c.ans >= 0 && c.ans <= max, `${grade}/${id} answer range`);
      assert.equal(c.options.length, 4);
      const value = grade === 4
        ? (id === '3-1' || id === '3-4' ? c.ans+c.b : id === '3-2' || id === '3-5' ? c.ans-c.b : c.a-c.ans)
        : (id === '3-1' || id === '3-4' ? c.ans*c.b : id === '3-2' || id === '3-5' ? c.ans/c.b : c.a*c.ans);
      assert.equal(value, c.out, `${grade}/${id} equation`);
    }
  }
});

test('pre and post tests have separate five-question banks by grade', () => {
  const {api} = boot();
  for (const bank of Object.values(api.questions)) assert.equal(bank.length, 5);
  assert.notDeepEqual(api.questions.pre4, api.questions.pre5);
  assert.notDeepEqual(api.questions.post4, api.questions.post5);
});

test('level unlocking and the prediction gate follow the lesson flow', () => {
  const {api} = boot();
  assert.equal(api.can('2-1'), false);
  api.mark(['1-0','1-a','1-b','1-1','1-2','1-3']);
  assert.equal(api.can('2-1'), true);
  assert.equal(api.can('2-3'), false);
  assert.match(api.guardMaze(), /prediksi/i);
});

test('Level 1 progresses from one command to two commands before turns', () => {
  const {api} = boot();
  const levelOne = api.missions.filter(m => m.l === 1);
  assert.equal(levelOne[0].id, '1-0');
  assert.equal(levelOne[0].max, 1);
  assert.equal(levelOne[1].id, '1-a');
  assert.equal(levelOne[1].max, 2);
  assert.equal(levelOne[2].id, '1-b');
});

test('every level has several missions and level rewards require all mission stars', () => {
  const {api} = boot();
  for (const level of [1,2,3,4]) {
    assert.ok(api.missions.filter(m => m.l === level).length >= 4, `level ${level} has several challenges`);
    assert.equal(api.rate(level, 1), 1);
    assert.equal(api.rate(level, 2), 2);
    assert.equal(api.rate(level, 3), 3);
  }
});

test('three mission stars require a correct prediction with no hint or failed attempt', () => {
  const {api} = boot();
  assert.equal(api.missionScore(0,0,true), 3);
  assert.equal(api.missionScore(1,0,true), 2);
  assert.equal(api.missionScore(0,1,true), 2);
  assert.equal(api.missionScore(0,0,false), 2);
  assert.equal(api.missionScore(0,0,null), 2);
});

test('hint preview explains that using a hint limits a mission to two stars', () => {
  assert.match(source, /Petunjuk sebelum mulai/);
  assert.match(source, /nilai misi maksimal 2 bintang/);
  assert.match(source, /placeHintBeforeChallenge\(gameM\)/);
  assert.match(source, /Tiga bintang level hanya diberikan jika setiap tantangan/);
  assert.ok(source.includes('data-hint-panel="true"'));
});

test('every regular mission has three authored hint stages', () => {
  const {api} = boot();
  const missing = api.missions.filter(m => m.l > 0 && (!Array.isArray(m.h) || m.h.length !== 3));
  assert.equal(missing.length, 0, `missions missing three hints: ${missing.map(m => m.id).join(', ')}`);
});

test('teacher report isolates the selected grade and reports per student, mission, and concept', () => {
  assert.match(source, /filter\(x=>Number\(x\.grade\)===S\.grade\)/);
  assert.match(source, /Laporan per siswa/);
  assert.match(source, /Rincian per misi/);
  assert.match(source, /Hasil per konsep dan CP/);
  assert.match(source, /sedikitnya 3 percobaan dan keberhasilan di bawah 50%/);
});

test('teacher dashboard uses only the selected grade and applies its stated support rule', () => {
  const {api} = boot();
  const logs = [1,2,3].map(i => ({grade:4,student:'Ayu',mission:'1-a',concept:'Urutan instruksi',success:false,hints:1,predictionCorrect:false}));
  logs.push({grade:5,student:'Bima',mission:'3-1',concept:'Bilangan hilang',success:true,hints:0,predictionCorrect:true});
  const report = api.teacherReport(logs,4);
  assert.match(report, /Ayu/);
  assert.match(report, /Perlu didampingi/);
  assert.doesNotMatch(report, /Bima/);
  assert.match(report, /Urutan instruksi/);
  assert.match(report, /report-kpis/);
  assert.match(report, /Per siswa/);
  assert.match(report, /Pra-tes dan pasca-tes/);
});

test('blocked teacher entry offers the working demo route', () => {
  const {api} = boot();
  const dialog = api.teacherEntry();
  assert.match(dialog, /href="\?demo=1#teacher"/);
  assert.match(dialog, /Buka dasbor demo guru/);
  assert.match(dialog, /Login dan kelas online belum tersedia/);
});

test('Creator Studio tutorial guides the student through every creation step', () => {
  const {api} = boot();
  const guide = JSON.parse(api.studioGuide());
  assert.deepEqual(JSON.parse(JSON.stringify(guide.steps)), [0,1,2,3,4,5]);
  assert.match(guide.html, /Panduan selesai/);
  assert.equal(guide.saved, 'Karya');
});
