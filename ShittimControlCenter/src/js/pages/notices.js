import { el, frag, clear, button, input, select, toggle, field, toast, confirmDialog } from '../ui.js';
import { api } from '../api.js';
import { gate } from './_util.js';

// Blurbs keyed by ServerNotificationFlag member name. A bit the server enum grows past this list still gets a row, just without a description.
const FLAG_DESC = {
  NewMailArrived: '在大厅弹出新邮件提示。',
  HasUnreadMail: '点亮邮箱角标。有未读邮件时服务端本来就会自动置位。',
  NewToastDetected: '客户端拉取并显示排队中的 toast 通知。',
  CanReceiveArenaDailyReward: '把竞技场每日奖励标记为可领取。',
  ServerMaintenance: '每次回包都会读取，但维护画面本身由右侧的闸门控制，而不是这一位。',
  CannotReceiveMail: '邮箱已满，客户端不再提供领取入口。',
  InventoryFullRewardMail: '告知玩家因背包已满奖励被转入邮箱。',
  CanReceiveClanAttendanceReward: '把社团签到奖励标记为可领取。',
  HasClanApplicant: '社团有待处理的加入申请。',
  HasFriendRequest: '有等待处理的好友请求。',
  CheckConquest: '征服战状态已变化，请重新获取。',
  CanReceiveEliminateRaidReward: '把大决战奖励标记为可领取。',
  CanReceiveMultiFloorRaidReward: '把制约解除决战奖励标记为可领取。',
  CanReceiveProductDailyRecordReward: '把月卡每日奖励标记为可领取。',
  HasUnreadSemiPermanentMail: '长期保留邮箱里有未读邮件。',
};

// The error codes the client has a dedicated screen for. Everything else in WebAPIErrorCode lands on its generic popup, which is what "Other error code" is for.
const GATE_CODES = [
  { value: 28001, name: 'ServerIsUnderMaintenance', desc: '完整维护画面，谁都过不了标题界面。' },
  { value: 28002, name: 'ServerMaintenanceSoon', desc: '即将关服的警告。' },
  { value: 28003, name: 'AccountIsNotInWhiteList', desc: '封闭测试闸门——玩家不在名单内。' },
  { value: 28005, name: 'ServerContentsLock', desc: '内容已锁定。' },
  { value: 27000, name: 'AccountBanned', desc: '封禁画面。' },
  { value: 903, name: 'ClientUpdateRequire', desc: '强制更新提示。' },
  { value: 3, name: 'InvalidSession', desc: '踢回标题界面重新登录。' },
];

