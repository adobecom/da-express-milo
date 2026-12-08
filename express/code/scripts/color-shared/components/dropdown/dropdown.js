import { createTag } from '../../../utils.js';

const CHEVRON = 'M3 3.5L5 5.5L7 3.5';
const CHECK = 'M3.50115 9.50298C3.20135 9.50298 2.91717 9.36821 2.72674 9.13579L0.276542 6.13579C-0.0730679 5.70806 -0.00958785 5.07817 0.418142 4.72856C0.845872 4.37797 1.47673 4.44243 1.82537 4.87016L3.4826 6.89946L8.16228 0.888716C8.50115 0.453166 9.12908 0.372116 9.5656 0.713916C10.0012 1.05279 10.0793 1.68169 9.7404 2.11724L4.2902 9.11724C4.10368 9.35747 3.81754 9.49908 3.51286 9.50298H3.50115Z';
let nextId = 0;

function icon(check = false) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  Object.entries({
    width: '10', height: '10', viewBox: '0 0 10 10', 'aria-hidden': 'true', focusable: 'false',
  }).forEach(([name, value]) => svg.setAttribute(name, value));
  const path = document.createElementNS(svg.namespaceURI, 'path');
  const attributes = check ? { d: CHECK, fill: 'currentColor' } : {
    d: CHEVRON,
    stroke: 'currentColor',
    'stroke-width': '1.5',
    fill: 'none',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  Object.entries(attributes).forEach(([name, value]) => path.setAttribute(name, value));
  svg.append(path);
  return svg;
}

/**
 * Select-only combobox (WAI-ARIA APG): DOM focus stays on the trigger, which announces
 * its label, current value and expanded state; options are tracked with
 * aria-activedescendant.
 */
export default function createDropdown({
  items, value, onChange, ariaLabel, labelledBy, popoverLabel = ariaLabel,
  classPrefix, dataAttribute = 'value',
}) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const id = `color-dropdown-${nextId += 1}`;
  const classes = (part) => `color-dropdown-${part}${classPrefix ? ` ${classPrefix}-${part}` : ''}`;
  const element = createTag('div', {
    class: `color-dropdown${classPrefix ? ` ${classPrefix}-dropdown` : ''}`,
  });
  const trigger = createTag('button', {
    class: classes('trigger'),
    type: 'button',
    role: 'combobox',
    'aria-haspopup': 'listbox',
    'aria-expanded': 'false',
    'aria-controls': id,
    ...(labelledBy ? { 'aria-labelledby': labelledBy } : { 'aria-label': ariaLabel }),
  });
  const text = createTag('span', { class: classes('trigger-text') });
  const chevron = createTag('span', { class: classes('chevron'), 'aria-hidden': 'true' });
  chevron.append(icon());
  trigger.append(text, chevron);
  const popover = createTag('div', {
    class: classes('popover'),
    id,
    role: 'listbox',
    tabindex: '-1',
    ...(labelledBy ? { 'aria-labelledby': labelledBy } : { 'aria-label': popoverLabel }),
  });
  popover.hidden = true;
  const options = [];
  let active = -1;

  function setActive(index) {
    active = index;
    options.forEach((option, i) => option.classList.toggle('is-active', i === index));
    if (options[index]) {
      trigger.setAttribute('aria-activedescendant', options[index].id);
      options[index].scrollIntoView?.({ block: 'nearest' });
    } else {
      trigger.removeAttribute('aria-activedescendant');
    }
  }

  function close(restoreFocus = false) {
    popover.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    element.classList.remove('is-open');
    setActive(-1);
    if (restoreFocus && !trigger.disabled) trigger.focus();
  }

  function setValue(selected) {
    trigger.value = selected;
    text.textContent = items.find((item) => item.value === selected)?.label || selected;
    options.forEach((option) => {
      const current = option.dataset.value === selected;
      option.classList.toggle('is-selected', current);
      option.setAttribute('aria-selected', String(current));
    });
  }

  function select(index) {
    const option = options[index];
    if (!option || trigger.disabled) return;
    const changed = trigger.value !== option.dataset.value;
    setValue(option.dataset.value);
    close(true);
    if (changed) onChange(option.dataset.value);
  }

  items.forEach((item, index) => {
    const option = createTag('div', {
      class: classes('option'),
      id: `${id}-option-${index}`,
      role: 'option',
      'data-value': item.value,
      [`data-${dataAttribute}`]: item.value,
    });
    const check = createTag('span', { class: classes('option-check'), 'aria-hidden': 'true' });
    check.append(icon(true));
    const optionText = createTag('span', { class: classes('option-text') });
    optionText.textContent = item.label;
    option.append(check, optionText);
    // Keep focus on the trigger when an option is pressed.
    option.addEventListener('mousedown', (event) => event.preventDefault(), { signal });
    option.addEventListener('click', (event) => {
      event.stopPropagation();
      select(index);
    }, { signal });
    options.push(option);
    popover.append(option);
  });
  setValue(value);

  function open() {
    if (trigger.disabled) return;
    popover.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    element.classList.add('is-open');
    // Safari does not focus buttons on click; focus is needed for activedescendant and focusout.
    if (document.activeElement !== trigger) trigger.focus({ preventScroll: true });
    setActive(Math.max(options.findIndex((option) => option.classList.contains('is-selected')), 0));
  }

  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    if (popover.hidden) open();
    else close();
  }, { signal });
  document.addEventListener('click', () => close(), { signal });
  element.addEventListener('focusout', (event) => {
    if (!element.contains(event.relatedTarget)) close();
  }, { signal });
  trigger.addEventListener('keydown', (event) => {
    const { key } = event;
    if (popover.hidden) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Home', 'End'].includes(key)) {
        event.preventDefault();
        open();
        if (key === 'Home') setActive(0);
        if (key === 'End') setActive(options.length - 1);
      }
      return;
    }
    let target;
    if (key === 'ArrowDown') target = (active + 1) % options.length;
    if (key === 'ArrowUp') target = (active - 1 + options.length) % options.length;
    if (key === 'Home') target = 0;
    if (key === 'End') target = options.length - 1;
    if (target !== undefined) {
      event.preventDefault();
      setActive(target);
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      select(active);
    } else if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (key === 'Tab') {
      close();
    }
  }, { signal });
  // Space activates buttons on keyup; keydown already handled it.
  trigger.addEventListener('keyup', (event) => {
    if (event.key === ' ') event.preventDefault();
  }, { signal });
  element.append(trigger, popover);
  return {
    element,
    trigger,
    setValue,
    close,
    get isOpen() { return !popover.hidden; },
    setDisabled(disabled) {
      if (disabled) close();
      trigger.disabled = disabled;
    },
    destroy() {
      close();
      lifecycle.abort();
    },
  };
}
