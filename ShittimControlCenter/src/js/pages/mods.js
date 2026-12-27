import { el, frag, clear, button, input, field, toast, confirmDialog, modal, openPicker, escapeHtml } from '../ui.js';
import { api } from '../api.js';
import { gate, loadInto, offlinePanel } from './_util.js';

const SECTIONS = [
  { id: 'characters', name: '自定义学生', desc: '把一个学生克隆到空闲 ID 上，可编辑她的资料、属性和学校。' },
];

export default {
  id: 'mods',
  title: '模组',  icon: 'flask',
  needsTarget: false,

  mount(root) {
    let view = 'menu';
    let openId = null;
    let host = null;
    let online = false;

    return gate(root, {}, (r, state) => { host = r; online = state.online; paint(); });

    function paint() {
      clear(host);
      if (view === 'menu') menu();
      else if (!online) host.append(button('返回', { variant: 'ghost', sm: true, onClick: () => go('menu') }), offlinePanel());
      else if (view === 'characters') characters();
      else editor(openId);
    }

    function go(next, id) { view = next; openId = id; paint(); }

    function menu() {
      const list = el('div.picker-list', {});
      for (const s of SECTIONS) {
        const row = frag(`<div class="picker-item"><span class="pi-name">${escapeHtml(s.name)}</span><span class="muted" style="font-size:12px;flex:2;min-width:0">${escapeHtml(s.desc)}</span></div>`);
        row.addEventListener('click', () => go(s.id));
        list.appendChild(row);
      }
      host.appendChild(el('div.card', {},
        el('div.card-head', {}, el('span.tab-mark', {}), el('h3', { text: '游戏数据' })),
        el('div.card-body', {}, list,
          frag('<p class="muted" style="font-size:12px;margin:12px 0 0;line-height:1.6">编辑自定义学生后，请重启服务端和游戏。</p>'))));

      const incident = el('div.card-body', {});
      host.appendChild(el('section.card', { style: { marginTop: '14px' } },
        el('div.card-head', {}, el('span.tab-mark', {}), el('h3', { text: 'Koyuki 事件' })), incident));
      async function readConfig() {
        const cfg = await window.host.configRead();
        if (!cfg.ok) throw new Error('请先启动一次服务端以生成配置文件。');
        return cfg.data;
      }
      const refresh = () => loadInto(incident, readConfig, (body, data) => {
        const on = data.ServerConfiguration?.KoyukiIncident === true;
        const change = button(on ? '关闭' : '启用', { sm: true, variant: on ? 'ghost' : 'primary' });
        change.addEventListener('click', async () => {
          change.disabled = true;
          try {
            const latest = await readConfig();
            (latest.ServerConfiguration ??= {}).KoyukiIncident = !on;
            const saved = await window.host.configWrite(latest);
            if (!saved.ok) throw new Error(saved.error || '保存失败');
            toast(on ? 'Koyuki 事件已关闭' : 'Koyuki 事件已启用', 'good');
            await refresh();
          } catch (err) {
            toast(err.message, 'bad');
            change.disabled = false;
          }
        });
        body.appendChild(el('div.row.wrap', {}, el('p', { text: '在大厅添加一个横幅，并让咖啡厅出现 Koyuki 访客。重启服务端后生效。' }),
          el('div.spacer', {}), el(on ? 'span.pill.good' : 'span.pill', { text: on ? '已启用' : '已关闭' }), change));
      });
      refresh();
    }

    function characters() {
      const back = button('返回', { variant: 'ghost', sm: true, iconName: 'x', onClick: () => go('menu') });
      const add = button('添加学生', { variant: 'primary', sm: true, iconName: 'plus', onClick: importFlow });
      const body = el('div.card-body', {});
      host.appendChild(el('div.card', {},
        el('div.card-head', {}, el('span.tab-mark', {}), el('h3', { text: '自定义学生' }), el('div.spacer', {}), back, add),
        body));

      body.innerHTML = '<div class="empty"><div class="spinner"></div></div>';
      api.modsCharacters().then((data) => {
        clear(body);
        if (!data.characters.length) {
          body.appendChild(frag('<div class="empty"><b>还没有自定义学生</b><span>上传一个 zip 包，它会被克隆到一个空闲的学生 ID 上。</span></div>'));
        } else {
          const list = el('div.picker-list', {});
          for (const c of data.characters) {
            const row = frag(`<div class="picker-item"><span class="pi-id">${c.id}</span><span class="pi-name">${escapeHtml(c.name || '未命名')}</span><span class="tag grey">来自 ${c.donorId}</span>${c.assets.length ? `<span class="tag">${c.assets.length} 个文件</span>` : ''}</div>`);
            row.addEventListener('click', () => go('editor', c.id));
            list.appendChild(row);
          }
          body.appendChild(list);
        }
        body.appendChild(frag(`<p class="muted" style="font-size:12px;margin:12px 0 0;line-height:1.6">会写入 ${data.databases} 份 ExcelDB。首次安装模组时会在每份旁边生成备份。</p>`));
      }).catch((e) => { body.innerHTML = `<div class="empty"><b>加载失败</b><span>${escapeHtml(String(e.message || e))}</span></div>`; });
    }

    async function importFlow() {
      const zipPath = await window.host.pickFile([{ name: '角色模组 zip', extensions: ['zip'] }]);
      if (!zipPath) return;

      let info;
      try { info = await api.modsInspect(zipPath); }
      catch (e) { toast(e.message, 'bad'); return; }

      let donorId = info.donorId || null;
      let donorName = null;

      const name = input({ value: info.name || '', placeholder: '输入学生名称' });
      const id = input({ type: 'number', placeholder: '下一个空闲 ID' });
      const donorLabel = el('div', {});
      const pickDonor = button('选择供体学生', { variant: 'ghost', sm: true, iconName: 'users', onClick: () => {
        openPicker({ title: '选择供体（克隆来源）', loader: (q) => api.staticCharacters(q).then((r) => r.map((x) => ({ id: x.id, name: x.name, sub: `★${x.maxStar}` }))),
          onPick: (it) => { donorId = it.id; donorName = it.name; paintDonor(); } });
      }});
      function paintDonor() {
        clear(donorLabel);
        if (donorId) donorLabel.appendChild(frag(`<div class="chip"><div class="chip-ic">${'★'}</div><div class="chip-main"><b>${escapeHtml(donorName || ('学生 ' + donorId))}</b><span>id ${donorId}</span></div></div>`));
        else donorLabel.appendChild(frag('<div class="muted" style="font-size:12.5px">选择新学生要基于哪个学生的数据来构建</div>'));
      }
      paintDonor();

      const staged = info.assets.length
        ? `<p class="muted" style="font-size:12px;margin:12px 0 0;line-height:1.6">zip 里的 ${info.assets.length} 个美术/音频文件会被复制到 mods 文件夹，但<b>不会</b>被安装——不重新打包游戏资源目录就无法注册新的资源路径，所以她会使用供体学生的立绘。</p>`
        : '<p class="muted" style="font-size:12px;margin:12px 0 0;line-height:1.6">zip 里没有美术资源，她会使用供体学生的立绘。</p>';

      const install = button('安装', { variant: 'primary', iconName: 'download' });
      const cancel = button('取消', { variant: 'ghost' });
      const ref = modal({
        title: '添加自定义学生', wide: true,
        body: el('div', {},
          field('名称', name, '显示在卡片和学生列表里'),
          el('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', margin: '0 0 14px' } }, donorLabel, el('div.spacer', {}), pickDonor),
          field('学生 ID', id, '留空则自动取下一个空闲 ID'),
          frag(`<div class="muted mono" data-selectable style="font-size:11px;overflow-wrap:anywhere">${escapeHtml(zipPath)}</div>`),
          frag(staged)),
        footer: [cancel, install],
      });
      cancel.addEventListener('click', ref.close);
      install.addEventListener('click', async () => {
        if (!donorId) { toast('请先选择供体学生', 'warn'); return; }
        install.disabled = true;
        try {
          const made = await api.modsImport({ zipPath, donorId, id: id.value ? parseInt(id.value, 10) : null, name: name.value.trim(), overrides: info.overrides || {} });
          ref.close();
          toast(`${made.name} 已安装，ID ${made.id}`, 'good', '请重启服务端');
          paint();
        } catch (e) { install.disabled = false; toast(e.message, 'bad'); }
      });
    }

    function editor(id) {
      const back = button('返回', { variant: 'ghost', sm: true, iconName: 'x', onClick: () => go('characters') });
      const body = el('div.card-body', {});
      const head = el('div.card-head', {}, el('span.tab-mark', {}), el('h3', { text: '学生 ' + id }), el('div.spacer', {}), back);
      host.appendChild(el('div.card', {}, head, body));

      body.innerHTML = '<div class="empty"><div class="spinner"></div></div>';
      api.modsCharacter(id).then((d) => {
        clear(body);
        head.querySelector('h3').textContent = `${d.name || '未命名'} - ${id}`;

        const name = input({ value: d.name || '' });
        const inputs = { character: {}, profile: {}, stat: {} };

        function group(title, values, bag, numeric) {
          if (!values) return null;
          const grid = el('div.grid-3', {});
          for (const [key, value] of Object.entries(values)) {
            const box = input({ value: value == null ? '' : value, type: numeric ? 'number' : 'text' });
            bag[key] = { box, was: value == null ? '' : String(value) };
            grid.appendChild(field(key, box));
          }
          return el('div', {}, el('div', { text: title, style: { fontSize: '13px', fontWeight: '600', margin: '18px 0 10px' } }), grid);
        }

        body.appendChild(field('显示名称', name, '该学生指向的 LocalizeEtc 本地化行'));
        body.appendChild(el('div', {},
          group('角色', d.character, inputs.character, false),
          group('资料', d.profile, inputs.profile, false),
          group('属性', d.stat, inputs.stat, true)));

        const save = button('保存', { variant: 'primary', iconName: 'save', onClick: async () => {
          const payload = { name: name.value.trim() };
          for (const part of ['character', 'profile', 'stat']) {
            const changed = {};
            for (const [key, held] of Object.entries(inputs[part])) {
              if (held.box.value !== held.was) changed[key] = held.box.value;
            }
            if (Object.keys(changed).length) payload[part] = changed;
          }
          save.disabled = true;
          try {
            await api.modsUpdate(id, payload);
            toast('已保存 - 重启服务端后生效', 'good');
            go('characters');
          } catch (e) { save.disabled = false; toast(e.message, 'bad'); }
        }});
        const remove = button('删除学生', { variant: 'danger', iconName: 'trash', onClick: async () => {
          const ok = await confirmDialog({ title: '删除学生', confirmLabel: '删除', danger: true,
            message: `所有为 ${id} 克隆的数据行都会从各份 ExcelDB 中删除。已拥有她的账号会保留一条指向不存在 ID 的记录。` });
          if (!ok) return;
          try { await api.modsRemove(id); toast('已删除', 'warn'); go('characters'); }
          catch (e) { toast(e.message, 'bad'); }
        }});

        body.appendChild(el('div.row.wrap', { style: { gap: '10px', marginTop: '20px' } }, save, remove, el('div.spacer', {}),
          d.assets.length ? frag(`<span class="tag grey">${d.assets.length} 个暂存文件</span>`) : null,
          d.donorId ? frag(`<span class="tag">克隆自 ${d.donorId}</span>`) : null));
      }).catch((e) => { body.innerHTML = `<div class="empty"><b>加载失败</b><span>${escapeHtml(String(e.message || e))}</span></div>`; });
    }
  },
};