export default {
  id: 'notices',
  title: '通知',  icon: 'info',
  needsTarget: false,

  mount(root, { rerender }) {
    return gate(root, { needServer: true }, async (root) => {
      const state = await api.notice();
      let flags = state.flags | 0;

      const flagTag = el('span', {});
      const gateTag = el('span', {});

      const flagBody = el('div', {});
      for (const f of state.availableFlags) {
        const row = el('div.toggle-row', {},
          el('div.tr-text', {}, el('b', { text: f.name }), el('span', { text: FLAG_DESC[f.name] || `位 ${f.value}` })));
        row.appendChild(toggle((flags & f.value) !== 0, (on) => {
          flags = on ? (flags | f.value) : (flags & ~f.value);
          paintFlags();
        }));
        flagBody.appendChild(row);
      }

      const flagCard = el('div.card', { style: { minWidth: '0' } },
        el('div.card-head', {}, el('span.tab-mark', {}), el('h3', { text: '通知标志位' }),
          el('span.sub', { text: '会附加在每个响应上' }), el('div.spacer', {}), flagTag),
        el('div.card-body', { style: { minWidth: '0' } }, flagBody,
          frag('<p class="muted" style="font-size:12px;margin:10px 0 0;line-height:1.6">这些位会与服务端自己计算出的标志按位或合并，所以这里没勾选的位也可能由真实游戏状态触发。登录前的请求以及跳过通知的四种协议不会附加这些位。</p>')));

      const codeSel = select(
        [{ value: '0', label: '关闭 - 正常服务' }]
          .concat(GATE_CODES.map((c) => ({ value: String(c.value), label: `${c.name} - ${c.value}` })))
          .concat([{ value: 'custom', label: '其他错误码...' }]));
      const customCode = input({ type: 'number', value: '' });
      const customField = field('错误码', customCode, '任意 WebAPIErrorCode 数值');
      const msg = input({ value: state.gateMessage || '', placeholder: '服务器正在维护中' });
      const codeNote = el('p.muted', { style: { fontSize: '12px', margin: '-2px 0 14px', lineHeight: '1.6' } });

      const known = GATE_CODES.some((c) => c.value === state.gateError);
      codeSel.value = state.gateError ? (known ? String(state.gateError) : 'custom') : '0';
      if (state.gateError && !known) customCode.value = state.gateError;

      codeSel.addEventListener('change', paintGate);
      customCode.addEventListener('input', paintGate);

      const gateCard = el('div.card', { style: { minWidth: '0' } },
        el('div.card-head', {}, el('span.tab-mark', {}), el('h3', { text: '关闭服务器（维护闸门）' }),
          el('div.spacer', {}), gateTag),
        el('div.card-body', { style: { minWidth: '0' } },
          field('对所有请求返回', codeSel),
          codeNote,
          customField,
          field('提示信息', msg, '随错误包一起下发'),
          frag('<p class="muted" style="font-size:12px;margin:10px 0 0;line-height:1.6">上面这些错误码客户端会自己绘制对应的界面，所以这条提示信息大多只会出现在日志里。只有加密握手保持开放，因为一旦关掉它，客户端无法解密错误，维护画面会退化成连接失败。</p>')));

      const applyBtn = button('应用', { variant: 'primary', iconName: 'save', onClick: apply });
      const clearBtn = button('全部清除', { variant: 'ghost', iconName: 'refresh', onClick: clearAll });
      const bar = el('div.card', { style: { marginTop: '18px' } },
        el('div.card-body', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } },
          applyBtn, clearBtn, el('div.spacer', {}),
          frag('<span class="pill blue"><span class="dot"></span>下一个请求即生效</span>')));

      root.appendChild(el('div.grid-2', { style: { alignItems: 'start' } }, flagCard, gateCard));
      root.appendChild(bar);
      paintFlags();
      paintGate();

      function currentCode() {
        return parseInt(codeSel.value === 'custom' ? customCode.value : codeSel.value, 10) || 0;
      }
      function paintFlags() {
        clear(flagTag);
        const set = state.availableFlags.filter((f) => flags & f.value).length;
        flagTag.appendChild(frag(`<span class="pill ${flags ? 'blue' : ''}"><span class="dot"></span>ServerNotification = ${flags}${set ? ` - 已置位 ${set} 个` : ''}</span>`));
      }
      function paintGate() {
        const code = currentCode();
        customField.style.display = codeSel.value === 'custom' ? '' : 'none';
        const c = GATE_CODES.find((x) => x.value === code);
        codeNote.textContent = c ? c.desc
          : code ? '客户端没有为该错误码准备专门的界面，会退回到通用错误弹窗。'
          : '';
        clear(gateTag);
        gateTag.appendChild(frag(`<span class="pill ${code ? 'warn' : 'good'}"><span class="dot"></span>${code ? '已关闭 - ' + code : '开放'}</span>`));
      }

      async function apply() {
        const code = currentCode();
        if (code && code !== state.gateError) {
          const c = GATE_CODES.find((x) => x.value === code);
          const ok = await confirmDialog({ title: '关闭服务器', confirmLabel: '关闭服务器', danger: true,
            message: `除加密握手外，所有请求都会收到 ${c ? c.name : '错误码 ' + code}，对所有账号生效，直到你把它关掉。正在游戏的玩家会在下一个请求时遇到它。` });
          if (!ok) return;
        }
        try {
          await api.setNotice({ flags, gateError: code, gateMessage: msg.value });
          state.gateError = code;
          toast(code ? '客户端现在会收到错误界面' : '通知设置已应用', code ? 'warn' : 'good', code ? '服务器已关闭' : '已保存');
        } catch (e) { toast(e.message, 'bad'); }
      }
      async function clearAll() {
        try {
          await api.setNotice({ flags: 0, gateError: 0, gateMessage: msg.value });
          toast('已清除全部标志位并重新开放服务器', 'good');
          rerender();
        } catch (e) { toast(e.message, 'bad'); }
      }
    });
  },
};
