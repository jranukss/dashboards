/* @ds-bundle: {"format":4,"namespace":"CC","components":[{"name":"Icon"},{"name":"Button"},{"name":"IconButton"},{"name":"StatusBadge"},{"name":"Tag"},{"name":"ColorDot"},{"name":"LiveDot"},{"name":"Kbd"},{"name":"TextInput"},{"name":"TextArea"},{"name":"Select"},{"name":"Swatch"},{"name":"DateInput"},{"name":"Skeleton"},{"name":"Field"},{"name":"Segmented"},{"name":"SwatchGroup"},{"name":"Combobox"},{"name":"Menu"},{"name":"Tabs"},{"name":"NavItem"},{"name":"StatTile"},{"name":"StatusBar"},{"name":"TaskCard"},{"name":"MeetingRow"},{"name":"DueRow"},{"name":"ChatMessage"},{"name":"Toast"},{"name":"EmptyState"},{"name":"CommandTrigger"},{"name":"Sidebar"},{"name":"PageHeader"},{"name":"BoardColumn"},{"name":"Board"},{"name":"ProjectCard"},{"name":"AgendaPanel"},{"name":"AttentionPanel"},{"name":"ClaudeWorkingPanel"},{"name":"ChatPanel"},{"name":"ClientNotes"},{"name":"Dialog"},{"name":"Drawer"},{"name":"Banner"},{"name":"AppShell"}]} */
(function () {
  'use strict';
  var React = window.React;
  var h = React.createElement;
  var Fragment = React.Fragment;

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
    return out.join(' ');
  }
  function rest(props, omit) {
    var o = {};
    for (var k in props) if (Object.prototype.hasOwnProperty.call(props, k) && omit.indexOf(k) < 0) o[k] = props[k];
    return o;
  }
  function list(v) { return Array.isArray(v) ? v : []; }
  var uidN = 0;
  function useId(given, prefix) {
    var r = React.useRef(null);
    if (r.current === null) { uidN += 1; r.current = given || ((prefix || 'cc') + '-' + uidN); }
    return given || r.current;
  }
  function sr(text) { return h('span', { className: 'cc-sr' }, text); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  /* ------------------------------------------------------------ data */

  var PATHS = {
    home: 'M3 10.5 12 3l9 7.5V21H3z',
    notes: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6',
    plus: 'M12 5v14M5 12h14',
    pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    play: 'm6 4 14 8-14 8z',
    spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5',
    close: 'M6 6l12 12M18 6 6 18',
    calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
    refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
    folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    check: 'M5 12l5 5L20 7',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    menu: 'M4 6h16M4 12h16M4 18h16',
    video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
    terminal: 'M4 5h16v14H4zM7 9l3 3-3 3M12 15h5',
    chat: 'M4 5h16v11H9l-5 4z',
    dots: 'M5 12h.01M12 12h.01M19 12h.01',
    book: 'M5 4a1 1 0 0 1 1-1h13v15H6a1 1 0 0 0-1 1zM5 19a2 2 0 0 0 2 2h12v-3M9 7h6',
    copy: 'M9 9h11v11H9zM5 15V4h11',
    list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    send: 'M4 12 20 4l-6 16-3-7z',
    grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
    chevron: 'm9 6 6 6-6 6',
    chevronDown: 'm6 9 6 6 6-6',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
    undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
    settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1',
    stop: 'M7 7h10v10H7z',
    alert: 'M12 3 2 20h20zM12 10v4M12 17h.01'
  };

  var STATUS = {
    pending: { label: 'Pending' },
    progress: { label: 'In progress' },
    waiting: { label: 'Waiting for you' },
    review: { label: 'In review' },
    done: { label: 'Done' }
  };
  var STATUS_ORDER = ['pending', 'progress', 'waiting', 'review', 'done'];
  var PROJECT = ['cobalt', 'violet', 'green', 'amber', 'rose', 'teal'];

  function projectColor(c) {
    if (!c) return 'var(--project-cobalt)';
    if (PROJECT.indexOf(c) >= 0) return 'var(--project-' + c + ')';
    return c;
  }
  function statusColor(s) { return 'var(--status-' + (STATUS[s] ? s : 'pending') + ')'; }

  /* ------------------------------------------------------------ atoms */

  function Icon(p) {
    var size = p.size || 16;
    return h('svg', {
      className: cx('cc-icon', p.className), width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', strokeWidth: p.strokeWidth || 2, strokeLinecap: 'round', strokeLinejoin: 'round',
      'aria-hidden': p.label ? undefined : 'true', role: p.label ? 'img' : undefined, 'aria-label': p.label
    }, h('path', { d: PATHS[p.name] || PATHS.dots }));
  }

  function Button(p) {
    var variant = p.variant || 'secondary';
    var size = p.size || 'md';
    var Tag = p.href ? 'a' : 'button';
    var o = rest(p, ['variant', 'size', 'icon', 'iconAfter', 'className', 'children', 'type', 'loading', 'onClick']);
    if (!p.href) o.type = p.type || 'button';
    o.className = cx('cc-btn', 'cc-focus', 'cc-btn--' + variant, size !== 'md' && 'cc-btn--' + size, p.loading && 'cc-btn--loading', p.className);
    if (p.loading) { o['aria-busy'] = 'true'; o['aria-disabled'] = 'true'; }
    o.onClick = p.loading ? function (e) { e.preventDefault(); } : p.onClick;
    var iconSize = size === 'sm' ? 14 : 16;
    return h(Tag, o,
      p.loading ? h('span', { className: 'cc-spin', 'aria-hidden': 'true', style: { width: iconSize, height: iconSize } }) : p.icon ? h(Icon, { name: p.icon, size: iconSize }) : null,
      p.children,
      p.iconAfter ? h(Icon, { name: p.iconAfter, size: iconSize }) : null);
  }

  function IconButton(p) {
    var size = p.size || 'md';
    var o = rest(p, ['variant', 'size', 'icon', 'label', 'className', 'loading']);
    o.type = 'button';
    o['aria-label'] = p.label;
    o.title = p.label;
    if (p.loading) { o['aria-busy'] = 'true'; o['aria-disabled'] = 'true'; o.onClick = undefined; }
    o.className = cx('cc-btn', 'cc-focus', 'cc-btn--icon', 'cc-btn--' + (p.variant || 'secondary'), size !== 'md' && 'cc-btn--' + size, p.loading && 'cc-btn--spinning', p.className);
    return h('button', o, h(Icon, { name: p.icon, size: size === 'sm' ? 14 : 16 }));
  }

  function StatusBadge(p) {
    var s = STATUS[p.status] ? p.status : 'pending';
    return h('span', { className: cx('cc-badge', 'caption', 'cc-badge--' + s, p.className) },
      h('span', { className: 'cc-badge__dot', 'aria-hidden': 'true' }), p.children || STATUS[s].label);
  }

  function Tag(p) {
    var tone = p.tone || 'neutral';
    var icon = p.icon || (tone === 'claude' ? 'spark' : null);
    return h('span', { className: cx('cc-tag', 'caption', 'cc-tag--' + tone, p.mono && 'cc-tag--mono', p.className), title: p.title },
      icon ? h(Icon, { name: icon, size: 12 }) : null, h('span', { className: 'cc-tag__text' }, p.children));
  }

  function ColorDot(p) {
    var size = p.size || 10;
    return h('span', { className: cx('cc-dot', p.className), 'aria-hidden': 'true', style: { width: size, height: size, background: projectColor(p.color), opacity: p.faded ? 0.45 : 1 } });
  }

  function LiveDot(p) {
    return h('span', { className: cx('cc-live', 'cc-live--' + (p.tone || 'progress'), p.pulse && 'cc-live--pulse', p.className), 'aria-hidden': 'true' });
  }

  function Kbd(p) { return h('kbd', { className: cx('cc-kbd', 'mono-sm', p.className) }, p.children); }

  function TextInput(p) {
    var o = rest(p, ['className', 'invalid']);
    o.className = cx('cc-input', 'cc-focus', p.className);
    if (p.invalid) o['aria-invalid'] = 'true';
    return h('input', o);
  }
  function TextArea(p) {
    var o = rest(p, ['className', 'invalid']);
    o.className = cx('cc-textarea', 'cc-focus', p.className);
    if (p.invalid) o['aria-invalid'] = 'true';
    return h('textarea', o);
  }
  function Select(p) {
    var o = rest(p, ['className', 'options', 'invalid', 'readOnly']);
    o.className = cx('cc-select', 'cc-focus', p.readOnly && 'cc-select--readonly', p.className);
    if (p.invalid) o['aria-invalid'] = 'true';
    if (p.readOnly) {
      /* A native select ignores readonly: keep it focusable and readable, but block every change. */
      o['aria-readonly'] = 'true';
      o.onMouseDown = function (e) { e.preventDefault(); };
      o.onKeyDown = function (e) { if (e.key !== 'Tab' && e.key !== 'Shift') e.preventDefault(); };
      o.onChange = undefined;
    }
    return h('select', o, list(p.options).map(function (opt) {
      var v = typeof opt === 'string' ? { value: opt, label: opt } : opt;
      return h('option', { key: v.value, value: v.value }, v.label);
    }));
  }

  function Swatch(p) {
    var name = p.label || cap(p.color);
    return h('button', {
      type: 'button', role: 'radio', className: cx('cc-swatch', 'cc-focus', p.className), 'aria-label': name, title: name,
      'aria-checked': p.selected ? 'true' : 'false', tabIndex: p.tabIndex, disabled: p.disabled,
      onClick: p.onClick, onKeyDown: p.onKeyDown, style: { background: projectColor(p.color) }
    }, p.selected ? h(Icon, { name: 'check', size: 16, strokeWidth: 2.5 }) : null);
  }

  /* Date picker plus Clear (Q-034): a native date input, so the OS picker and keyboard entry both work. */
  function DateInput(p) {
    var o = rest(p, ['className', 'onClear', 'clearLabel', 'invalid']);
    o.type = 'date';
    o.className = cx('cc-input', 'cc-date__input', 'cc-focus');
    if (p.invalid) o['aria-invalid'] = 'true';
    var hasValue = p.value != null ? !!p.value : !!p.defaultValue;
    var ref = React.useRef(null);
    o.ref = ref;
    /* After Clear the button is disabled (nothing to clear), so focus moves to the date field. */
    function clear(e) { if (p.onClear) p.onClear(e); if (ref.current) ref.current.focus(); }
    return h('div', { className: cx('cc-date', p.className) }, h('input', o),
      p.onClear || hasValue ? h(Button, { variant: 'ghost', onClick: clear, disabled: p.disabled || !hasValue, 'aria-label': (p.clearLabel || 'Clear') + (p['aria-label'] ? ' ' + p['aria-label'] : ' due date') }, p.clearLabel || 'Clear') : null);
  }

  /* A neutral placeholder block shown while data loads. Never shows zeros or sample text. */
  function Skeleton(p) {
    var lines = p.lines || 1;
    var out = [];
    for (var i = 0; i < lines; i++) out.push(h('span', { key: i, className: 'cc-skel__bar', style: { width: i === lines - 1 && lines > 1 ? '60%' : (p.width || '100%'), height: p.height || 12 } }));
    return h('span', { className: cx('cc-skel', p.className), 'aria-hidden': 'true' }, out);
  }

  /* ------------------------------------------------------------ molecules */

  function Field(p) {
    var hintId = p.htmlFor ? p.htmlFor + '-hint' : undefined;
    var errId = p.htmlFor ? p.htmlFor + '-error' : undefined;
    var describedBy = cx(p.hint && hintId, p.error && errId) || undefined;
    var child = p.children;
    if (React.isValidElement(child) && describedBy) {
      var extra = { 'aria-describedby': describedBy };
      if (p.error) { extra['aria-invalid'] = 'true'; extra.invalid = true; }
      child = React.cloneElement(child, extra);
    }
    return h('div', { className: cx('cc-field', p.error && 'cc-field--invalid', p.className) },
      h('label', { className: 'cc-field__label small', htmlFor: p.htmlFor, style: { fontWeight: 600 } },
        p.label, p.hint ? h('span', { id: hintId, className: 'cc-field__hint caption' }, p.hint) : null),
      child,
      p.error ? h('span', { id: errId, className: 'cc-field__error caption', role: 'alert' }, h(Icon, { name: 'alert', size: 12 }), p.error) : null);
  }

  /* Radio group with roving focus: arrow keys move and select (WAI-ARIA radio group). */
  function useRoving(options, value, select) {
    return function (e) {
      var keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      if (!(e.key in keys)) return;
      e.preventDefault();
      var i = 0;
      options.forEach(function (o, k) { if (o.value === value) i = k; });
      var next = options[(i + keys[e.key] + options.length) % options.length];
      select(next.value);
      var group = e.currentTarget.parentNode;
      var btns = group ? group.querySelectorAll('[role="radio"]') : [];
      var idx = options.indexOf(next);
      if (btns[idx]) btns[idx].focus();
    };
  }

  function Segmented(p) {
    var opts = list(p.options);
    var state = React.useState(p.value || p.defaultValue || (opts[0] || {}).value);
    var value = p.value !== undefined ? p.value : state[0];
    function select(v) { state[1](v); if (p.onChange) p.onChange(v); }
    var onKey = useRoving(opts, value, select);
    return h('div', { className: cx('cc-seg', p.className), role: 'radiogroup', 'aria-label': p.label, 'aria-disabled': p.disabled ? 'true' : undefined },
      opts.map(function (o) {
        var on = value === o.value;
        return h('button', {
          key: o.value, type: 'button', role: 'radio', className: 'cc-seg__opt cc-focus', 'aria-checked': on ? 'true' : 'false',
          tabIndex: on ? 0 : -1, disabled: p.disabled, onKeyDown: onKey,
          onClick: function () { select(o.value); }
        }, on ? h(Icon, { name: 'check', size: 12, strokeWidth: 3, className: 'cc-seg__check' }) : null, o.label);
      }));
  }

  /* The project colour choice: six swatches as one radio group named "Color". */
  function SwatchGroup(p) {
    var colors = list(p.colors).length ? p.colors : PROJECT;
    var opts = colors.map(function (c) { return { value: c }; });
    var state = React.useState(p.value || p.defaultValue || colors[0]);
    var value = p.value !== undefined ? p.value : state[0];
    function select(v) { state[1](v); if (p.onChange) p.onChange(v); }
    var onKey = useRoving(opts, value, select);
    var lid = useId(p.id, 'cc-swatches');
    return h('div', { className: cx('cc-swatches', p.className) },
      h('span', { id: lid, className: 'cc-field__label small', style: { fontWeight: 600 } }, p.label || 'Color'),
      h('div', { className: 'cc-swatches__row', role: 'radiogroup', 'aria-labelledby': lid },
        colors.map(function (c) {
          return h(Swatch, { key: c, color: c, selected: value === c, tabIndex: value === c ? 0 : -1, disabled: p.disabled, onKeyDown: onKey, onClick: function () { select(c); } });
        })));
  }

  /* A searchable picker for long lists (the Project picker past 12 projects): ARIA 1.2 combobox with a listbox. */
  function Combobox(p) {
    var opts = list(p.options).map(function (o) { return typeof o === 'string' ? { value: o, label: o } : o; });
    var sel = opts.filter(function (o) { return o.value === (p.value !== undefined ? p.value : p.defaultValue); })[0];
    var qs = React.useState(sel ? sel.label : '');
    var os = React.useState(!!p.defaultOpen);
    var as = React.useState(0);
    var id = useId(p.id, 'cc-combo');
    var q = qs[0], open = os[0], active = as[0];
    var shown = opts.filter(function (o) { return !q || (sel && q === sel.label) || o.label.toLowerCase().indexOf(q.toLowerCase()) >= 0; });
    function pick(o) { qs[1](o.label); os[1](false); if (p.onChange) p.onChange(o.value); }
    function onKey(e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); os[1](true); as[1](Math.min(active + 1, shown.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); as[1](Math.max(active - 1, 0)); }
      else if (e.key === 'Enter' && open && shown[active]) { e.preventDefault(); pick(shown[active]); }
      else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); os[1](false); }
    }
    return h('div', { className: cx('cc-combo', p.className) },
      h('input', {
        id: id, className: 'cc-input cc-focus', role: 'combobox', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': id + '-list',
        'aria-autocomplete': 'list', 'aria-activedescendant': open && shown[active] ? id + '-opt-' + active : undefined,
        'aria-describedby': p['aria-describedby'], 'aria-invalid': p['aria-invalid'] || (p.invalid ? 'true' : undefined), value: q, placeholder: p.placeholder || 'Type to find a project', disabled: p.disabled,
        onChange: function (e) { qs[1](e.target.value); os[1](true); as[1](0); }, onKeyDown: onKey,
        onFocus: function () { if (p.openOnFocus) os[1](true); }
      }),
      open ? h('ul', { id: id + '-list', role: 'listbox', tabIndex: -1, className: 'cc-combo__list' },
        shown.length ? shown.map(function (o, i) {
          return h('li', {
            key: o.value, id: id + '-opt-' + i, role: 'option', 'aria-selected': i === active ? 'true' : 'false',
            className: cx('cc-combo__opt', i === active && 'cc-combo__opt--active'),
            onMouseDown: function (e) { e.preventDefault(); pick(o); }
          }, o.color ? h(ColorDot, { color: o.color, size: 8 }) : null, o.label);
        }) : h('li', { className: 'cc-combo__none caption', role: 'presentation' }, p.emptyText || 'No project matches')) : null);
  }

  /* Menu button: a button that opens a short list of actions (WAI-ARIA menu button). Used for ⋯ and the card's Move menu. */
  function Menu(p) {
    var os = React.useState(!!p.defaultOpen);
    var open = os[0];
    var id = useId(p.id, 'cc-menu');
    var items = list(p.items);
    function close() { os[1](false); }
    function onKey(e) {
      var all = e.currentTarget.querySelectorAll('[role="menuitem"]');
      var i = Array.prototype.indexOf.call(all, document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); if (all.length) all[(i + 1) % all.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (all.length) all[(i - 1 + all.length) % all.length].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    }
    var trigger = p.icon && !p.children
      ? h('button', { type: 'button', id: id + '-btn', className: cx('cc-btn', 'cc-focus', 'cc-btn--icon', 'cc-btn--' + (p.variant || 'secondary'), p.size === 'sm' && 'cc-btn--sm', p.triggerClassName), 'aria-label': p.label, title: p.triggerTitle || p.label, 'aria-haspopup': 'menu', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': id, 'aria-roledescription': p.triggerRole, onKeyDown: p.onTriggerKeyDown, onClick: function () { os[1](!open); } }, h(Icon, { name: p.icon, size: p.size === 'sm' ? 14 : 16 }))
      : h(Button, { id: id + '-btn', variant: p.variant, size: p.size, icon: p.icon, iconAfter: 'chevronDown', 'aria-haspopup': 'menu', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': id, onClick: function () { os[1](!open); } }, p.children || p.label);
    return h('div', { className: cx('cc-menu', p.className) }, trigger,
      open ? h('div', { id: id, role: 'menu', 'aria-labelledby': id + '-btn', className: cx('cc-menu__list', p.align === 'end' && 'cc-menu__list--end'), onKeyDown: onKey },
        items.map(function (it, i) {
          if (it.separator) return h('div', { key: i, role: 'separator', className: 'cc-menu__sep' });
          if (it.heading) return h('div', { key: i, role: 'presentation', className: 'cc-menu__heading overline' }, it.heading);
          return h('button', { key: i, type: 'button', role: 'menuitem', tabIndex: -1, disabled: it.disabled, className: cx('cc-menu__item', it.danger && 'cc-menu__item--danger'), onClick: function () { close(); if (it.onSelect) it.onSelect(); } },
            it.icon ? h(Icon, { name: it.icon, size: 16 }) : h('span', { className: 'cc-menu__noicon', 'aria-hidden': 'true' }), h('span', { className: 'cc-menu__label' }, it.label), it.hint ? h('span', { className: 'cc-menu__hint caption' }, it.hint) : null);
        })) : null);
  }

  /* Sections of one page. With hrefs (each tab has a URL) it is a nav of links with aria-current, not an ARIA tablist. */
  function Tabs(p) {
    var tabs = list(p.tabs);
    var state = React.useState(p.active || (tabs[0] || {}).id);
    var active = p.active !== undefined ? p.active : state[0];
    var asLinks = tabs.some(function (t) { return t.href; });
    function count(t) { return t.count != null ? h(Fragment, null, ' ', h('span', { className: 'cc-tab__count mono-sm' }, t.count), sr(' ' + (t.countLabel || 'open tasks'))) : null; }
    if (asLinks) {
      return h('nav', { className: cx('cc-tabs', p.className), 'aria-label': p.label || 'Sections' },
        tabs.map(function (t) {
          return h('a', { key: t.id, href: t.href, className: 'cc-tab cc-focus', 'aria-current': active === t.id ? 'page' : undefined, onClick: function () { state[1](t.id); if (p.onChange) p.onChange(t.id); } }, t.label, count(t));
        }));
    }
    return h('div', { className: cx('cc-tabs', p.className), role: 'tablist', 'aria-label': p.label || 'Sections' },
      tabs.map(function (t) {
        return h('button', {
          key: t.id, type: 'button', role: 'tab', className: 'cc-tab cc-focus', 'aria-selected': active === t.id ? 'true' : 'false', tabIndex: active === t.id ? 0 : -1,
          onClick: function () { state[1](t.id); if (p.onChange) p.onChange(t.id); }
        }, t.label, count(t));
      }));
  }

  function NavItem(p) {
    var lead = p.color ? h(ColorDot, { color: p.color, size: 9, faded: p.faded }) : p.icon ? h(Icon, { name: p.icon, size: 17 }) : null;
    var isDisclosure = p.expanded !== undefined;
    var meta = p.meta != null && p.meta !== '' ? h('span', { className: cx('cc-nav__meta', typeof p.meta === 'number' ? 'mono-sm' : 'caption', p.metaTone === 'danger' && 'cc-nav__meta--danger'), },
      p.metaTone === 'danger' ? h(Icon, { name: 'alert', size: 12 }) : null, p.meta) : null;
    return h(p.href ? 'a' : 'button', {
      href: p.href, type: p.href ? undefined : 'button', onClick: p.onClick, title: p.title,
      className: cx('cc-nav', 'cc-focus', p.muted && 'cc-nav--muted', p.className), 'aria-current': p.active ? 'page' : undefined,
      'aria-expanded': isDisclosure ? (p.expanded ? 'true' : 'false') : undefined, 'aria-controls': p.controls
    }, lead, h('span', { className: 'cc-nav__label' }, p.label), meta ? ' ' : null, meta, p.metaLabel && meta ? sr(' ' + p.metaLabel) : null);
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function StatTile(p) {
    var s = STATUS[p.status] ? p.status : 'pending';
    var n = p.count || 0;
    var label = p.label || STATUS[s].label;
    if (p.loading) {
      return h('div', { className: cx('cc-stat', p.className), 'aria-busy': 'true' },
        h('span', { className: 'cc-stat__label caption' }, h('span', { className: 'cc-badge__dot', style: { background: statusColor(s) } }), label),
        h(Skeleton, { width: 56, height: 32 }));
    }
    return h('div', { className: cx('cc-stat', p.className) },
      h('span', { className: 'cc-stat__label caption', 'aria-hidden': 'true' },
        s === 'waiting' && n > 0 ? h(LiveDot, { tone: 'waiting', pulse: p.pulse }) : h('span', { className: 'cc-badge__dot', style: { background: statusColor(s) } }),
        label),
      h('span', { className: cx('cc-stat__value', 'stat', n === 0 && 'cc-stat__value--zero'), 'aria-hidden': 'true' }, pad2(n)),
      sr((p.srLabel || label) + ', ' + n),
      h('span', { className: 'cc-stat__rail', 'aria-hidden': 'true', style: { background: statusColor(s), opacity: n === 0 ? 0.25 : 1 } }));
  }

  function StatusBar(p) {
    var counts = p.counts || {};
    var total = 0;
    STATUS_ORDER.forEach(function (s) { total += counts[s] || 0; });
    var label = p.label || STATUS_ORDER.filter(function (s) { return counts[s]; }).map(function (s) { return counts[s] + ' ' + STATUS[s].label.toLowerCase(); }).join(', ') || 'No tasks';
    return h('div', { className: cx('cc-bar', p.size === 'lg' && 'cc-bar--lg', p.className), role: 'img', 'aria-label': label },
      total === 0 ? null : STATUS_ORDER.filter(function (s) { return counts[s]; }).map(function (s) {
        return h('span', { key: s, className: 'cc-bar__seg', style: { width: (counts[s] / total * 100) + '%', background: statusColor(s) } });
      }));
  }

  function Priority(p) {
    var n = p.level === 'high' ? 3 : p.level === 'medium' ? 2 : 1;
    var name = cap(p.level) + ' priority';
    return h('span', { className: 'cc-prio', role: 'img', 'aria-label': name, title: name },
      h('i', { className: n >= 1 ? 'on' : '', style: { height: 5 } }), h('i', { className: n >= 2 ? 'on' : '', style: { height: 8 } }), h('i', { className: n >= 3 ? 'on' : '', style: { height: 11 } }));
  }

  var ACTIONS = {
    start: { label: 'Start in Claude', icon: 'play', variant: 'secondary' },
    open: { label: 'Open conversation', icon: 'chat', variant: 'secondary' },
    respond: { label: 'Respond', icon: 'chat', variant: 'primary' },
    retry: { label: 'Try again', icon: 'refresh', variant: 'secondary' }
  };

  function TaskCard(p) {
    var s = STATUS[p.status] ? p.status : 'pending';
    var a = ACTIONS[p.action];
    var liveTone = p.liveTone || (s === 'waiting' ? 'waiting' : 'progress');
    var dueText = p.due ? (p.dueState === 'late' && p.dueLate ? p.due + ' · ' + p.dueLate : p.due) : null;
    var openName = [p.title, STATUS[s].label, p.due ? 'due ' + p.due + (p.dueState === 'late' ? ', late' : '') : null, p.priority && p.priority !== 'none' ? cap(p.priority) + ' priority' : null].filter(Boolean).join(', ');
    var btn = a ? h(Button, { size: 'sm', variant: a.variant, icon: a.icon, loading: p.actionLoading, onClick: p.onAction, 'aria-label': a.label + ': ' + p.title }, a.label) : null;
    if (p.loading) {
      return h('article', { className: cx('cc-task', 'cc-task--loading', p.className), 'aria-busy': 'true' }, h(Skeleton, { lines: 2, height: 12 }), h(Skeleton, { width: '40%', height: 10 }));
    }
    return h('article', { className: cx('cc-task', p.readOnly && 'cc-task--readonly', p.dragging && 'cc-task--dragging', p.className) },
      h('span', { className: 'cc-task__rail', 'aria-hidden': 'true', style: { background: statusColor(s) } }),
      h('div', { className: 'cc-task__top' },
        h('h3', { className: 'cc-task__title body-strong' },
          h('button', { type: 'button', className: 'cc-task__open cc-focus', onClick: p.onOpen, 'aria-label': openName }, h('span', { className: 'cc-task__titletext', title: p.title }, p.title))),
        p.readOnly ? null : (p.moveMenu
          ? h(Menu, { icon: 'grip', label: 'Move ' + p.title, triggerTitle: 'Drag to move, or click for options', triggerRole: 'draggable', variant: 'ghost', size: 'sm', align: 'end', items: p.moveMenu, defaultOpen: p.moveMenuOpen, className: 'cc-task__gripmenu', triggerClassName: 'cc-task__grip',
              onTriggerKeyDown: function (e) { if (e.key === ' ') { e.preventDefault(); if (p.onGripKeyDown) p.onGripKeyDown(e); } } })
          : h('button', { type: 'button', className: 'cc-task__grip cc-focus', 'aria-label': 'Move ' + p.title, 'aria-roledescription': 'draggable', title: 'Drag to move, or press Space', onKeyDown: p.onGripKeyDown }, h(Icon, { name: 'grip', size: 16 })))),
      p.live ? h('span', { className: cx('cc-task__live', 'caption', 'cc-task__live--' + liveTone) },
        liveTone === 'error' ? h(Icon, { name: 'alert', size: 12 }) : liveTone === 'idle' ? h(Icon, { name: 'clock', size: 12 }) : h(LiveDot, { tone: liveTone === 'waiting' ? 'waiting' : 'progress', pulse: p.livePulse }), p.live) : null,
      p.question ? h('p', { className: 'cc-task__question small', title: p.question }, h('span', { className: 'cc-task__questiontext' }, p.question)) : null,
      h('div', { className: 'cc-task__meta caption' },
        p.claude ? h(Tag, { tone: 'claude' }, 'Claude') : null,
        p.project ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } }, h(ColorDot, { color: p.project.color, size: 8 }), p.project.name) : null,
        dueText ? h('span', { className: cx('cc-task__due', p.dueState === 'late' && 'cc-task__due--late') }, h(Icon, { name: p.dueState === 'late' ? 'alert' : 'clock', size: 12 }), dueText) : null,
        p.priority && p.priority !== 'none' ? h(Priority, { level: p.priority }) : null),
      btn && !p.readOnly ? h('div', { className: 'cc-task__actions' }, btn) : null);
  }

  function MeetingRow(p) {
    var join = p.joinUrl ? h(Button, { href: p.joinUrl, size: p.next ? 'md' : 'sm', variant: p.next ? 'secondary' : 'ghost', icon: 'video', target: '_blank', rel: 'noreferrer', 'aria-label': 'Join ' + p.title }, 'Join') : null;
    if (p.next) {
      return h('div', { className: cx('cc-meet', 'cc-meet--next', p.className) },
        h('div', { className: 'cc-meet__head' },
          p.startsIn ? h('span', { className: cx('cc-meet__soon', 'caption', p.now && 'cc-meet__soon--now') }, p.startsIn) : null,
          h('span', { className: 'cc-meet__time mono-sm' }, p.time + (p.end ? ' – ' + p.end : ''))),
        h('div', { className: 'cc-meet__title title' }, p.title),
        p.meta ? h('div', { className: 'cc-meet__meta small' }, p.meta) : null,
        join ? h('div', null, join) : null);
    }
    return h('div', { className: cx('cc-meet', p.className) },
      h('span', { className: 'cc-meet__time mono-sm' }, p.time),
      h('span', { className: 'cc-meet__body' }, h('span', { className: 'cc-meet__title body-strong' }, p.title), p.meta ? h('span', { className: 'cc-meet__meta caption' }, p.meta) : null),
      join);
  }

  /* TR-005 (WCAG 2.5.3 Label in Name): the name is built from the visible content, in visible order, so voice control
     and axe agree. Only the full date (which sighted users infer from the layout) is added, as hidden text at the end. */
  function DueRow(p) {
    return h('button', { type: 'button', className: cx('cc-due', 'cc-focus', p.className), onClick: p.onClick, 'aria-label': p.label },
      h('span', { className: cx('cc-due__date', !p.day && 'cc-due__date--none') },
        p.day ? h(Fragment, null, h('span', { className: 'cc-due__day' }, p.day), ' ', h('span', { className: 'cc-due__mon mono-xs' }, p.month)) : h('span', { className: 'cc-due__mon mono-xs' }, 'No date')),
      ' ',
      h('span', { className: 'cc-due__body' },
        h('span', { className: 'cc-due__title body-strong' }, p.title),
        ' ',
        h('span', { className: 'cc-due__meta caption' },
          p.project ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } }, h(ColorDot, { color: p.project.color, size: 8 }), p.project.name) : h('span', null, 'General task'),
          ' ',
          h(StatusBadge, { status: p.status }))),
      p.relative ? h(Fragment, null, ' ', h('span', { className: cx('cc-due__rel', 'caption', p.late && 'cc-due__rel--late') }, p.late ? h(Icon, { name: 'alert', size: 12 }) : null, p.relative)) : null,
      p.fullDate ? sr(', due ' + p.fullDate) : null);
  }

  /* A code block can scroll sideways; the bubble then needs a tab stop and a name (axe scrollable-region-focusable). */
  function hasCode(node, depth) {
    depth = depth || 0;
    if (depth > 4 || node == null || typeof node !== 'object') return false;
    if (Array.isArray(node)) return node.some(function (n) { return hasCode(n, depth + 1); });
    if (node.type === 'pre') return true;
    return node.props ? hasCode(node.props.children, depth + 1) : false;
  }

  function ChatMessage(p) {
    var from = p.from || 'assistant';
    if (from === 'tool') {
      return h('div', { className: cx('cc-msg', 'cc-msg--tool', 'caption', p.className) }, h(Icon, { name: 'terminal', size: 12 }), h('span', null, p.children), p.time ? h('span', { className: 'cc-msg__time mono-xs' }, p.time) : null);
    }
    var who = from === 'you' ? 'You' : from === 'claude' ? 'Claude' : 'Assistant';
    return h('div', { className: cx('cc-msg', 'cc-msg--' + from, p.final && 'cc-msg--final', p.className) },
      h('span', { className: 'cc-msg__who caption' }, p.final ? "Claude's final message" : who, p.time ? ' · ' + p.time : '', sr(' said:')),
      h('div', Object.assign({ className: 'cc-msg__bubble small' }, hasCode(p.children) || p.scrollable ? { tabIndex: 0, role: 'region', 'aria-label': (from === 'you' ? 'Your' : who + "'s") + " message with code; use arrow keys to scroll" } : {}), p.children),
      p.failed ? h('span', { className: 'cc-msg__failed caption' }, h(Icon, { name: 'alert', size: 12 }), 'Not sent', p.onRetry ? h(Button, { size: 'sm', variant: 'ghost', icon: 'refresh', onClick: p.onRetry }, 'Try again') : null) : null,
      p.filed ? h('div', { className: cx('cc-msg__filed caption', p.undone && 'cc-msg__filed--undone') }, h(Icon, { name: p.undone ? 'undo' : 'check', size: 14 }), h('span', null, p.undone ? 'Undone. ' : h('b', null, 'Filed under ' + p.filed.client + ': '), p.undone ? null : p.filed.text)) : null,
      p.filed && !p.undone && p.undo !== false ? h(Button, { size: 'sm', variant: 'ghost', icon: 'undo', className: 'cc-msg__undo', onClick: p.onUndo, 'aria-label': 'Undo: ' + p.filed.text }, 'Undo') : null);
  }

  var TOAST_ICON = { success: 'check', info: 'refresh', warning: 'alert' };
  function Toast(p) {
    var tone = p.tone || 'success';
    return h('div', { className: cx('cc-toast', 'cc-toast--' + tone, p.className), role: tone === 'warning' ? 'alert' : 'status' },
      h('span', { className: 'cc-toast__icon', 'aria-hidden': 'true' }, h(Icon, { name: p.icon || TOAST_ICON[tone] || 'check', size: 13, strokeWidth: 2.5 })),
      h('span', { className: 'cc-toast__text small', style: { fontWeight: 500 } }, p.children),
      p.action ? h(Button, { size: 'sm', variant: tone === 'warning' ? 'primary' : 'ghost', onClick: p.onAction, 'aria-keyshortcuts': p.shortcut ? p.shortcut.replace('Ctrl', 'Control').replace(' ', '+') : undefined }, p.action) : null,
      p.shortcut ? h(Kbd, null, p.shortcut) : null,
      p.onClose !== null ? h(IconButton, { icon: 'close', label: 'Close', size: 'sm', variant: 'ghost', onClick: p.onClose }) : null);
  }

  function EmptyState(p) {
    var Hd = 'h' + (p.headingLevel || 3);
    return h('div', { className: cx('cc-empty', p.compact && 'cc-empty--compact', p.className) },
      h('span', { className: 'cc-empty__icon', 'aria-hidden': 'true' }, h(Icon, { name: p.icon || 'list', size: 20 })),
      h(Hd, { className: 'cc-empty__title heading' }, p.title),
      p.children ? h('p', { className: 'cc-empty__text small' }, p.children) : null,
      p.action ? h(Button, { variant: p.actionVariant || 'primary', icon: p.actionIcon || 'plus', onClick: p.onAction }, p.action) : null);
  }

  function CommandTrigger(p) {
    var key = p.shortcut || 'Ctrl K';
    return h('div', { className: 'cc-cmd-wrap' },
      h('button', { type: 'button', className: cx('cc-cmd', 'cc-focus', p.className), onClick: p.onClick, disabled: p.disabled, 'aria-keyshortcuts': 'Control+K', 'aria-describedby': p.disabled && p.disabledReason ? 'cc-cmd-why' : undefined },
        h('span', { className: 'cc-cmd__spark', 'aria-hidden': 'true' }, h(Icon, { name: 'spark', size: 18 })),
        h('span', { className: 'cc-cmd__text' }, p.placeholder || 'Tell Claude what to do'), ' ',
        h(Kbd, null, key)),
      p.disabled && p.disabledReason ? h('span', { id: 'cc-cmd-why', className: 'cc-cmd__why caption' }, h(Icon, { name: 'alert', size: 12 }), p.disabledReason) : null);
  }

  /* ------------------------------------------------------------ organisms */

  function Sidebar(p) {
    var active = p.active || 'home';
    var nav = p.nav || [
      { id: 'home', label: 'Home', icon: 'home' },
      { id: 'due', label: 'Due dates', icon: 'calendar', meta: p.dueMeta },
      { id: 'general', label: 'General tasks', icon: 'list', meta: p.generalCount }
    ];
    var archived = list(p.archived);
    var state = React.useState(!!p.archivedOpen);
    var open = state[0];
    return h('nav', { className: cx('cc-side', p.className), 'aria-label': 'Main' },
      h('div', { className: 'cc-side__brand' }, h('span', { className: 'cc-side__mark', 'aria-hidden': 'true' }, 'CC'), h('span', { className: 'cc-side__name' }, p.title || 'Command Center')),
      nav.map(function (n) {
        var hidden = n.id === 'due' && (n.meta === 0 || n.meta === '0');
        return h(NavItem, { key: n.id, icon: n.icon, label: n.label, meta: hidden ? null : n.meta, metaTone: n.metaTone, metaLabel: n.metaLabel || (n.id === 'due' ? 'due today or overdue' : typeof n.meta === 'number' ? 'open tasks' : undefined), href: n.href, active: active === n.id });
      }),
      list(p.notebooks).length ? h('div', { className: 'cc-side__group overline', role: 'heading', 'aria-level': 2 }, 'Notebooks') : null,
      list(p.notebooks).map(function (n) { return h(NavItem, { key: n.id, icon: 'book', label: n.label, meta: n.meta, href: n.href, active: active === n.id }); }),
      h('div', { className: 'cc-side__group overline', role: 'heading', 'aria-level': 2 }, 'Projects'),
      list(p.projects).map(function (pr) { return h(NavItem, { key: pr.id, color: pr.color, label: pr.name, title: pr.name, meta: pr.count, metaLabel: 'open tasks', href: pr.href, active: active === pr.id }); }),
      h(NavItem, { icon: 'plus', label: 'New project', muted: true, onClick: p.onNewProject }),
      archived.length ? h(NavItem, { icon: open ? 'chevronDown' : 'chevron', label: 'Archived projects', meta: archived.length, metaLabel: 'archived', muted: true, expanded: open, controls: 'cc-side-archived', onClick: function () { state[1](!open); }, className: 'cc-side__archived' }) : null,
      open ? h('div', { id: 'cc-side-archived', className: 'cc-side__sub' }, archived.map(function (pr) { return h(NavItem, { key: pr.id, color: pr.color, faded: true, label: pr.name, title: pr.name, href: pr.href, active: active === pr.id }); })) : null,
      h('div', { className: 'cc-side__spacer' }),
      p.settings !== false ? h(NavItem, { icon: 'settings', label: 'Settings', href: p.settingsHref, active: active === 'settings' }) : null,
      list(p.status).length ? h('div', { className: 'cc-side__status caption' }, list(p.status).map(function (s, i) {
        var inner = h(Fragment, null, h('span', { className: s.ok === false ? 'cc-side__off' : 'cc-side__ok', 'aria-hidden': 'true' }), s.label);
        return s.href ? h('a', { key: i, href: s.href, className: 'cc-side__statusline cc-focus', title: 'Open Settings, Machine' }, inner) : h('span', { key: i, className: 'cc-side__statusline' }, inner);
      })) : null);
  }

  function PageHeader(p) {
    var crumbs = list(p.crumbs);
    /* TR-013: actions come before meta in the DOM (Tab order: crumb, actions, meta links); CSS grid keeps the look. */
    return h('header', { className: cx('cc-head', p.className) },
      crumbs.length ? h('nav', { className: 'cc-head__crumb small', 'aria-label': 'Breadcrumb' }, h('ol', { className: 'cc-head__crumbs' }, crumbs.map(function (c, i) {
        var last = i === crumbs.length - 1;
        return h('li', { key: i }, i ? h(Icon, { name: 'chevron', size: 12 }) : null, c.href && !last ? h('a', { href: c.href }, c.label) : h('span', { 'aria-current': last ? 'page' : undefined }, c.label));
      }))) : null,
      p.eyebrow ? h('div', { className: 'small', style: { color: 'var(--muted)' } }, p.eyebrow) : null,
      h('h1', { className: cx('cc-head__title', p.size === 'xl' ? 'display-xl' : 'display', p.faded && 'cc-head__title--faded') }, p.color ? h('span', { className: 'cc-head__mark', 'aria-hidden': 'true', style: { background: projectColor(p.color), opacity: p.faded ? 0.45 : 1 } }) : null, p.title),
      p.actions ? h('div', { className: 'cc-head__actions' }, p.actions) : null,
      p.meta ? h('div', { className: 'cc-head__meta small' }, p.meta) : null);
  }

  function BoardColumn(p) {
    var s = STATUS[p.status] ? p.status : 'pending';
    var count = p.count != null ? p.count : React.Children.count(p.children);
    var showEmpty = count === 0 && p.empty && !p.readOnly;
    return h('section', { className: cx('cc-lane', p.dropTarget && 'cc-lane--target', p.className), 'aria-label': STATUS[s].label + (p.loading ? ', loading' : ', ' + count + (count === 1 ? ' task' : ' tasks')) },
      h('div', { className: 'cc-lane__head' }, h(StatusBadge, { status: s }), p.loading ? null : h('span', { className: 'cc-lane__count mono-sm', 'aria-hidden': 'true' }, pad2(count))),
      p.loading ? h(Fragment, null, h(TaskCard, { loading: true, title: '' }), h(TaskCard, { loading: true, title: '' })) : p.children,
      showEmpty ? p.empty : null,
      count === 0 && p.readOnly ? h('p', { className: 'cc-lane__empty caption' }, 'Nothing here') : null,
      p.olderCount ? h('button', { type: 'button', className: 'cc-lane__older cc-focus', onClick: p.onShowOlder, 'aria-expanded': p.olderOpen ? 'true' : 'false' }, h(Icon, { name: p.olderOpen ? 'chevronDown' : 'chevron', size: 14 }), (p.olderOpen ? 'Hide older' : 'Show older') + ' (' + p.olderCount + ')') : null,
      !p.readOnly && !showEmpty && (p.onAdd || p.addable) ? h('button', { type: 'button', className: 'cc-lane__add cc-focus', onClick: p.onAdd, 'aria-label': p.addLabel || 'Add task' }, h(Icon, { name: 'plus', size: 14 }), 'Add task') : null);
  }

  /* Q-049 (decided D, 2026-10-19): the grip opens a Move menu, the single-pointer alternative to dragging (WCAG 2.5.7). */
  function moveItems(p, cols, c, t, i) {
    var n = list(c.tasks).length;
    function go(status, index) { return function () { p.onMove(t, status, index); }; }
    var items = [
      { label: 'Move to top', disabled: i === 0, onSelect: go(c.status, 0) },
      { label: 'Move up', disabled: i === 0, onSelect: go(c.status, i - 1) },
      { label: 'Move down', disabled: i === n - 1, onSelect: go(c.status, i + 1) },
      { label: 'Move to bottom', disabled: i === n - 1, onSelect: go(c.status, n - 1) },
      { separator: true }, { heading: 'Move to' }
    ];
    cols.forEach(function (o) { if (o.status !== c.status) items.push({ label: STATUS[o.status].label, onSelect: go(o.status, 0) }); });
    return items;
  }

  function Board(p) {
    var cols = list(p.columns);
    return h('div', { className: cx('cc-board', p.className) }, cols.map(function (c) {
      return h(BoardColumn, { key: c.status, status: c.status, readOnly: p.readOnly, loading: p.loading, addable: !p.readOnly && c.status === 'pending', onAdd: c.status === 'pending' ? p.onAdd : undefined, addLabel: p.addLabel, empty: c.status === 'pending' ? p.empty : null, olderCount: c.olderCount, olderOpen: c.olderOpen, onShowOlder: c.onShowOlder, dropTarget: c.dropTarget },
        list(c.tasks).map(function (t, i) {
          return h(TaskCard, Object.assign({ key: t.id || i, status: c.status, readOnly: p.readOnly,
            onOpen: p.onOpenTask ? function () { p.onOpenTask(t); } : t.onOpen,
            onAction: p.onTaskAction ? function () { p.onTaskAction(t); } : t.onAction,
            moveMenu: !p.readOnly && p.onMove ? moveItems(p, cols, c, t, i) : t.moveMenu }, t));
        }));
    }));
  }

  function ProjectCard(p) {
    var counts = p.counts || {};
    var open = 0, total = 0;
    ['pending', 'progress', 'waiting', 'review'].forEach(function (s) { open += counts[s] || 0; });
    STATUS_ORDER.forEach(function (s) { total += counts[s] || 0; });
    var summary = p.summary || (total === 0 && !p.hadTasks ? 'No tasks yet' : open === 0 ? 'All done' : ['progress', 'waiting', 'review', 'pending'].filter(function (s) { return counts[s]; }).map(function (s) { return counts[s] + ' ' + STATUS[s].label.toLowerCase(); }).join(' · '));
    if (p.loading) return h('div', { className: cx('cc-card', 'cc-proj', p.className), 'aria-busy': 'true' }, h(Skeleton, { width: '50%', height: 14 }), h(Skeleton, { height: 6 }), h(Skeleton, { width: '35%', height: 10 }));
    return h(p.href ? 'a' : 'div', { href: p.href, className: cx('cc-card', 'cc-proj', 'cc-focus', p.className), 'aria-label': p.href ? p.name + ', ' + summary : undefined },
      h('div', { className: 'cc-proj__top' }, h(ColorDot, { color: p.color, size: 10 }), h('span', { className: 'cc-proj__name heading' }, p.name), p.path ? h('span', { className: 'cc-proj__path mono-sm', title: p.fullPath || p.path }, p.path) : null),
      h(StatusBar, { counts: counts }),
      h('span', { className: cx('cc-proj__summary', 'small', open === 0 && 'cc-proj__summary--quiet') }, summary));
  }

  function AgendaPanel(p) {
    var ms = list(p.meetings);
    var st = p.state || 'ok';
    var empty = st === 'unavailable' ? 'Calendar unavailable right now.' : st === 'disconnected' ? 'Connect Google Calendar to your claude.ai account to see meetings here.' : 'No more meetings today.';
    return h('section', { className: cx('cc-card', 'cc-panel', p.className), 'aria-labelledby': 'cc-agenda-h' },
      h('div', { className: 'cc-panel__head' }, h('span', { 'aria-hidden': 'true', style: { display: 'inline-flex' } }, h(Icon, { name: 'calendar', size: 18 })), h('h2', { id: 'cc-agenda-h', className: 'cc-panel__title heading' }, p.title || 'Rest of today'), h(IconButton, { icon: 'refresh', label: 'Refresh calendar', variant: 'ghost', loading: p.refreshing, onClick: p.onRefresh })),
      p.loading ? h(Skeleton, { lines: 3, height: 14 }) : ms.length === 0 ? h('p', { className: 'small', style: { margin: 0, color: 'var(--muted)' } }, empty) : null,
      h('div', null, ms.map(function (m, i) { return h(MeetingRow, Object.assign({ key: i }, m)); })),
      p.source ? h('div', { className: cx('cc-panel__foot caption', st === 'stale' && 'cc-panel__foot--stale'), 'aria-live': 'polite' }, st === 'stale' ? h(Icon, { name: 'alert', size: 12 }) : null, p.source) : null);
  }

  function AttentionPanel(p) {
    var items = list(p.items);
    var limit = p.limit || 5;
    var more = Math.max(0, items.length - limit);
    var shown = p.showAll ? items : items.slice(0, limit);
    return h('section', { className: cx('cc-card', 'cc-panel', p.className), 'aria-labelledby': 'cc-attn-h' },
      h('div', { className: 'cc-panel__head' },
        items.length ? h(LiveDot, { tone: 'waiting', pulse: p.pulse }) : h('span', { className: 'cc-badge__dot', 'aria-hidden': 'true', style: { background: 'var(--status-waiting)', width: 8, height: 8 } }),
        h('h2', { id: 'cc-attn-h', className: 'cc-panel__title heading' }, 'Waiting for you'),
        h('span', { className: 'cc-panel__aside caption' }, p.loading ? null : items.length ? items.length + (items.length === 1 ? ' question' : ' questions') : 'Nothing needs you')),
      p.loading ? h(Skeleton, { lines: 2, height: 14 }) : items.length === 0 ? h('p', { className: 'cc-attn__empty small' }, 'When a Claude session stops to ask you something, it shows up here and you get a notification.') : null,
      items.length ? h('ul', { className: 'cc-attn__list' }, shown.map(function (it, i) {
        return h('li', { key: it.id || i, className: 'cc-attn__item' },
          h('div', { className: 'cc-attn__top' },
            h('h3', { className: 'cc-attn__title body-strong' }, h('button', { type: 'button', className: 'cc-attn__open cc-focus', onClick: it.onOpen }, it.title)),
            it.project ? h('span', { className: 'caption', style: { display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--muted)' } }, h(ColorDot, { color: it.project.color, size: 8 }), it.project.name) : null),
          it.question ? h('p', { className: cx('cc-attn__q small', !it.expanded && 'cc-attn__q--clamp') }, it.question) : null,
          it.question && it.long ? h('button', { type: 'button', className: 'cc-link caption cc-focus', 'aria-expanded': it.expanded ? 'true' : 'false', onClick: it.onToggle }, it.expanded ? 'Show less' : 'Show all') : null,
          h('div', { className: 'cc-attn__foot' },
            h(Button, { size: 'sm', variant: 'primary', icon: 'chat', onClick: it.onRespond, 'aria-label': 'Respond to ' + it.title }, 'Respond'),
            it.asked ? h('span', { className: 'caption', style: { color: 'var(--muted)' } }, it.asked) : null));
      })) : null,
      more && !p.showAll ? h('button', { type: 'button', className: 'cc-link small cc-focus', onClick: p.onShowAll }, 'Show ' + more + ' more') : null);
  }

  /* "Claude is working on" on Home (Q-021): one row per task with a live session; each row opens the task. */
  function ClaudeWorkingPanel(p) {
    var items = list(p.items);
    var limit = p.limit || 5;
    var more = Math.max(0, items.length - limit);
    var shown = p.showAll ? items : items.slice(0, limit);
    return h('section', { className: cx('cc-card', 'cc-panel', p.className), 'aria-labelledby': 'cc-work-h' },
      h('div', { className: 'cc-panel__head' },
        items.length ? h(LiveDot, { tone: 'progress', pulse: p.pulse }) : h('span', { className: 'cc-badge__dot', 'aria-hidden': 'true', style: { background: 'var(--status-pending)', width: 8, height: 8 } }),
        h('h2', { id: 'cc-work-h', className: 'cc-panel__title heading' }, p.title || 'Claude is working on'),
        items.length ? h('span', { className: 'cc-panel__aside caption' }, items.length + (items.length === 1 ? ' session' : ' sessions')) : null),
      p.loading ? h(Skeleton, { lines: 2, height: 14 }) : items.length === 0 ? h('p', { className: 'cc-attn__empty small' }, "Claude isn't working on anything right now.") : null,
      items.length ? h('ul', { className: 'cc-work__list' }, shown.map(function (it, i) {
        var line = (it.project || 'General task') + ' · ' + (it.activity || 'running ' + (it.running || 'now'));
        var Row = it.href ? 'a' : 'button';
        return h('li', { key: it.id || i },
          h(Row, { href: it.href, type: it.href ? undefined : 'button', onClick: it.onOpen, className: 'cc-work__row cc-focus', 'aria-label': it.title + ', ' + line },
            h('span', { className: 'cc-work__title body-strong' }, it.title),
            h('span', { className: 'cc-work__meta caption' }, it.color ? h(ColorDot, { color: it.color, size: 8 }) : null, line)));
      })) : null,
      more && !p.showAll ? h('button', { type: 'button', className: 'cc-link small cc-focus', onClick: p.onShowAll }, 'Show ' + more + ' more') : null);
  }

  function ChatPanel(p) {
    var inputId = p.inputId || 'cc-chat-input';
    var hintId = inputId + '-hint';
    return h('section', { className: cx('cc-card', 'cc-chat', p.className), 'aria-labelledby': inputId + '-title' },
      h('div', { className: 'cc-chat__head' },
        h('h2', { id: inputId + '-title', className: 'cc-chat__title heading' }, h('span', { 'aria-hidden': 'true', style: { color: 'var(--accent)', display: 'inline-flex' } }, h(Icon, { name: 'spark', size: 16 })), p.title || 'Assistant'),
        p.description ? h('p', { className: 'cc-chat__desc caption' }, p.description) : null),
      h('div', { className: 'cc-chat__log', role: 'log', 'aria-label': 'Messages', 'aria-live': 'polite' },
        list(p.messages).length === 0 && p.emptyText ? h('p', { className: 'cc-chat__empty small' }, p.emptyText) : null,
        list(p.messages).map(function (m, i) {
          return h(ChatMessage, { key: i, from: m.from, time: m.time, filed: m.filed, undone: m.undone, failed: m.failed, onRetry: m.onRetry, onUndo: m.onUndo, final: m.final }, m.text);
        }),
        p.busy ? h('p', { className: 'cc-chat__busy caption' }, h(LiveDot, { tone: 'progress', pulse: true }), p.busyText || (p.title === 'Claude' ? 'Claude is replying…' : 'Assistant is writing…')) : null),
      p.readOnly ? null : h('div', { className: 'cc-chat__compose' },
        h('label', { className: 'cc-sr', htmlFor: inputId }, p.inputLabel || 'Message'),
        h(TextArea, { id: inputId, rows: 2, placeholder: p.placeholder || 'Write a message', style: { minHeight: 72 }, disabled: p.busy, value: p.value, onChange: p.onChange, 'aria-describedby': hintId }),
        h('div', { className: 'cc-chat__row' }, h(Button, { variant: 'primary', icon: 'send', onClick: p.onSend, disabled: p.busy || p.value === '' }, p.sendLabel || 'Send'), h('span', { id: hintId, className: 'cc-chat__hint caption' }, p.hint || 'Enter sends · Shift+Enter for a new line'))));
  }

  function ClientNotes(p) {
    var notes = list(p.notes);
    return h('section', { className: cx('cc-card', 'cc-notes', p.className), 'aria-label': p.client },
      h('div', { className: 'cc-notes__head' }, h('h3', { className: 'cc-notes__name heading' }, p.client), notes.length ? h('span', { className: 'mono-sm', style: { color: 'var(--muted)' } }, h('span', { 'aria-hidden': 'true' }, notes.length), sr(notes.length === 1 ? '1 note' : notes.length + ' notes')) : null),
      notes.length === 0 ? h('p', { className: 'cc-notes__empty small' }, p.emptyText || 'Nothing this week.') : h('ul', { className: 'cc-notes__list' }, notes.map(function (n, i) {
        if (p.editingIndex === i && p.editor) return h('li', { key: i, className: 'cc-notes__item cc-notes__item--editing' }, p.editor);
        var first = String(n.text).split(' ').slice(0, 4).join(' ');
        return h('li', { key: i, className: 'cc-notes__item small' },
          h('span', null, n.text, n.date ? h('span', { className: 'cc-notes__date mono-xs' }, n.date) : null),
          p.readOnly ? null : h(IconButton, { icon: 'pen', label: 'Edit note: ' + first + '…', size: 'sm', variant: 'ghost', className: 'cc-notes__edit', onClick: n.onEdit }));
      })));
  }

  function Dialog(p) {
    var id = useId(p.id, 'cc-dialog');
    var widths = { confirm: 480, form: 560, command: 760 };
    var maxW = p.width || widths[p.size] || 520;
    var panel = h('div', {
      className: cx('cc-dialog', p.className), role: p.role || 'dialog', 'aria-modal': p.inline ? undefined : 'true',
      'aria-labelledby': p.bare ? undefined : id + '-title', 'aria-label': p.bare ? p.title : undefined, 'aria-describedby': p.description ? id + '-desc' : undefined, style: { maxWidth: maxW }
    },
      p.bare ? null : h('div', { className: 'cc-dialog__head' },
        h('div', { style: { flex: 1, minWidth: 0 } }, h('h2', { id: id + '-title', className: 'cc-dialog__title title' }, p.title), p.description ? h('p', { id: id + '-desc', className: 'cc-dialog__desc small' }, p.description) : null),
        h(IconButton, { icon: 'close', label: 'Close', variant: 'ghost', onClick: p.onClose })),
      p.error ? h('div', { className: 'cc-dialog__error small', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), p.error) : null,
      p.children ? h('div', { className: 'cc-dialog__body' }, p.children) : null,
      p.footer ? h('div', { className: 'cc-dialog__foot' }, p.footer) : null);
    if (p.open === false) return null;
    return p.inline ? panel : h('div', { className: 'cc-dialog-scrim' }, panel);
  }

  function Drawer(p) {
    var id = useId(p.id, 'cc-drawer');
    var panel = h('div', { className: cx('cc-drawer', p.inline && 'cc-drawer--inline', p.className), role: 'dialog', 'aria-modal': p.inline ? undefined : 'true', 'aria-labelledby': id + '-title' },
      h('div', { className: 'cc-drawer__head' },
        h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 } }, p.eyebrow ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' } }, p.eyebrow) : null,
          h('div', { className: 'cc-drawer__titlerow' }, h('h2', { id: id + '-title', className: 'cc-drawer__title title', tabIndex: -1 }, p.title), p.titleAction || null)),
        h(IconButton, { icon: 'close', label: 'Close', variant: 'ghost', onClick: p.onClose })),
      h('div', { className: 'cc-drawer__body', 'aria-busy': p.loading ? 'true' : undefined }, p.loading ? h(Skeleton, { lines: 6, height: 14 }) : p.children),
      p.footer ? h('div', { className: 'cc-drawer__foot' }, p.footer) : null);
    if (p.open === false) return null;
    return p.inline ? panel : h('div', { className: 'cc-drawer-scrim' }, panel);
  }

  function Banner(p) {
    var tone = p.tone || 'neutral';
    var urgent = p.urgent !== undefined ? p.urgent : tone === 'warning';
    return h('div', { className: cx('cc-banner', 'cc-banner--' + tone, p.className), role: urgent ? 'alert' : 'status' },
      h('span', { className: 'cc-banner__icon', 'aria-hidden': 'true' }, h(Icon, { name: p.icon || (tone === 'warning' ? 'alert' : 'archive'), size: 16 })),
      h('span', { className: 'cc-banner__text small' }, p.title ? h('b', null, p.title + ' ') : null, p.children),
      p.action || null,
      p.onClose ? h(IconButton, { icon: 'close', label: p.closeLabel || 'Close', variant: 'ghost', onClick: p.onClose }) : null);
  }

  /* ------------------------------------------------------------ template */

  function AppShell(p) {
    var ms = React.useState(!!p.menuOpen);
    var open = p.menuOpen !== undefined ? p.menuOpen : ms[0];
    function toggle() { ms[1](!open); if (p.onMenuToggle) p.onMenuToggle(!open); }
    return h('div', { className: cx('cc-root', 'cc-shell', open && 'cc-shell--menu', p.className), 'data-theme': p.theme || undefined },
      h('a', { href: '#cc-main', className: 'cc-skip cc-focus' }, 'Skip to content'),
      h('header', { className: 'cc-shell__top' },
        h('button', { type: 'button', className: 'cc-btn cc-btn--icon cc-btn--ghost cc-focus', 'aria-label': 'Menu', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': 'cc-shell-side', onClick: toggle }, h(Icon, { name: open ? 'close' : 'menu', size: 18 })),
        h('span', { className: 'cc-side__name' }, p.title || 'Command Center')),
      p.sidebar ? h('div', { id: 'cc-shell-side', className: 'cc-shell__side' }, p.sidebar) : null,
      h('main', { id: 'cc-main', tabIndex: -1, className: 'cc-shell__main' }, p.banner || null, p.children));
  }

  var api = {
    Icon: Icon, Button: Button, IconButton: IconButton, StatusBadge: StatusBadge, Tag: Tag, ColorDot: ColorDot, LiveDot: LiveDot, Kbd: Kbd,
    TextInput: TextInput, TextArea: TextArea, Select: Select, Swatch: Swatch, DateInput: DateInput, Skeleton: Skeleton,
    Field: Field, Segmented: Segmented, SwatchGroup: SwatchGroup, Combobox: Combobox, Menu: Menu, Tabs: Tabs, NavItem: NavItem, StatTile: StatTile, StatusBar: StatusBar, TaskCard: TaskCard,
    MeetingRow: MeetingRow, DueRow: DueRow, ChatMessage: ChatMessage, Toast: Toast, EmptyState: EmptyState, CommandTrigger: CommandTrigger,
    Sidebar: Sidebar, PageHeader: PageHeader, BoardColumn: BoardColumn, Board: Board, ProjectCard: ProjectCard, AgendaPanel: AgendaPanel,
    AttentionPanel: AttentionPanel, ClaudeWorkingPanel: ClaudeWorkingPanel, ChatPanel: ChatPanel, ClientNotes: ClientNotes, Dialog: Dialog, Drawer: Drawer, Banner: Banner,
    AppShell: AppShell,
    icons: Object.keys(PATHS), statuses: STATUS_ORDER, projectColors: PROJECT
  };
  window.CC = window.CC || {};
  Object.assign(window.CC, api);
})();
