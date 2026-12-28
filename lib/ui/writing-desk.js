import { generateNextAdventureForStory, summarizeChatMainForStory } from '../core/event-handlers.js';
import { getContext } from '/scripts/extensions.js';

export const writingDesk = `
<section class="sm-writing">
    <strong>续写工作台</strong>
    <small>只在这里预览。选定走向后，修改草稿再发送。</small>
    <div class="sm-actions">
        <button type="button" data-write="plan">构思三条走向</button>
        <button type="button" data-write="review">回顾本章</button>
        <button type="button" data-write="expand">扩写输入框里的剧情</button>
    </div>
    <div class="sm-output" aria-live="polite"></div>
</section>`;

function draft(idea) {
    const field = document.querySelector('#send_textarea');
    if (!field) return toastr.warning('请先打开聊天。');
    if (!idea && !field.value.trim()) return toastr.info('先在聊天输入框写一段剧情梗概。');
    const prefix = idea ? field.value + '\n选定走向：' + idea : field.value;
    field.value = prefix.trim() + '\n请把以上剧情扩写成一段中文小说正文。承接上文的视角、时态和人物语气，用行动、细节与对话推进冲突。写到这段剧情的最后一个动作就停，不列提纲，不提前解决后续矛盾。';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.focus();
}

let busy = false;
document.addEventListener('click', async event => {
    const button = event.target.closest?.('.sm-writing [data-write]');
    if (!button) return;
    if (button.dataset.write === 'expand') return draft();
    if (busy) return;
    const { chat, chatId } = getContext();
    const hasChanged = () => chat !== getContext().chat || chatId !== getContext().chatId;
    if (!chat?.some(m => !m.is_system && m.mes)) return toastr.info('先在当前聊天中写一段正文。');
    const output = button.closest('.sm-writing').querySelector('.sm-output');
    busy = true;
    output.textContent = '正在阅读前文…';
    try {
        const review = button.dataset.write === 'review';
        const result = await (review ? summarizeChatMainForStory() : generateNextAdventureForStory());
        if (hasChanged()) { output.replaceChildren(); return; }
        if (!result) throw new Error('请检查聊天内容和模型连接。');
        if (review) { output.textContent = result; return; }
        const options = result.scenarios.filter(item => item?.premise).slice(0, 3);
        if (!options.length) throw new Error('没有读到可用走向，请重试。');
        output.replaceChildren();
        options.forEach((item, i) => {
            const card = document.createElement('article');
            const heading = document.createElement('strong');
            heading.textContent = (i + 1) + ' · ' + (item.title || '续写方向');
            const body = document.createElement('p');
            body.textContent = [item.premise, ...(Array.isArray(item.hooks) ? item.hooks : [])].join('\n');
            const use = document.createElement('button');
            use.type = 'button';
            use.textContent = '加入草稿';
            use.onclick = () => {
                if (hasChanged()) return toastr.info('聊天已切换，请重新构思。');
                draft(body.textContent);
            };
            card.append(heading, body, use);
            output.append(card);
        });
    } catch (error) {
        output.textContent = '生成失败。' + error.message;
    } finally { busy = false; }
});
