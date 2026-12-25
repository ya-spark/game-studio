// Friendly forms for the diagrams and figures (the kinds game_core's lesson checker knows). The data object is edited in
// place, so anything a form does not show is kept. Works in the browser (window.AMCDiagrams) and in node (for the tests).
(function (root) {
  'use strict';
  const int = (key, label, min, max, opt) => ({ key, label, type: 'int', min, max, opt });
  const num = (key, label, opt) => ({ key, label, type: 'num', opt });
  const text = (key, label, max, opt) => ({ key, label, type: 'text', max, opt });
  const bool = (key, label) => ({ key, label, type: 'bool', opt: true });
  const select = (key, label, options, opt) => ({ key, label, type: 'select', options, opt });
  const list = (key, label, of, min, max, opt) => ({ key, label, type: 'list', of, min, max, opt });
  const rows = (key, label, fields, min, max, what, opt) => ({ key, label, type: 'rows', fields, min, max, what, opt });
  const group = (key, label, fields, opt) => ({ key, label, type: 'group', fields, opt });
  const points = (key, label, min, max, opt) => ({ key, label, type: 'points', min, max, opt });
  const grid = (key, label, opt) => ({ key, label, type: 'grid', opt });

  const price = (key, label) => group(key, label, [num('price', 'Price'), num('size', 'Size'), text('unit', 'Unit', 8), text('label', 'Name (optional)', 10, true)]);

  const KINDS = {
    number_line: { name: 'Number line', fields: [num('min', 'Starts at'), num('max', 'Ends at'), num('step', 'Count by', true), list('points', 'Marked points', 'num', 0, 12, true),
      rows('jumps', 'Jumps', [num('from', 'From'), num('to', 'To'), text('label', 'Label', 30, true)], 0, 6, 'jump', true), bool('showZero', 'Show zero')] },
    fraction_bar: { name: 'Fraction bar', fields: [int('parts', 'Parts', 2, 20), int('shaded', 'Shaded parts', 0, 20), text('label', 'Label', 30, true)] },
    fraction_circle: { name: 'Fraction circle', fields: [int('parts', 'Parts', 2, 12), int('shaded', 'Shaded parts', 0, 12), text('label', 'Label', 30, true)] },
    grid_array: { name: 'Grid of rows and columns', fields: [int('rows', 'Rows', 1, 20), int('cols', 'Columns', 1, 20), int('shaded', 'Shaded squares', 0, 400, true),
      group('labels', 'Labels', [text('rows', 'Rows label', 30, true), text('cols', 'Columns label', 30, true)], true)] },
    shape_dims: { name: 'Shape with lengths', fields: [select('shape', 'Shape', ['rectangle', 'triangle', 'parallelogram']), list('sides', 'Side lengths or labels', 'mix', 1, 4),
      { key: 'height', label: 'Height (optional)', type: 'mix', opt: true }, bool('showArea', 'Show the area'), bool('showPerimeter', 'Show the perimeter')] },
    angle: { name: 'Angles', fields: [list('angles', 'Angle sizes in degrees', 'num', 1, 4), bool('triangle', 'Draw as a triangle'),
      select('labelStyle', 'Labels', ['degrees', 'letters', 'none'], true), int('unknown', 'Which angle is "?" (0 is the first)', 0, 3, true)] },
    bar_chart: { name: 'Bar chart', fields: [list('categories', 'Bar names', 'text', 2, 8), list('values', 'Bar values (same number as names)', 'num', 2, 8), text('axisLabel', 'Axis label', 30, true), text('unit', 'Unit', 10, true)] },
    pie_chart: { name: 'Pie chart', fields: [rows('slices', 'Slices', [text('label', 'Name', 12), num('value', 'Value')], 2, 6, 'slice'), text('unit', 'Unit', 10, true)] },
    dot_plot: { name: 'Dot plot', fields: [int('min', 'Lowest number', -100, 1000), int('max', 'Highest number', -100, 1000), list('values', 'How many dots at each number', 'num', 2, 21), text('label', 'Label', 30, true)] },
    ratio_blocks: { name: 'Ratio blocks', fields: [rows('rows', 'Rows', [int('count', 'Blocks', 1, 20), text('label', 'Label', 30)], 1, 3, 'row'), text('perBlock', 'Each block is worth', 12, true)] },
    balance: { name: 'Balance scales', fields: [list('left', 'Left side blocks', 'mix', 1, 6), list('right', 'Right side blocks', 'mix', 1, 6), text('unknownLabel', 'Label under the scales', 30, true)] },
    tile_pattern: { name: 'Tile pattern', fields: [list('terms', 'Tiles in each step', 'num', 2, 5), bool('showTable', 'Show a table'), int('perRow', 'Tiles per row', 1, 10, true)] },
    factor_tree: { name: 'Factor tree', fields: [int('n', 'Number to break into factors', 4, 999)] },
    coord_plane: { name: 'Number plane', fields: [int('range', 'Grid goes to (plus and minus)', 2, 10), rows('points', 'Points', [num('x', 'x'), num('y', 'y'), text('label', 'Label', 30, true)], 0, 8, 'point', true),
      points('polygon', 'Shape corners', 0, 6, true), points('image', 'Second shape corners', 0, 6, true), group('mirrorLine', 'Mirror line', [select('axis', 'Axis', ['x', 'y']), num('at', 'At')], true)] },
    coins_notes: { name: 'Coins and notes', fields: [rows('items', 'Money', [select('value', 'Coin or note ($)', [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100]), int('count', 'How many', 1, 10)], 1, 6, 'coin or note'), bool('total', 'Show the total')] },
    price_compare: { name: 'Compare two prices', fields: [price('a', 'First item'), price('b', 'Second item'), select('perSize', 'Compare per', [1, 10, 100, 1000], true)] },
    spinner_dice: { name: 'Spinner or dice', fields: [rows('sectors', 'Spinner sections', [text('label', 'Name', 8), int('size', 'Size', 1, 12, true)], 0, 12, 'section', true), list('faces', 'Or die faces (use sections or faces, not both)', 'num', 0, 6, true)] },
    probability_bar: { name: 'Chance line', fields: [rows('marks', 'Marks', [num('at', 'Where (0 to 1)'), text('label', 'Label', 14)], 1, 5, 'mark'), bool('words', 'Show chance words')] },
    clock_face: { name: 'Clock', fields: [int('hour', 'Hour', 1, 12), int('minute', 'Minute', 0, 59), int('span', 'Minutes shaded', 1, 180, true), text('label', 'Label', 30, true)] },
    rate_table: { name: 'Table of rates', fields: [grid('rows', 'Two rows of numbers'), list('rowLabels', 'Row names', 'text', 0, 2, true), text('factor', 'Multiplier shown', 8, true)] },
    data_table: { name: 'Data table', fields: [list('headers', 'Column headings', 'text', 2, 6), grid('rows', 'Rows'), text('caption', 'Caption', 60, true)] },
  };

  const SAMPLES = {
    number_line: { min: 0, max: 10, step: 1, points: [3, 7] }, fraction_bar: { parts: 4, shaded: 3 }, fraction_circle: { parts: 8, shaded: 3 },
    grid_array: { rows: 3, cols: 5, shaded: 15 }, shape_dims: { shape: 'rectangle', sides: [8, 5] }, angle: { angles: [50, 60, 70], triangle: true },
    bar_chart: { categories: ['Red', 'Blue'], values: [3, 5] }, pie_chart: { slices: [{ label: 'Red', value: 8 }, { label: 'Blue', value: 6 }] },
    dot_plot: { min: 1, max: 4, values: [1, 2, 3, 1] }, ratio_blocks: { rows: [{ count: 2, label: 'red' }, { count: 3, label: 'blue' }] },
    balance: { left: ['x', 3], right: [8] }, tile_pattern: { terms: [3, 5, 7] }, factor_tree: { n: 60 }, coord_plane: { range: 5, points: [{ x: 1, y: 2, label: 'A' }] },
    coins_notes: { items: [{ value: 2, count: 2 }] }, price_compare: { a: { price: 2.4, size: 300, unit: 'g' }, b: { price: 3.6, size: 500, unit: 'g' } },
    spinner_dice: { sectors: [{ label: 'Red', size: 3 }, { label: 'Blue', size: 2 }] }, probability_bar: { marks: [{ at: 0.5, label: 'heads' }] },
    clock_face: { hour: 3, minute: 25 }, rate_table: { rows: [[1, 2, 3], [4, 8, 12]] }, data_table: { headers: ['Day', 'Rain'], rows: [['Monday', 12], ['Tuesday', 0]] },
  };

  const asMix = (s) => (s.trim() !== '' && !Number.isNaN(Number(s)) ? Number(s) : s);

  // h: element builder. changed(rebuild): called after every edit (rebuild true when rows were added or removed).
  function form(h, kind, data, changed) {
    const spec = KINDS[kind];
    if (!spec) return h('p', { class: 'hint' }, 'This kind of picture has no form; use "Edit the raw data" below.');
    return h('div', { class: 'dform' }, spec.fields.map((f) => field(h, f, data, changed)));
  }

  function setOrDelete(obj, key, value, opt) {
    if ((value === '' || value === undefined) && opt) delete obj[key];
    else obj[key] = value;
  }
  function input(h, value, label, on, type) {
    return h('input', { class: 'inp', type: 'text', inputmode: type === 'num' ? 'decimal' : null, 'aria-label': label, value: value === undefined || value === null ? '' : String(value), oninput: (e) => on(e.target.value) });
  }

  function field(h, f, obj, changed) {
    const wrap = (...kids) => h('div', { class: 'field' }, h('span', { class: 'flabel' }, f.label), kids);
    if (f.type === 'bool') {
      return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: obj[f.key] === true, onchange: (e) => { if (e.target.checked) obj[f.key] = true; else delete obj[f.key]; changed(false); } }), f.label);
    }
    if (f.type === 'int' || f.type === 'num' || f.type === 'mix' || f.type === 'text') {
      const conv = f.type === 'text' ? (s) => s : asMix;
      return wrap(input(h, obj[f.key], f.label, (s) => { setOrDelete(obj, f.key, s === '' ? '' : conv(s), f.opt); changed(false); }, f.type === 'text' ? '' : 'num'));
    }
    if (f.type === 'select') {
      return wrap(h('select', { class: 'inp', 'aria-label': f.label, onchange: (e) => { const v = e.target.value; setOrDelete(obj, f.key, v === '' ? '' : asMix(v), f.opt); changed(false); } },
        f.opt || obj[f.key] === undefined ? h('option', { value: '' }, f.opt ? 'Not set' : 'Choose') : null,
        f.options.map((o) => h('option', { value: o, selected: obj[f.key] === o }, String(o)))));
    }
    if (f.type === 'group') {
      const has = obj[f.key] && typeof obj[f.key] === 'object';
      if (!has && f.opt) return wrap(h('button', { class: 'btn small', type: 'button', onclick: () => { obj[f.key] = {}; changed(true); } }, 'Add ' + f.label.toLowerCase()));
      if (!has) obj[f.key] = {};
      return h('fieldset', {}, h('legend', {}, f.label), f.fields.map((x) => field(h, x, obj[f.key], changed)),
        f.opt ? h('button', { class: 'btn small danger', type: 'button', onclick: () => { delete obj[f.key]; changed(true); } }, 'Remove ' + f.label.toLowerCase()) : null);
    }
    const arr = Array.isArray(obj[f.key]) ? obj[f.key] : [];
    const commit = () => { if (!arr.length && f.opt) delete obj[f.key]; else obj[f.key] = arr; };
    const remove = (i) => h('button', { class: 'btn small icon', type: 'button', 'aria-label': 'Remove ' + (i + 1), onclick: () => { arr.splice(i, 1); commit(); changed(true); } }, '×');
    const add = (make, what) => h('button', { class: 'btn small addrow', type: 'button', disabled: f.max && arr.length >= f.max, onclick: () => { arr.push(make()); obj[f.key] = arr; changed(true); } }, 'Add ' + (what || 'entry'));
    if (f.type === 'list') {
      return wrap(h('div', { class: 'list' }, arr.map((v, i) => h('div', { class: 'li' }, input(h, v, f.label + ' ' + (i + 1), (s) => { arr[i] = f.of === 'text' ? s : asMix(s); obj[f.key] = arr; changed(false); }, f.of === 'num' ? 'num' : ''), remove(i)))), add(() => (f.of === 'num' ? 0 : '')));
    }
    if (f.type === 'rows') {
      return wrap(h('div', { class: 'list' }, arr.map((row, i) => h('div', { class: 'li wraprow' }, f.fields.map((x) => field(h, x, row, changed)), remove(i)))), add(() => ({}), f.what));
    }
    if (f.type === 'points') {
      return wrap(h('div', { class: 'list' }, arr.map((pt, i) => h('div', { class: 'li' }, [0, 1].map((k) => input(h, pt[k], f.label + ' ' + (i + 1) + (k ? ' y' : ' x'), (s) => { pt[k] = asMix(s); changed(false); }, 'num')), remove(i)))), add(() => [0, 0], 'corner'));
    }
    // grid: a list of rows of cells
    const width = () => Math.max(1, ...arr.map((r) => r.length));
    return wrap(h('div', { class: 'gridwrap' }, h('table', { class: 'cells' }, h('tbody', {}, arr.map((r, i) => h('tr', {}, r.map((v, k) => h('td', {}, input(h, v, f.label + ' row ' + (i + 1) + ' cell ' + (k + 1), (s) => { r[k] = asMix(s); changed(false); }))), h('td', {}, remove(i))))))),
      h('div', { class: 'rowacts' }, add(() => Array.from({ length: width() }, () => ''), 'row'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { if (!arr.length) arr.push([]); arr.forEach((r) => r.push('')); obj[f.key] = arr; changed(true); } }, 'Add column'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { arr.forEach((r) => { if (r.length > 1) r.pop(); }); changed(true); } }, 'Remove last column')));
  }

  const api = { KINDS, SAMPLES, form };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AMCDiagrams = api;
})(typeof self !== 'undefined' ? self : this);
