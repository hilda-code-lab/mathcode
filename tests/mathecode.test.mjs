import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(source, 'inline application script should exist');

function boot(search = '') {
  const elements = new Map();
  const element = (id = '') => ({ id, hidden:false, value:'', textContent:'', innerHTML:'', dataset:{}, style:{}, classList:{add(){},remove(){},toggle(){}}, addEventListener(){}, select(){}, click(){}, focus(){} });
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
  vm.runInContext(`${source}\nglobalThis.__api={missions:M,questions:{pre4:QPRE4,pre5:QPRE5,post4:QPOST4,post5:QPOST5},machine(grade,id){S.grade=grade;cur=M.find(m=>m.id===id);makeMachine();return JSON.parse(JSON.stringify(cur.challenge))},mark(ids){for(const id of ids)S.stars[id]=1},can(id){return missionOpen(M.find(m=>m.id===id))},message(){return msg},guardMaze(){S.grade=4;cur=M.find(m=>m.id==='1-a');prediction='';runM();return msg},levelNames:LV}`, context);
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
