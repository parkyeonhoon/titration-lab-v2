/**
 * 공통 UI 렌더링 도우미
 */

export function createEl(tag, className = '', text = null) {
  const el = document.createElement(tag);
  if (className) {
    el.className = className;
  }
  if (text !== null) {
    el.textContent = text;
  }
  return el;
}

/**
 * 선택 카드 목록 + 이유 입력 상자를 만든다 (4번, 5번, 8번에서 공용).
 * @param {{
 *   options: Array<{ value: any, title: string, sub?: string }>,
 *   selectedValue: any,
 *   onSelect: (value: any) => void,
 *   reasonLabel: string,
 *   reasonPlaceholder: string,
 *   reasonValue: string,
 *   onReasonInput: (text: string) => void
 * }} config
 * @returns {HTMLElement}
 */
export function renderChoiceWithReason({
  options,
  selectedValue,
  onSelect,
  reasonLabel,
  reasonPlaceholder,
  reasonValue,
  onReasonInput,
  disabled = false
}) {
  const wrap = createEl('div', 'section-block');
  const grid = createEl('div', 'choice-grid');
  const buttons = [];

  for (const opt of options) {
    const btn = createEl('button', opt.value === selectedValue ? 'choice-card selected' : 'choice-card');
    btn.type = 'button';
    btn.disabled = disabled;
    btn.appendChild(createEl('span', 'choice-card-title', opt.title));
    if (opt.sub) {
      btn.appendChild(createEl('span', 'choice-card-sub', opt.sub));
    }

    btn.addEventListener('click', () => {
      if (disabled) {
        return;
      }
      for (const b of buttons) {
        b.classList.remove('selected');
      }
      btn.classList.add('selected');
      onSelect(opt.value);
    });

    buttons.push(btn);
    grid.appendChild(btn);
  }

  const reasonBlock = createEl('div', 'section-block');
  const label = createEl('label', 'field-label', reasonLabel);
  const textarea = createEl('textarea', 'text-area');
  textarea.placeholder = reasonPlaceholder;
  textarea.value = reasonValue || '';
  textarea.disabled = disabled;
  textarea.addEventListener('input', () => {
    if (disabled) {
      return;
    }
    onReasonInput(textarea.value);
  });

  reasonBlock.append(label, textarea);
  wrap.append(grid, reasonBlock);
  return wrap;
}

export function renderLockedBanner(submittedAt) {
  const timeText = submittedAt ? ` (${new Date(submittedAt).toLocaleString('ko-KR')})` : '';
  return createEl(
    'div',
    'readonly-banner',
    `4차시 해석을 제출하여 읽기 전용으로 전환되었습니다${timeText}. 제출한 내용은 수정할 수 없습니다.`
  );
}
