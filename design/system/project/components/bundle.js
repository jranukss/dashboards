/* @ds-bundle: {"format":4,"namespace":"CC","components":[{"name":"Icon"},{"name":"Button"},{"name":"IconButton"},{"name":"StatusBadge"},{"name":"Tag"},{"name":"ColorDot"},{"name":"LiveDot"},{"name":"Kbd"},{"name":"TextInput"},{"name":"TextArea"},{"name":"Select"},{"name":"Swatch"},{"name":"DateInput"},{"name":"Skeleton"},{"name":"Field"},{"name":"Segmented"},{"name":"SwatchGroup"},{"name":"Combobox"},{"name":"Menu"},{"name":"Tabs"},{"name":"NavItem"},{"name":"StatTile"},{"name":"StatusBar"},{"name":"TaskCard"},{"name":"MeetingRow"},{"name":"DueRow"},{"name":"ChatMessage"},{"name":"Toast"},{"name":"EmptyState"},{"name":"CommandTrigger"},{"name":"Sidebar"},{"name":"PageHeader"},{"name":"BoardColumn"},{"name":"Board"},{"name":"ProjectCard"},{"name":"AgendaPanel"},{"name":"AttentionPanel"},{"name":"ClaudeWorkingPanel"},{"name":"ChatPanel"},{"name":"ClientNotes"},{"name":"Dialog"},{"name":"Drawer"},{"name":"Banner"},{"name":"AppShell"},{"name":"Choice"},{"name":"SessionBadge"},{"name":"Prose"},{"name":"CodeBlock"},{"name":"ActivityGroup"},{"name":"SessionNote"},{"name":"PermissionCard"},{"name":"QuestionCard"},{"name":"SessionRow"},{"name":"Composer"},{"name":"SessionHeader"},{"name":"SessionLog"},{"name":"TerminalPane"},{"name":"StartupNotice"}]} */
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
    pause: 'M8 5v14M16 5v14',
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
    alert: 'M12 3 2 20h20zM12 10v4M12 17h.01',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    file: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5',
    arrowDown: 'M12 5v14M6 13l6 6 6-6',
    question: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01'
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

  /* Menu button: a button that opens a short list of actions (WAI-ARIA menu button). Used for the ellipsis, the card's Move menu and (v2) the composer's permission and model pills.
     Focus: opening moves focus to the checked item, else the first; Escape and choosing an item return it to the button; Tab or a click elsewhere closes the list. */
  function Menu(p) {
    var os = React.useState(!!p.defaultOpen);
    var open = os[0];
    var id = useId(p.id, 'cc-menu');
    var items = list(p.items);
    var root = React.useRef(null);
    var mounted = React.useRef(false);
    React.useEffect(function () {
      if (!mounted.current) { mounted.current = true; return; }
      if (open && root.current) {
        var first = root.current.querySelector('[aria-checked="true"]') || root.current.querySelector('[role^="menuitem"]:not(:disabled)');
        if (first) first.focus();
      }
    }, [open]);
    function toTrigger() { var b = typeof document !== 'undefined' ? document.getElementById(id + '-btn') : null; if (b) b.focus(); }
    function close() { os[1](false); toTrigger(); }
    function onKey(e) {
      var all = e.currentTarget.querySelectorAll('[role^="menuitem"]:not(:disabled)');
      var i = Array.prototype.indexOf.call(all, document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); if (all.length) all[(i + 1) % all.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (all.length) all[(i - 1 + all.length) % all.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); if (all.length) all[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); if (all.length) all[all.length - 1].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    }
    function onTriggerKey(e) {
      if (p.onTriggerKeyDown) p.onTriggerKeyDown(e);
      if (!e.defaultPrevented && !open && e.key === 'ArrowDown') { e.preventDefault(); os[1](true); }
    }
    var iconOnly = p.icon && !p.children && !p.showLabel;
    var aria = p.triggerLabel || (iconOnly ? p.label : undefined);
    var trigger = iconOnly
      ? h('button', { type: 'button', id: id + '-btn', className: cx('cc-btn', 'cc-focus', 'cc-btn--icon', 'cc-btn--' + (p.variant || 'secondary'), p.size === 'sm' && 'cc-btn--sm', p.triggerClassName), 'aria-label': aria, title: p.triggerTitle || p.label, disabled: p.disabled, 'aria-haspopup': 'menu', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': id, 'aria-roledescription': p.triggerRole, onKeyDown: onTriggerKey, onClick: function () { os[1](!open); } }, h(Icon, { name: p.icon, size: p.size === 'sm' ? 14 : 16 }))
      : h(Button, { id: id + '-btn', variant: p.variant, size: p.size, icon: p.icon, iconAfter: 'chevronDown', className: p.triggerClassName, disabled: p.disabled, 'aria-label': p.triggerLabel, 'aria-haspopup': 'menu', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': id, onKeyDown: onTriggerKey, onClick: function () { os[1](!open); } }, p.children || p.label);
    return h('div', { ref: root, className: cx('cc-menu', p.className), onBlur: function (e) { if (open && !e.currentTarget.contains(e.relatedTarget)) os[1](false); } }, trigger,
      open ? h('div', { id: id, role: 'menu', 'aria-labelledby': id + '-btn', className: cx('cc-menu__list', p.align === 'end' && 'cc-menu__list--end', p.placement === 'up' && 'cc-menu__list--up'), onKeyDown: onKey },
        items.map(function (it, i) {
          if (it.separator) return h('div', { key: i, role: 'separator', className: 'cc-menu__sep' });
          if (it.heading) return h('div', { key: i, role: 'presentation', className: 'cc-menu__heading overline' }, it.heading);
          var radio = it.checked !== undefined;
          var lead = radio ? h('span', { className: 'cc-menu__check', 'aria-hidden': 'true' }, it.checked ? h(Icon, { name: 'check', size: 14, strokeWidth: 2.5 }) : null) : it.icon ? h(Icon, { name: it.icon, size: 16 }) : h('span', { className: 'cc-menu__noicon', 'aria-hidden': 'true' });
          return h('button', { key: i, type: 'button', role: radio ? 'menuitemradio' : 'menuitem', 'aria-checked': radio ? (it.checked ? 'true' : 'false') : undefined, tabIndex: -1, disabled: it.disabled, className: cx('cc-menu__item', it.danger && 'cc-menu__item--danger'), onClick: function () { close(); if (it.onSelect) it.onSelect(); } },
            lead, it.desc ? h('span', { className: 'cc-menu__col' }, h('span', { className: 'cc-menu__label' }, it.label), h('span', { className: 'cc-menu__desc caption' }, it.desc)) : h('span', { className: 'cc-menu__label' }, it.label), it.hint ? h('span', { className: 'cc-menu__hint caption' }, it.hint) : null);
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
    var plain = p.variant === 'plain' && from === 'claude';
    return h('div', { className: cx('cc-msg', 'cc-msg--' + from, plain && 'cc-msg--plain', p.final && 'cc-msg--final', p.className), 'aria-busy': p.streaming ? 'true' : undefined },
      h('span', { className: 'cc-msg__who caption' }, p.final ? "Claude's final message" : who, p.time ? ' · ' + p.time : '', sr(' said:')),
      h('div', Object.assign({ className: cx('cc-msg__bubble', 'small', plain && 'cc-prose') }, hasCode(p.children) || p.scrollable ? { tabIndex: 0, role: 'region', 'aria-label': (from === 'you' ? 'Your' : who + "'s") + " message with code; use arrow keys to scroll" } : {}), p.children),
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
        h('span', { className: 'cc-panel__aside caption' }, p.loading ? null : items.length ? (p.countLabel || items.length + (items.length === 1 ? ' question' : ' questions')) : 'Nothing needs you')),
      p.loading ? h(Skeleton, { lines: 2, height: 14 }) : items.length === 0 ? h('p', { className: 'cc-attn__empty small' }, 'When a Claude session stops to ask you something, it shows up here and you get a notification.') : null,
      items.length ? h('ul', { className: 'cc-attn__list' }, shown.map(function (it, i) {
        return h('li', { key: it.id || i, className: 'cc-attn__item' },
          h('div', { className: 'cc-attn__top' },
            h('h3', { className: 'cc-attn__title body-strong' }, h('button', { type: 'button', className: 'cc-attn__open cc-focus', onClick: it.onOpen }, it.title)),
            it.kind ? h(Tag, { tone: 'outline', icon: it.kind === 'permission' ? 'lock' : 'question' }, it.kind === 'permission' ? 'Permission' : 'Question') : null,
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

  /* ============================================================ v2: Claude sessions inside the app (TR-036, 2026-11-18)
     Atoms: Choice. Molecules: SessionBadge, ActivityGroup, SessionNote, CodeBlock, Prose, PermissionCard, QuestionCard, SessionRow.
     Organisms: Composer, SessionHeader, SessionLog, TerminalPane, StartupNotice. */

  var SESSION_STATE = {
    working: { label: 'Working' },
    waiting: { label: 'Waiting for you' },
    idle: { label: 'Idle' },
    stopped: { label: 'Stopped' }
  };

  /* One answer choice with an optional description. A native radio or checkbox, so arrow keys, Space and grouping come from the browser. */
  function Choice(p) {
    var type = p.type === 'checkbox' ? 'checkbox' : 'radio';
    var id = useId(p.id, 'cc-choice');
    var input = {
      id: id, type: type, className: 'cc-choice__input', name: p.name, value: p.value, disabled: p.disabled, onChange: p.onChange,
      'aria-describedby': p.description ? id + '-d' : undefined
    };
    if (p.checked !== undefined) input.checked = p.checked; else if (p.defaultChecked) input.defaultChecked = true;
    return h('div', { className: cx('cc-choice-wrap', p.className) },
      h('label', { className: cx('cc-choice', p.disabled && 'cc-choice--disabled'), htmlFor: id },
        h('input', input),
        h('span', { className: cx('cc-choice__mark', type === 'checkbox' && 'cc-choice__mark--box'), 'aria-hidden': 'true' }, type === 'checkbox' ? h(Icon, { name: 'check', size: 12, strokeWidth: 3 }) : null),
        h('span', { className: 'cc-choice__text' },
          h('span', { className: 'cc-choice__label body-strong' }, p.label),
          p.description ? h('span', { id: id + '-d', className: 'cc-choice__desc small' }, p.description) : null)),
      p.children || null);
  }

  /* The state of a Claude session. Task statuses stay the five in StatusBadge; a session has its own words. */
  function SessionBadge(p) {
    var s = SESSION_STATE[p.state] ? p.state : 'idle';
    var lead = s === 'working' ? h(LiveDot, { tone: 'progress', pulse: p.pulse })
      : s === 'waiting' ? h(LiveDot, { tone: 'waiting', pulse: p.pulse })
      : h(Icon, { name: s === 'stopped' ? 'stop' : 'clock', size: 12 });
    return h('span', { className: cx('cc-badge', 'caption', 'cc-badge--s-' + s, p.className) }, lead, p.children || SESSION_STATE[s].label);
  }

  /* Rendered markdown from Claude: headings step down, long words and URLs wrap (TR-023), tables and code scroll in their own box. */
  function Prose(p) { return h('div', { className: cx('cc-prose', 'small', p.className) }, p.children); }

  function CodeBlock(p) {
    var cs = React.useState(false);
    function copy() {
      var done = function () { cs[1](true); setTimeout(function () { cs[1](false); }, 2000); if (p.onCopy) p.onCopy(); };
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(p.code).then(done, function () {}); else done();
    }
    var copied = cs[0];
    return h('div', { className: cx('cc-code', p.className) },
      h('div', { className: 'cc-code__head' },
        h('span', { className: 'cc-code__lang mono-sm' }, p.language || 'text'),
        h(Button, { size: 'sm', variant: 'ghost', icon: copied ? 'check' : 'copy', onClick: copy, 'aria-label': copied ? 'Copied' : 'Copy code' }, copied ? 'Copied' : 'Copy'),
        h('span', { className: 'cc-sr', role: 'status' }, copied ? 'Copied to clipboard' : '')),
      h('pre', { className: 'cc-code__pre mono', tabIndex: 0, role: 'region', 'aria-label': 'Code' + (p.language ? ': ' + p.language : '') + '; use arrow keys to scroll' }, h('code', null, p.code)));
  }

  var TOOL_ICON = { run: 'terminal', edit: 'pen', read: 'file', search: 'search', web: 'external', think: 'spark', other: 'chat' };

  function ActivityRow(p) {
    var it = p.item;
    var os = React.useState(!!it.open);
    var open = os[0];
    var hasDetail = it.detail != null;
    var state = it.state || 'done';
    var id = useId(it.id, 'cc-actrow');
    var lead = h('span', { className: 'cc-act__icon', 'aria-hidden': 'true' }, h(Icon, { name: TOOL_ICON[it.kind] || 'chat', size: 12 }));
    var tail = state === 'running' ? h('span', { className: 'cc-act__state caption' }, h(LiveDot, { tone: 'progress' }), 'Running')
      : state === 'failed' ? h('span', { className: 'cc-act__state cc-act__state--failed caption' }, h(Icon, { name: 'alert', size: 12 }), 'Failed')
      : h('span', { className: 'cc-act__state caption' }, h(Icon, { name: 'check', size: 12 }), sr('Done'));
    var label = h('span', { className: 'cc-act__label' }, it.label);
    return h('li', { className: cx('cc-act__row', 'cc-act__row--' + state) },
      hasDetail
        ? h('button', { type: 'button', className: 'cc-act__rowbtn cc-focus mono-sm', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': id, onClick: function () { os[1](!open); } }, lead, label, tail, h(Icon, { name: open ? 'chevronDown' : 'chevron', size: 12 }))
        : h('div', { className: 'cc-act__rowline mono-sm' }, lead, label, tail),
      hasDetail && open ? h('pre', { id: id, className: 'cc-act__detail mono-xs', tabIndex: 0, role: 'region', 'aria-label': 'Details of ' + it.label + '; use arrow keys to scroll' }, it.detail) : null);
  }

  /* Claude's steps between two messages, grouped on one line: "Editing calc.py" while one runs, "4 steps" when done. Thinking is a row with kind "think". */
  function ActivityGroup(p) {
    var items = list(p.items);
    var os = React.useState(!!p.defaultOpen);
    var open = p.open !== undefined ? p.open : os[0];
    var id = useId(p.id, 'cc-act');
    var running = items.filter(function (i) { return i.state === 'running'; });
    var failed = items.filter(function (i) { return i.state === 'failed'; }).length;
    var summary = p.summary || (running.length ? running[running.length - 1].label : items.length + (items.length === 1 ? ' step' : ' steps') + (failed ? ', ' + failed + ' failed' : ''));
    function toggle() { os[1](!open); if (p.onToggle) p.onToggle(!open); }
    return h('div', { className: cx('cc-act', running.length && 'cc-act--running', failed && !running.length && 'cc-act--failed', p.className) },
      h('button', { type: 'button', className: 'cc-act__head cc-focus caption', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': id, onClick: toggle },
        h(Icon, { name: open ? 'chevronDown' : 'chevron', size: 12 }),
        running.length ? h(LiveDot, { tone: 'progress' }) : failed ? h(Icon, { name: 'alert', size: 12 }) : h(Icon, { name: 'check', size: 12 }),
        sr('Steps: '), h('span', { className: 'cc-act__summary' }, summary),
        p.time ? h('span', { className: 'cc-msg__time mono-xs' }, p.time) : null),
      open ? h('ul', { id: id, className: 'cc-act__list' }, items.map(function (it, i) { return h(ActivityRow, { key: it.id || i, item: it }); })) : null);
  }

  /* One-line system rows in a session log: the result line, the divider before resumed history, Stopped, an error, a note. */
  function SessionNote(p) {
    var kind = p.kind || 'info';
    if (kind === 'divider') {
      return h('div', { className: cx('cc-note', 'cc-note--divider', 'caption', p.className) },
        h('span', { className: 'cc-note__rule', 'aria-hidden': 'true' }), h('span', { className: 'cc-note__dtext' }, p.children), h('span', { className: 'cc-note__rule', 'aria-hidden': 'true' }));
    }
    var icon = { result: 'check', stopped: 'stop', error: 'alert', info: 'clock' }[kind] || 'clock';
    var o = { className: cx('cc-note', 'cc-note--' + kind, p.className) };
    if (kind === 'error') o.role = 'alert';
    return h('div', o,
      h('span', { className: 'cc-note__icon', 'aria-hidden': 'true' }, h(Icon, { name: p.icon || icon, size: kind === 'result' ? 12 : 14 })),
      h('div', { className: 'cc-note__body' },
        p.title ? h('span', { className: 'cc-note__title small' }, p.title) : null,
        p.children ? h('span', { className: cx('cc-note__text', kind === 'result' ? 'caption' : 'small') }, p.children) : null,
        p.hint ? h('span', { className: 'cc-note__hint caption' }, p.hint) : null),
      p.action || null);
  }

  var PERM_ICON = { command: 'terminal', edit: 'pen', read: 'file', web: 'external', plan: 'list', other: 'lock' };

  function DiffView(p) {
    var d = p.diff;
    return h('div', { className: 'cc-diff mono-xs', tabIndex: 0, role: 'region', 'aria-label': 'Changes to ' + d.file + '; use arrow keys to scroll' },
      list(d.lines).map(function (l, i) {
        var sign = l.t === 'add' ? '+' : l.t === 'del' ? '−' : ' ';
        return h('div', { key: i, className: 'cc-diff__line cc-diff__line--' + (l.t || 'ctx') },
          h('span', { className: 'cc-diff__n', 'aria-hidden': 'true' }, l.n != null ? l.n : ''), h('span', { className: 'cc-diff__sign' }, sign), h('span', { className: 'cc-diff__text' }, l.text));
      }));
  }

  /* Claude asks to use a tool, or to approve its plan. Pending cards dock above the composer; answered ones stay in the log as one line.
     Words come from product/v2/copy.md (C-PERM, C-PLAN, C-ASK). */
  function PermissionCard(p) {
    var state = p.state || 'pending';
    var kind = PERM_ICON[p.kind] ? p.kind : 'other';
    var id = useId(p.id, 'cc-perm');
    var plan = kind === 'plan';
    var what = p.what || String(p.title || '');
    var ns = React.useState(!!p.noteOpen);
    var noteOpen = ns[0];
    if (state !== 'pending') {
      var msg = state === 'allowed' ? (plan ? 'Plan approved' : 'Allowed once')
        : state === 'always' ? 'Always allowed: ' + (p.rule || 'this')
        : state === 'denied' ? (plan ? 'Kept planning' : 'Denied') + (p.note ? ': \u201c' + p.note + '\u201d' : '')
        : state === 'lost' ? 'Cancelled when the background helper stopped. Claude asks again when it continues.'
        : state === 'unreadable' ? "Command Center couldn't read this request, so it told Claude no."
        : 'Claude no longer needs this.';
      var ok = state === 'allowed' || state === 'always';
      return h('div', { className: cx('cc-prompt', 'cc-prompt--receipt', 'cc-prompt--' + state, p.className), role: 'group', 'aria-label': what + ' ' + msg },
        h('span', { className: 'cc-prompt__ricon', 'aria-hidden': 'true' }, h(Icon, { name: ok ? 'check' : state === 'denied' ? 'close' : state === 'cancelled' ? 'stop' : 'alert', size: 14 })),
        h('div', { className: 'cc-prompt__rbody' },
          h('span', { className: 'cc-prompt__rline small' }, h('b', null, what)),
          h('span', { className: 'cc-prompt__rmsg caption' }, msg)),
        p.time ? h('span', { className: 'cc-msg__time mono-xs' }, p.time) : null);
    }
    return h('section', { className: cx('cc-card', 'cc-prompt', 'cc-prompt--permission', p.docked && 'cc-prompt--docked', p.className), 'aria-labelledby': id + '-t', 'aria-describedby': id + '-s' },
      h('div', { className: 'cc-prompt__head' },
        h('span', { className: 'cc-prompt__icon', 'aria-hidden': 'true' }, h(Icon, { name: PERM_ICON[kind], size: 16 })),
        h('h3', { id: id + '-t', className: 'cc-prompt__title heading', tabIndex: -1 }, p.title),
        p.tool ? h(Tag, { tone: 'outline', mono: true }, p.tool) : null),
      h('div', { className: 'cc-prompt__scroll' },
      h('div', { id: id + '-s', className: 'cc-prompt__body' },
        p.summary ? h('p', { className: 'cc-prompt__summary small' }, p.summary) : null,
        p.code ? h('pre', { className: 'cc-prompt__code mono', tabIndex: 0, role: 'region', 'aria-label': 'Command; use arrow keys to scroll' }, p.code) : null,
        p.path ? h('p', { className: 'cc-prompt__path mono-sm' }, h(Icon, { name: 'file', size: 12 }), p.path) : null,
        p.diff ? h(Fragment, null, h('p', { className: 'cc-prompt__summary small' }, p.diff.file + ': ' + (p.diff.removed || 0) + ' removed, ' + (p.diff.added || 0) + ' added'), h(DiffView, { diff: p.diff })) : null,
        p.children || null),
      noteOpen ? h('div', { className: 'cc-prompt__note' },
        h('label', { className: 'cc-prompt__notelabel small', htmlFor: id + '-note', style: { fontWeight: 600 } }, plan ? 'Tell Claude what to change' : 'Tell Claude what to do instead', h('span', { className: 'cc-field__hint caption' }, ' (optional)')),
        h(TextArea, { id: id + '-note', rows: 2, value: p.note, onChange: p.onNoteChange })) : null,
      noteOpen ? null : h('button', { type: 'button', className: 'cc-link caption cc-focus cc-prompt__notelink', onClick: function () { ns[1](true); if (p.onNoteOpen) p.onNoteOpen(); } }, plan ? 'Tell Claude what to change' : 'Tell Claude what to do instead')),
      h('div', { className: 'cc-prompt__foot' },
      p.rule && !plan ? h('p', { id: id + '-rule', className: 'cc-prompt__rule caption' }, h('b', null, p.rule), p.ruleScope ? ' \u00b7 saved in ' + p.ruleScope : null) : null,
      h('div', { className: 'cc-prompt__actions' },
        h(Button, { variant: 'primary', icon: 'check', loading: p.busy, disabled: p.disabled, onClick: p.onAllow }, p.allowLabel || (plan ? 'Start with Accept edits' : 'Allow once')),
        plan ? h(Button, { variant: 'secondary', disabled: p.busy || p.disabled, onClick: p.onAllowAsk }, 'Start and ask before edits') : (p.rule ? h(Button, { variant: 'secondary', onClick: p.onAlways, disabled: p.busy || p.disabled, 'aria-describedby': id + '-rule' }, 'Always allow') : null),
        h(Button, { variant: 'secondary', disabled: p.busy || p.disabled, onClick: p.onDeny }, p.denyLabel || (plan ? 'Keep planning' : 'Deny')))));
  }

  function answerCount(q, a) {
    var n = list(a && a.values).length;
    if (a && a.other !== undefined && a.other !== null && String(a.other).trim() !== '') n += 1;
    return n;
  }

  /* Claude asks 1 to 4 questions with 2 to 4 options each, plus "Other". Send stays off, with the reason shown, until every question has an answer (TR-024 pattern). */
  function QuestionCard(p) {
    var qs = list(p.questions);
    var state = p.state || 'pending';
    var id = useId(p.id, 'cc-qcard');
    var answers = p.answers || {};
    var heading = p.title || (qs.length === 1 ? 'Claude has a question' : 'Claude has ' + qs.length + ' questions');
    if (state !== 'pending') {
      var msg = state === 'lost' ? 'Cancelled when the background helper stopped. Claude asks again when it continues.' : state === 'cancelled' ? 'Claude no longer needs this.' : null;
      if (msg) {
        return h('div', { className: cx('cc-prompt', 'cc-prompt--receipt', 'cc-prompt--' + state, p.className), role: 'group', 'aria-label': heading + ': ' + msg },
          h('span', { className: 'cc-prompt__ricon', 'aria-hidden': 'true' }, h(Icon, { name: state === 'lost' ? 'alert' : 'stop', size: 14 })),
          h('div', { className: 'cc-prompt__rbody' }, h('span', { className: 'cc-prompt__rline small' }, h('b', null, heading)), h('span', { className: 'cc-prompt__rmsg caption' }, msg)));
      }
      return h('div', { className: cx('cc-prompt', 'cc-prompt--receipt', 'cc-prompt--answered', p.className), role: 'group', 'aria-label': 'Answered: ' + heading },
        h('span', { className: 'cc-prompt__ricon', 'aria-hidden': 'true' }, h(Icon, { name: 'check', size: 14 })),
        h('div', { className: 'cc-prompt__rbody' },
          h('span', { className: 'cc-prompt__rline small' }, h('b', null, 'Answered')),
          h('dl', { className: 'cc-prompt__answers small' }, qs.map(function (q) {
            var a = answers[q.id] || {};
            var vals = list(a.values).concat(a.other ? [a.other] : []);
            return h(Fragment, { key: q.id }, h('dt', null, q.header || q.question), h('dd', null, vals.join(', ')));
          }))),
        p.time ? h('span', { className: 'cc-msg__time mono-xs' }, p.time) : null);
    }
    var open = qs.filter(function (q) { return answerCount(q, answers[q.id]) === 0; });
    var reason = open.length === 0 ? null : 'Answer every question to send.';
    function set(q, next) { if (p.onChange) p.onChange(q.id, next); }
    return h('section', { className: cx('cc-card', 'cc-prompt', 'cc-prompt--question', p.docked && 'cc-prompt--docked', p.className), 'aria-labelledby': id + '-t' },
      h('div', { className: 'cc-prompt__head' },
        h('span', { className: 'cc-prompt__icon', 'aria-hidden': 'true' }, h(Icon, { name: 'question', size: 16 })),
        h('h3', { id: id + '-t', className: 'cc-prompt__title heading', tabIndex: -1 }, heading)),
      h('div', { className: 'cc-prompt__scroll' }, h('div', { className: 'cc-prompt__qs' }, qs.map(function (q) {
        var a = answers[q.id] || { values: [], other: null };
        var vals = list(a.values);
        var otherOn = a.other !== undefined && a.other !== null;
        var name = id + '-' + q.id;
        var multi = !!q.multi;
        return h('fieldset', { key: q.id, className: 'cc-q' },
          h('legend', { className: 'cc-q__legend body-strong' }, q.header ? h(Tag, { tone: 'outline' }, q.header) : null, h('span', { className: 'cc-q__text' }, q.question)),
          multi ? h('span', { className: 'cc-q__hint caption' }, 'Choose all that apply') : null,
          h('div', { className: 'cc-q__opts' },
            list(q.options).map(function (o) {
              var on = vals.indexOf(o.label) >= 0;
              return h(Choice, { key: o.label, type: multi ? 'checkbox' : 'radio', name: name, value: o.label, label: o.label, description: o.description, checked: on, disabled: p.busy,
                onChange: function () {
                  if (multi) set(q, { values: on ? vals.filter(function (v) { return v !== o.label; }) : vals.concat([o.label]), other: a.other });
                  else set(q, { values: [o.label], other: null });
                } });
            }),
            h(Choice, { type: multi ? 'checkbox' : 'radio', name: name, value: '__other', label: 'Other', checked: otherOn, disabled: p.busy,
              onChange: function () {
                if (multi) set(q, { values: vals, other: otherOn ? null : '' });
                else set(q, { values: [], other: '' });
              } },
              otherOn ? h(TextInput, { className: 'cc-q__other', 'aria-label': 'Your answer to: ' + q.question, value: a.other, placeholder: 'Type your answer', onChange: function (e) { set(q, { values: vals, other: e.target.value }); } }) : null)));
      }))),
      h('div', { className: 'cc-prompt__foot' },
        h('div', { className: 'cc-prompt__actions' },
          h(Button, { variant: 'primary', icon: 'send', disabled: open.length > 0, loading: p.busy, onClick: p.onSubmit, 'aria-describedby': reason ? id + '-why' : undefined }, 'Send answers'),
          reason ? h('span', { id: id + '-why', className: 'cc-prompt__why caption' }, h(Icon, { name: 'alert', size: 12 }), reason) : null)));
  }

  var MODES = [
    { value: 'default', label: 'Ask', desc: 'Claude asks before it edits a file or runs a command.' },
    { value: 'acceptEdits', label: 'Accept edits', desc: 'Claude edits files in this folder without asking. It asks before anything else.' },
    { value: 'auto', label: 'Auto', desc: 'Claude edits and runs commands without asking, and checks each step for risk first.' },
    { value: 'plan', label: 'Plan', desc: 'Claude only reads and plans. It shows you the plan before it changes anything.' }
  ];

  /* The session's message box: input, permission-mode pill, model pill, Send or Queue, Stop. Queued messages sit above it. */
  function Composer(p) {
    var id = useId(p.inputId, 'cc-composer');
    var whyId = id + '-why', hintId = id + '-hint';
    var disabled = !!p.disabledReason || !!p.readOnly;
    var working = !!p.working;
    var hint = p.hint !== undefined ? p.hint : p.lockedMode && !disabled ? p.lockedMode.description : disabled ? null : working ? 'Enter queues your message · Stop interrupts Claude' : p.waiting ? 'Answer the request above first, or your message waits in the queue.' : 'Enter sends · Shift+Enter for a new line';
    var mode = MODES.filter(function (m) { return m.value === (p.mode || 'default'); })[0] || MODES[0];
    var models = list(p.models);
    var model = models.filter(function (m) { return m.value === p.model; })[0] || models[0];
    var queued = list(p.queued);
    var paused = list(p.paused);
    var editing = p.editing || null;
    var pd = p.pausedDisabled || {};
    var nP = paused.length;
    var holdId = id + '-hold', hintKeysId = id + '-editkeys';
    var rows = paused.map(function (r) { return { kind: 'paused', r: r }; }).concat(queued.map(function (r) { return { kind: 'queued', r: r }; }));
    var canSave = !!editing && String(editing.text || '').trim() !== '' && !pd.all;
    var holdText = 'Save or cancel your edit first.';
    function cut60(t) { t = String(t); return t.length > 60 ? t.slice(0, 60) + '…' : t; }
    function editKey(e) {
      if (e.key === 'Enter' && !e.shiftKey && !(e.nativeEvent && e.nativeEvent.isComposing)) { e.preventDefault(); if (canSave && p.onEditSave) p.onEditSave(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (p.onEditCancel) p.onEditCancel(); }
    }
    var listName = nP && queued.length ? 'Queued and paused messages' : nP ? 'Paused messages' : 'Queued messages';
    var pausedLine = nP && !p.readOnly ? h('div', { className: 'cc-composer__pline small' },
      h(Icon, { name: 'pause', size: 14 }),
      h('span', { className: 'cc-composer__ptext' }, nP > 1 ? "Claude hasn't read these " + nP + " messages yet. They go in order after your next message, or press Resume." : "Claude hasn't read this message yet. It goes after your next message, or press Resume."),
      h('span', { className: 'cc-composer__pbtns' },
        h(Button, { size: 'sm', variant: 'secondary', className: 'cc-composer__act', loading: p.pausedBusy === 'resume', disabled: !!pd.all || !!pd.send || !!editing || (!!p.pausedBusy && p.pausedBusy !== 'resume'), 'aria-label': nP > 1 ? 'Resume: send ' + nP + ' paused messages in order' : 'Resume: send the paused message', 'aria-describedby': editing ? holdId : pd.all || pd.send ? whyId : undefined, onClick: p.onResume }, 'Resume'),
        h(Button, { size: 'sm', variant: 'ghost', className: 'cc-composer__act', loading: p.pausedBusy === 'removeAll', disabled: !!pd.all || !!editing || (!!p.pausedBusy && p.pausedBusy !== 'removeAll'), 'aria-label': nP > 1 ? 'Remove all: remove ' + nP + ' paused messages' : 'Remove all: remove the paused message', 'aria-describedby': editing ? holdId : pd.all ? whyId : undefined, onClick: p.onRemoveAllPaused }, 'Remove all'))) : null;
    return h('div', { className: cx('cc-composer', disabled && 'cc-composer--disabled', p.className) },
      rows.length ? h('div', { className: 'cc-composer__queue' },
        pausedLine,
        editing ? h('p', { id: holdId, className: 'cc-composer__hold caption' }, h(Icon, { name: 'lock', size: 12 }), holdText) : null,
        p.note ? h('p', { className: 'cc-composer__note small' }, p.note) : null,
        h('ul', { className: 'cc-composer__qlist', 'aria-label': listName }, rows.map(function (x) {
          var q = x.r, isP = x.kind === 'paused';
          var label = isP ? 'Paused' : 'Queued';
          var mine = !!editing && editing.id === q.id;
          var errId = id + '-err-' + q.id;
          var locked = !!q.busy;
          return h('li', { key: q.id, className: cx('cc-composer__qitem', 'small', isP ? 'cc-composer__qitem--paused' : 'cc-composer__qitem--queued', mine && 'cc-composer__qitem--editing') },
            h('div', { role: 'group', 'aria-label': label + ': ' + cut60(q.text), className: 'cc-composer__qin' },
              mine ? h('div', { className: 'cc-composer__edit' },
                h('div', { className: 'cc-composer__edithead' }, h(Tag, { tone: isP ? 'warning' : 'neutral', icon: isP ? 'pause' : 'clock' }, label), h('label', { className: 'caption', htmlFor: id + '-edit' }, 'Editing message')),
                h(TextArea, { id: id + '-edit', rows: 2, className: 'cc-composer__editbox', value: editing.text, onChange: p.onEditChange, onKeyDown: editKey, 'aria-label': isP ? 'Edit paused message' : 'Edit queued message', 'aria-describedby': hintKeysId }),
                h('p', { id: hintKeysId, className: 'cc-composer__hint caption' }, 'Enter saves · Shift+Enter for a new line · Esc cancels'),
                h('div', { className: 'cc-composer__acts' },
                  h(Button, { size: 'sm', variant: 'primary', className: 'cc-composer__act', loading: !!editing.busy, disabled: !canSave, onClick: p.onEditSave }, 'Save'),
                  h(Button, { size: 'sm', variant: 'ghost', className: 'cc-composer__act', disabled: !!editing.busy, onClick: p.onEditCancel }, 'Cancel')))
              : h('div', { className: 'cc-composer__row' },
                h('div', { className: 'cc-composer__head' }, h(Tag, { tone: isP ? 'warning' : 'neutral', icon: isP ? 'pause' : 'clock' }, label), h('span', { className: 'cc-composer__qtext' }, q.text)),
                p.readOnly ? null : h('div', { className: 'cc-composer__acts' },
                  isP ? h(Button, { size: 'sm', variant: 'secondary', className: 'cc-composer__act', disabled: !!pd.all || !!pd.send || locked, 'aria-describedby': cx(q.sendError && errId, pd.all || pd.send ? whyId : null) || undefined, onClick: function () { if (p.onSendPaused) p.onSendPaused(q.id); } }, 'Send') : null,
                  h(Button, { size: 'sm', variant: 'ghost', className: 'cc-composer__act', disabled: !!pd.all || !!editing || locked, 'aria-describedby': editing ? holdId : pd.all ? whyId : undefined, onClick: function () { if (p.onEdit) p.onEdit(q.id); } }, 'Edit'),
                  h(Button, { size: 'sm', variant: 'ghost', className: 'cc-composer__act', disabled: !!pd.all || locked, 'aria-describedby': pd.all ? whyId : undefined, onClick: function () { if (isP) { if (p.onRemovePaused) p.onRemovePaused(q.id); } else if (p.onRemoveQueued) p.onRemoveQueued(q.id); } }, 'Remove'))),
              isP && q.sendError ? h('p', { id: errId, className: 'cc-composer__err small' }, h(Icon, { name: 'alert', size: 14 }), "Couldn't send: " + q.sendError + '. Press Send to try again.') : null));
        }))) : null,
      p.disabledReason ? h('div', { id: whyId, className: 'cc-composer__why small' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, p.disabledReason), p.disabledAction || null) : null,
      h('label', { className: 'cc-sr', htmlFor: id }, p.inputLabel || 'Message to Claude'),
      h(TextArea, { id: id, rows: 2, className: 'cc-composer__input', placeholder: p.placeholder || (disabled ? '' : 'Message Claude'), disabled: disabled, value: p.value, onChange: p.onChange, onKeyDown: p.onKeyDown, 'aria-describedby': cx(p.disabledReason && whyId, hint && hintId) || undefined }),
      h('div', { className: 'cc-composer__bar' },
        h('div', { className: 'cc-composer__pills' },
          p.lockedMode ? h(Tag, { tone: 'outline', icon: 'lock', title: p.lockedMode.description }, p.lockedMode.label) : h(Menu, { label: mode.label, icon: 'lock', showLabel: true, triggerLabel: mode.label + ', permission mode', variant: 'secondary', size: 'sm', placement: 'up', disabled: disabled, triggerClassName: 'cc-pill',
            items: [{ heading: 'Permissions' }].concat(MODES.map(function (m) { return { label: m.label, desc: m.desc, checked: m.value === mode.value, onSelect: function () { if (p.onModeChange) p.onModeChange(m.value); } }; })) }),
          model ? h(Menu, { label: model.label, triggerLabel: model.label + ', model', variant: 'secondary', size: 'sm', placement: 'up', disabled: disabled, triggerClassName: 'cc-pill',
            items: [{ heading: 'Model' }].concat(models.map(function (m) { return { label: m.label, desc: m.desc, checked: m.value === model.value, onSelect: function () { if (p.onModelChange) p.onModelChange(m.value); } }; })) }) : null),
        h('div', { className: 'cc-composer__send' },
          working ? h(Button, { variant: 'secondary', icon: 'stop', onClick: p.onStop }, 'Stop') : null,
          h(Button, { variant: 'primary', icon: 'send', onClick: p.onSend, disabled: disabled || p.value === '' }, working ? 'Queue message' : (p.sendLabel || 'Send')))),
      hint ? h('p', { id: hintId, className: 'cc-composer__hint caption' }, hint) : null);
  }

  /* Title, where the session belongs, state, the Chat | Terminal switch and a menu. DOM order: location, title, actions, meta (as PageHeader, TR-013). */
  function SessionHeader(p) {
    var crumbs = list(p.crumbs);
    var tid = useId(p.id, 'cc-shead');
    var views = [{ value: 'chat', label: 'Chat' }, { value: 'terminal', label: 'Terminal' }];
    return h('header', { className: cx('cc-shead', p.className) },
      crumbs.length ? h('nav', { className: 'cc-head__crumb small', 'aria-label': 'Session location' }, h('ol', { className: 'cc-head__crumbs' }, crumbs.map(function (c, i) {
        var last = i === crumbs.length - 1;
        return h('li', { key: i }, i ? h(Icon, { name: 'chevron', size: 12 }) : null, c.color ? h(ColorDot, { color: c.color, size: 8 }) : null, c.href && !last ? h('a', { href: c.href }, c.label) : h('span', { 'aria-current': last ? 'page' : undefined }, c.label));
      }))) : null,
      h('div', { className: 'cc-shead__titlerow' },
        p.editing
          ? h(TextInput, { id: tid + '-edit', className: 'cc-shead__edit', 'aria-label': 'Session title', value: p.draft, onChange: p.onDraftChange, onBlur: p.onCommit })
          : h('h1', { id: tid + '-title', className: 'cc-shead__title title', tabIndex: -1 }, p.title),
        p.editing || p.readOnly ? null : h(IconButton, { icon: 'pen', label: 'Edit title', variant: 'ghost', onClick: p.onRename })),
      h('div', { className: 'cc-shead__actions' },
        h(Segmented, { label: 'View', options: views, value: p.view || 'chat', onChange: p.onViewChange, disabled: p.viewDisabled }),
        list(p.menu).length ? h(Menu, { icon: 'dots', label: 'Session options', variant: 'ghost', align: 'end', items: p.menu }) : null),
      h('div', { className: 'cc-shead__meta small' },
        p.state ? h(SessionBadge, { state: p.state, pulse: p.pulse }) : null,
        p.activity ? h('span', { className: 'cc-shead__act' }, p.activity) : null,
        p.folder ? h('span', { className: 'cc-shead__folder mono-sm', title: p.fullFolder || p.folder }, h(Icon, { name: 'folder', size: 12 }), p.folder) : null));
  }

  /* The scrolling message list of a session, the live status line at its end and "Jump to latest". Streaming text is not announced word by word:
     the app writes short sentences into `status` (turn started, turn finished, a request arrived) and that region is the announcement. */
  function SessionLog(p) {
    var w = p.working;
    return h('div', { className: cx('cc-slog', p.className) },
      h('div', { className: 'cc-slog__scroll', role: 'log', tabIndex: 0, 'aria-label': p.label || 'Session messages', 'aria-live': 'off' },
        h('div', { className: 'cc-slog__inner' }, p.children,
          w ? h('p', { className: 'cc-slog__work small' }, h(LiveDot, { tone: 'progress', pulse: w.pulse }), h('span', null, 'Claude is working'), w.activity ? h('span', { className: 'cc-slog__act' }, ' · ' + w.activity) : null, w.elapsed ? h('span', { className: 'cc-slog__time mono-sm' }, w.elapsed) : null) : null,
          p.waiting ? h('p', { className: 'cc-slog__work cc-slog__work--waiting small' }, h(LiveDot, { tone: 'waiting' }), h('span', null, p.waiting)) : null)),
      p.jump ? h(Button, { className: 'cc-slog__jump', size: 'sm', variant: 'secondary', icon: 'arrowDown', onClick: p.onJump }, p.jumpLabel || 'New messages') : null,
      h('div', { className: 'cc-sr', role: 'status' }, p.status || ''));
  }

  /* The xterm.js pane: frame, a bar with the key that leaves it, the screen (the app mounts xterm into children), a status line and a hint. */
  function TerminalPane(p) {
    var state = p.state || 'live';
    var key = p.leaveKey || 'Ctrl+] or Ctrl+[';           // the app passes 'Cmd+] or Cmd+[' on a Mac (DQ-012: Orca's keys)
    var combos = key.split(' or ');
    var spoken = combos.map(function (c) { return c.split('+').map(function (w) { return w === ']' ? 'right bracket' : w === '[' ? 'left bracket' : w === 'Ctrl' ? 'Control' : w === 'Cmd' ? 'Command' : w; }).join(' plus '); }).join(' or ');
    var id = useId(p.id, 'cc-term');
    var status = null;
    if (state === 'connecting') status = h('div', { className: 'cc-term__status small', role: 'status' }, h('span', { className: 'cc-spin', 'aria-hidden': 'true', style: { width: 14, height: 14 } }), 'Starting Claude…');
    else if (state === 'reconnecting') status = h('div', { className: 'cc-term__status small', role: 'status' }, h('span', { className: 'cc-spin', 'aria-hidden': 'true', style: { width: 14, height: 14 } }), p.reason || 'Reconnecting to Claude\u2026');
    else if (state === 'exited') status = h('div', { className: 'cc-term__status small', role: 'status' }, h(Icon, { name: 'stop', size: 14 }), h('span', null, 'Claude Code exited' + (p.exitCode != null ? ' (code ' + p.exitCode + ')' : '') + '. Start again continues this conversation.'), h(Button, { size: 'sm', variant: 'primary', icon: 'play', onClick: p.onRestart }, 'Start again'));
    else if (state === 'failed') status = h('div', { className: 'cc-term__status cc-term__status--failed small', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, p.reason || "Couldn't connect to the terminal."), h(Button, { size: 'sm', variant: 'secondary', icon: 'refresh', onClick: p.onRetry }, 'Try again'));
    return h('section', { className: cx('cc-term', 'cc-term--' + state, p.className), 'aria-label': p.label || 'Claude terminal' },
      h('div', { className: 'cc-term__bar' },
        h('span', { id: id + '-leave', className: 'cc-term__leave caption' }, combos.map(function (k, i) { return h(Fragment, { key: i }, i ? ' or ' : null, h(Kbd, null, k)); }), ' moves focus out of the terminal'),
        h(Button, { size: 'sm', variant: 'ghost', icon: 'copy', disabled: p.copyDisabled, onClick: p.onCopy, 'aria-describedby': p.copyDisabled ? id + '-copy' : undefined }, 'Copy selection'),
        p.copyDisabled ? h('span', { id: id + '-copy', className: 'cc-sr' }, 'Select text in the terminal first') : null),
      h('div', { className: 'cc-term__screen', role: 'group', 'aria-label': 'Terminal input and output', 'aria-describedby': id + '-keys' }, p.children),
      h('span', { id: id + '-keys', className: 'cc-sr' }, p.keysDescription || 'Press ' + spoken + ' to leave.'),
      status,
      h('p', { className: 'cc-term__hint caption' }, p.pasteHint || 'Copy: select text, then Ctrl Shift C · Paste: Ctrl Shift V'));
  }

  /* One session in a list: Sessions page, a project's Context card, a task's drawer. */
  function SessionRow(p) {
    var s = SESSION_STATE[p.state] ? p.state : 'idle';
    var Row = p.href ? 'a' : 'button';
    var viewLabel = p.view === 'terminal' ? 'Terminal' : p.view === 'chat' ? 'Chat' : null;
    var name = [p.title, p.owner && p.owner.label, SESSION_STATE[s].label, p.line, p.time, viewLabel].filter(Boolean).join(', ');
    return h(Row, { href: p.href, type: p.href ? undefined : 'button', onClick: p.onOpen, className: cx('cc-srow', 'cc-focus', p.className), 'aria-label': name },
      h('span', { className: 'cc-srow__main' },
        h('span', { className: 'cc-srow__title body-strong' }, p.title),
        p.owner ? h('span', { className: 'cc-srow__owner caption' }, p.owner.color ? h(ColorDot, { color: p.owner.color, size: 8 }) : null, p.owner.label) : null,
        p.line ? h('span', { className: 'cc-srow__line small' }, p.line) : null),
      h('span', { className: 'cc-srow__side' }, h(SessionBadge, { state: s }), p.time ? h('span', { className: 'cc-srow__time mono-xs' }, p.time) : null, viewLabel ? h('span', { className: 'cc-srow__view caption' }, h(Icon, { name: p.view === 'terminal' ? 'terminal' : 'chat', size: 12 }), viewLabel) : null));
  }

  /* A whole-window notice that does not need the app to load (the helper is the server): "Couldn't start the background helper" and "keeps stopping". */
  function StartupNotice(p) {
    return h('main', { className: cx('cc-notice', p.className) },
      h('div', { className: 'cc-card cc-notice__card' },
        h('span', { className: 'cc-notice__icon', 'aria-hidden': 'true' }, h(Icon, { name: p.icon || 'alert', size: 20 })),
        h('h1', { className: 'cc-notice__title title' }, p.title),
        p.children ? h('p', { className: 'cc-notice__text small' }, p.children) : null,
        p.reason ? h('pre', { className: 'cc-notice__reason mono-sm', tabIndex: 0, role: 'region', 'aria-label': 'Reason; use arrow keys to scroll' }, p.reason) : null,
        p.logPath ? h('div', { className: 'cc-notice__log' }, h('span', { className: 'caption' }, 'Details in'), h('span', { className: 'cc-notice__path mono-sm' }, p.logPath), p.onCopyPath ? h(Button, { size: 'sm', variant: 'ghost', icon: 'copy', onClick: p.onCopyPath }, 'Copy path') : null) : null,
        p.actions ? h('div', { className: 'cc-notice__actions' }, p.actions) : null));
  }

  var api = {
    Icon: Icon, Button: Button, IconButton: IconButton, StatusBadge: StatusBadge, Tag: Tag, ColorDot: ColorDot, LiveDot: LiveDot, Kbd: Kbd,
    TextInput: TextInput, TextArea: TextArea, Select: Select, Swatch: Swatch, DateInput: DateInput, Skeleton: Skeleton,
    Field: Field, Segmented: Segmented, SwatchGroup: SwatchGroup, Combobox: Combobox, Menu: Menu, Tabs: Tabs, NavItem: NavItem, StatTile: StatTile, StatusBar: StatusBar, TaskCard: TaskCard,
    MeetingRow: MeetingRow, DueRow: DueRow, ChatMessage: ChatMessage, Toast: Toast, EmptyState: EmptyState, CommandTrigger: CommandTrigger,
    Sidebar: Sidebar, PageHeader: PageHeader, BoardColumn: BoardColumn, Board: Board, ProjectCard: ProjectCard, AgendaPanel: AgendaPanel,
    AttentionPanel: AttentionPanel, ClaudeWorkingPanel: ClaudeWorkingPanel, ChatPanel: ChatPanel, ClientNotes: ClientNotes, Dialog: Dialog, Drawer: Drawer, Banner: Banner,
    AppShell: AppShell,
    Choice: Choice, SessionBadge: SessionBadge, Prose: Prose, CodeBlock: CodeBlock, ActivityGroup: ActivityGroup, SessionNote: SessionNote, PermissionCard: PermissionCard, QuestionCard: QuestionCard, SessionRow: SessionRow,
    Composer: Composer, SessionHeader: SessionHeader, SessionLog: SessionLog, TerminalPane: TerminalPane, StartupNotice: StartupNotice,
    sessionStates: Object.keys(SESSION_STATE), permissionModes: MODES.map(function (m) { return m.value; }),
    icons: Object.keys(PATHS), statuses: STATUS_ORDER, projectColors: PROJECT
  };
  window.CC = window.CC || {};
  Object.assign(window.CC, api);
})();
