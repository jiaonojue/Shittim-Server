import { el, button, field, input, shortDate, confirmDialog, toast, emptyState } from '../ui.js';
import { api, targetAccount } from '../api.js';
import { gate, loadInto } from './_util.js';

const date = (s) => s ? shortDate(String(s).replace(' ', 'T')) : '-';

export default {
  id: 'total-assault',
  title: '总力战',
  icon: 'bolt',
  needsTarget: true,

  mount(root) {
    return gate(root, { needServer: true, needTarget: true }, (root) => {
      const account = targetAccount();
      const pane = el('div', {});
      root.appendChild(pane);
      const refresh = () => loadInto(pane, () => api.totalAssault(account.serverId), (pane, data) => {
        const change = async (seasonId, control) => {
          const local = seasonId != null;
          const ok = await confirmDialog({
            title: local ? `开启第 ${seasonId} 赛季` : '恢复按日历排期',
            confirmLabel: local ? '开启赛季' : '按日历',
            message: local ? `为 ${account.nickname} 开启为期七天的排名总力战？切换赛季会关闭当前进行中的战斗。`
              : `让 ${account.nickname} 使用日历排期的总力战赛季？切换赛季会关闭当前进行中的战斗。`,
          });
          if (!ok) return;
          control.disabled = true;
          try {
            await api.setTotalAssault(account.serverId, seasonId);
            toast(local ? `第 ${seasonId} 赛季已开启` : '已恢复按日历排期', 'good');
            await refresh();
          } catch (err) {
            toast(err.message, 'bad');
            control.disabled = false;
          }
        };

        const calendar = button('按日历排期', { sm: true });
        calendar.addEventListener('click', () => change(null, calendar));
        const state = ({ Open: '进行中', Close: '已关闭' })[data.state] || data.state;
        pane.appendChild(el('section.card', {},
          el('div.card-head', {}, el('span.tab-mark', {}), el('h3', { text: '排名赛季' }), el('div.spacer', {}), data.localSeason ? calendar : null),
          el('div.card-body', {},
            el('div.row.wrap', {}, el('span.pill.blue', { text: data.localSeason ? '本地赛季' : '日历排期' }),
              el('b', { text: data.seasonId ? `第 ${data.seasonId} 赛季 - ${state}` : state }),
              data.endsAt && data.state === 'Open' ? el('span.muted', { text: `结束于 ${date(data.endsAt)}` }) : null),
            el('p.muted', { text: `最高分 ${data.bestScore.toLocaleString()}  |  总分 ${data.totalScore.toLocaleString()}` }))));

        const search = input({ placeholder: '输入赛季或 Boss' });
        const rows = el('tbody', {});
        const table = el('table.tbl', {}, el('thead', {}, el('tr', {}, ...['赛季', 'Boss', '原始时间', ''].map(text => el('th', { text })))), rows);
        const noMatch = emptyState('没有匹配的赛季');
        const list = data.seasons.map(s => {
          const open = button('开启', { variant: 'primary', sm: true });
          open.disabled = data.localSeason && data.seasonId === s.seasonId && data.state === 'Open';
          open.addEventListener('click', () => change(s.seasonId, open));
          const row = el('tr', {}, el('td', { text: String(s.seasonId) }), el('td', { text: s.boss }),
            el('td.muted', { text: `${date(s.start)} - ${date(s.end)}` }), el('td', {}, open));
          rows.appendChild(row);
          return [row, `${s.seasonId} ${s.boss}`.toLowerCase()];
        });
        const filter = () => {
          const q = search.value.trim().toLowerCase();
          let hits = 0;
          for (const [row, text] of list) {
            const show = text.includes(q);
            row.hidden = !show;
            if (show) hits++;
          }
          table.style.display = hits ? '' : 'none';
          noMatch.style.display = hits ? 'none' : '';
        };
        search.addEventListener('input', filter);
        pane.appendChild(el('section.card', { style: { marginTop: '14px' } },
          el('div.card-head', {}, el('span.tab-mark', {}), el('h3', { text: '赛季列表' })),
          el('div.card-body', {}, field('搜索', search), el('div.list-scroll', {}, table, noMatch))));
        filter();
      });
      refresh();
    });
  },
};
