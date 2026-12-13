
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const display = $('display');
  const expressionEl = $('expression');
  const hint = $('resultHint');
  const keypad = $('keypad');

  if (!display || !expressionEl || !hint || !keypad) {
    console.error('Calculator initialization failed: required HTML elements were not found.');
    return;
  }

  let expression = '';
  let answer = 0;
  let memory = 0;
  let justEvaluated = false;
  let angleMode = 'DEG';
  let mode = 'scientific';
  let history = load('calculus-history', []);
  let lastExpression = '';

  // --------------------------------------------------
  // Storage and utilities
  // --------------------------------------------------

  function load(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value ?? fallback;
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }

  function format(number) {
    if (!Number.isFinite(number)) {
      throw new Error('Result is outside the supported range.');
    }

    if (Object.is(number, -0)) number = 0;

    if (
      Math.abs(number) >= 1e12 ||
      (Math.abs(number) > 0 && Math.abs(number) < 1e-8)
    ) {
      return number
        .toExponential(8)
        .replace(/\.?0+e/, 'e');
    }

    return Number(number.toPrecision(12)).toLocaleString('en-US', {
      maximumFractionDigits: 12,
      useGrouping: false
    });
  }

  function toast(message) {
    const element = $('toast');

    if (!element) return;

    element.textContent = message;
    element.classList.add('show');

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
      element.classList.remove('show');
    }, 1900);
  }

  // --------------------------------------------------
  // Calculator display
  // --------------------------------------------------

  function render() {
    display.textContent = expression || '0';

    expressionEl.textContent =
      justEvaluated && lastExpression
        ? `${lastExpression} =`
        : '';

    $('expressionStatus').textContent =
      expression ? 'EDITING' : 'READY';

    $('memoryIndicator').textContent =
      memory === 0
        ? 'MEMORY EMPTY'
        : `MEMORY ${format(memory)}`;

    hint.textContent = justEvaluated
      ? 'Result · press a number to start fresh'
      : 'Enter an expression';

    display.scrollLeft = display.scrollWidth;
  }

  // --------------------------------------------------
  // Expression tokenizer
  // --------------------------------------------------

  function tokenize(source) {
    const normalized = source
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/[−–]/g, '-')
      .replace(/π/g, 'pi')
      .replace(/√/g, 'sqrt');

    const tokens = [];
    let index = 0;

    while (index < normalized.length) {
      if (/\s/.test(normalized[index])) {
        index++;
        continue;
      }

      const remaining = normalized.slice(index);

      const number = remaining.match(
        /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i
      );

      if (number) {
        tokens.push({
          type: 'number',
          value: Number(number[0])
        });

        index += number[0].length;
        continue;
      }

      const identifier = remaining.match(/^[a-zA-Z]+/);

      if (identifier) {
        tokens.push({
          type: 'name',
          value: identifier[0].toLowerCase()
        });

        index += identifier[0].length;
        continue;
      }

      if ('+-*/^()%!,'.includes(normalized[index])) {
        tokens.push({
          type: 'op',
          value: normalized[index]
        });

        index++;
        continue;
      }

      throw new Error(`Unknown character: ${normalized[index]}`);
    }

    // Implicit multiplication:
    // 2pi, 2(3+4), (2)(3), 2sin(30)

    const output = [];

    for (let i = 0; i < tokens.length; i++) {
      const current = tokens[i];
      const next = tokens[i + 1];

      output.push(current);

      const left =
        current.type === 'number' ||
        current.value === ')' ||
        current.value === '!';

      const right =
        next &&
        (
          next.type === 'number' ||
          next.type === 'name' ||
          next.value === '('
        );

      if (left && right) {
        output.push({
          type: 'op',
          value: '*'
        });
      }
    }

    return output;
  }

  // --------------------------------------------------
  // Safe mathematical expression evaluator
  // --------------------------------------------------

  function evaluate(source, xValue) {
    const tokens = tokenize(source);
    let position = 0;

    const peek = () => tokens[position];
    const take = () => tokens[position++];

    const is = (value) => peek()?.value === value;

    const toRad = (value) =>
      angleMode === 'DEG'
        ? value * Math.PI / 180
        : value;

    const fromRad = (value) =>
      angleMode === 'DEG'
        ? value * 180 / Math.PI
        : value;

    const constants = {
      pi: Math.PI,
      e: Math.E,
      ans: answer,
      x: xValue
    };

    const functions = {
      sin: value => Math.sin(toRad(value)),
      cos: value => Math.cos(toRad(value)),
      tan: value => Math.tan(toRad(value)),

      asin: value => fromRad(Math.asin(value)),
      acos: value => fromRad(Math.acos(value)),
      atan: value => fromRad(Math.atan(value)),

      sinh: value => Math.sinh(value),
      cosh: value => Math.cosh(value),
      tanh: value => Math.tanh(value),

      sqrt: value => Math.sqrt(value),
      cbrt: value => Math.cbrt(value),
      abs: value => Math.abs(value),

      log: value => Math.log10(value),
      ln: value => Math.log(value),
      exp: value => Math.exp(value),

      floor: value => Math.floor(value),
      ceil: value => Math.ceil(value),
      round: value => Math.round(value),

      sign: value => Math.sign(value),
      fact: value => factorial(value)
    };

    function factorial(number) {
      if (
        number < 0 ||
        !Number.isInteger(number) ||
        number > 170
      ) {
        throw new Error(
          'Factorial requires an integer from 0 to 170.'
        );
      }

      let result = 1;

      for (let i = 2; i <= number; i++) {
        result *= i;
      }

      return result;
    }

    function primary() {
      if (!peek()) {
        throw new Error('Incomplete expression.');
      }

      if (is('(')) {
        take();

        const value = addition();

        if (!is(')')) {
          throw new Error('Missing closing parenthesis.');
        }

        take();
        return value;
      }

      const token = take();

      if (token.type === 'number') {
        return token.value;
      }

      if (token.type === 'name') {
        if (
          Object.prototype.hasOwnProperty.call(
            constants,
            token.value
          ) &&
          constants[token.value] !== undefined
        ) {
          return constants[token.value];
        }

        if (!functions[token.value]) {
          throw new Error(
            `Unknown function or constant: ${token.value}`
          );
        }

        if (!is('(')) {
          throw new Error(
            `${token.value} requires parentheses.`
          );
        }

        take();

        const value = addition();

        if (!is(')')) {
          throw new Error('Missing closing parenthesis.');
        }

        take();

        return functions[token.value](value);
      }

      throw new Error('Unexpected token.');
    }

    function postfix() {
      let value = primary();

      while (is('!') || is('%')) {
        const operator = take().value;

        value =
          operator === '!'
            ? factorial(value)
            : value / 100;
      }

      return value;
    }

    function power() {
      let value = postfix();

      if (is('^')) {
        take();
        value = Math.pow(value, unary());
      }

      return value;
    }

    function unary() {
      if (is('+') || is('-')) {
        const operator = take().value;
        const value = unary();

        return operator === '-'
          ? -value
          : value;
      }

      return power();
    }

    function multiplication() {
      let value = unary();

      while (is('*') || is('/')) {
        const operator = take().value;
        const right = unary();

        value =
          operator === '*'
            ? value * right
            : value / right;
      }

      return value;
    }

    function addition() {
      let value = multiplication();

      while (is('+') || is('-')) {
        const operator = take().value;
        const right = multiplication();

        value =
          operator === '+'
            ? value + right
            : value - right;
      }

      return value;
    }

    if (!tokens.length) {
      throw new Error('Enter an expression first.');
    }

    const result = addition();

    if (position < tokens.length) {
      throw new Error('Check the expression syntax.');
    }

    if (!Number.isFinite(result)) {
      throw new Error(
        'Math error: check division by zero or the function domain.'
      );
    }

    return result;
  }

  // --------------------------------------------------
  // Input and calculation
  // --------------------------------------------------

  function append(value) {
    if (
      justEvaluated &&
      (
        /^[0-9.]$/.test(value) ||
        value === 'π' ||
        value === 'e'
      )
    ) {
      expression = '';
    }

    justEvaluated = false;

    expression += value;

    render();
  }

  function calculate() {
    if (!expression.trim()) return;

    try {
      const source = expression;
      const result = evaluate(source);

      answer = result;
      lastExpression = source;

      expression = format(result);
      justEvaluated = true;

      history.unshift({
        source,
        result: format(result),
        time: Date.now()
      });

      history = history.slice(0, 40);

      save('calculus-history', history);

      renderHistory();
      render();

    } catch (error) {
      hint.textContent = error.message;

      $('expressionStatus').textContent = 'CHECK INPUT';

      toast(error.message);
    }
  }

  // --------------------------------------------------
  // Keypad
  // --------------------------------------------------

  keypad.addEventListener('click', (event) => {
    const button = event.target.closest('button');

    if (!button) return;

    const { value, action } = button.dataset;

    if (action === 'clear') {
      expression = '';
      justEvaluated = false;

      hint.textContent = 'Enter an expression';

      render();
      return;
    }

    if (action === 'backspace') {
      expression = expression.slice(0, -1);
      justEvaluated = false;

      render();
      return;
    }

    if (action === 'equals') {
      calculate();
      return;
    }

    if (value) {
      append(value);
    }
  });

  // --------------------------------------------------
  // Memory functions
  // --------------------------------------------------

  document
    .querySelectorAll('.memory-row button')
    .forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.action;

        try {
          if (action === 'mc') {
            memory = 0;

            render();
            toast('Memory cleared');
            return;
          }

          const current = expression
            ? evaluate(expression)
            : answer;

          if (action === 'mr') {
            if (justEvaluated) expression = '';

            expression += format(memory);
            justEvaluated = false;
          }

          if (action === 'mplus') {
            memory += current;
          }

          if (action === 'mminus') {
            memory -= current;
          }

          if (action === 'ms') {
            memory = current;
          }

          if (action === 'ans') {
            if (justEvaluated) expression = '';

            expression += 'ans';
            justEvaluated = false;
          }

          render();

          const messages = {
            mr: 'Memory recalled',
            mplus: 'Added to memory',
            mminus: 'Subtracted from memory',
            ms: 'Stored in memory',
            ans: 'Answer inserted'
          };

          toast(messages[action] || 'Memory updated');

        } catch (error) {
          toast(error.message);
        }
      });
    });

  // --------------------------------------------------
  // Angle mode
  // --------------------------------------------------

  $('angleBtn').addEventListener('click', () => {
    angleMode = angleMode === 'DEG'
      ? 'RAD'
      : 'DEG';

    $('angleBtn').textContent = angleMode;

    toast(`Angle mode: ${angleMode}`);
  });

  // --------------------------------------------------
  // Calculator modes
  // --------------------------------------------------

  document
    .querySelectorAll('.mode-tab')
    .forEach((button) => {
      button.addEventListener('click', () => {
        mode = button.dataset.mode;

        document
          .querySelectorAll('.mode-tab')
          .forEach((tab) => {
            tab.classList.toggle(
              'active',
              tab === button
            );
          });

        keypad.classList.toggle(
          'standard-mode',
          mode === 'standard'
        );
      });
    });

  // --------------------------------------------------
  // Calculation history
  // --------------------------------------------------

  function renderHistory() {
    const list = $('historyList');
    const count = $('historyCount');

    count.textContent = history.length;

    if (!history.length) {
      list.innerHTML = `
        <div class="empty-state">
          <span>↗</span>
          <b>No calculations yet</b>
          <small>Your recent work will appear here.</small>
        </div>
      `;

      return;
    }

    list.replaceChildren();

    history.forEach((item) => {
      const row = document.createElement('button');

      row.type = 'button';
      row.className = 'history-item';

      const exp = document.createElement('div');

      exp.className = 'history-expression';
      exp.textContent = item.source;

      const result = document.createElement('div');

      result.className = 'history-result';

      const value = document.createElement('span');

      value.textContent = item.result;

      const time = document.createElement('small');

      time.textContent = new Date(
        item.time
      ).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      });

      result.append(value, time);
      row.append(exp, result);

      row.addEventListener('click', () => {
        expression = item.source;
        justEvaluated = false;

        render();

        toast('Expression restored');
      });

      list.append(row);
    });
  }

  $('clearHistory').addEventListener('click', () => {
    history = [];

    save('calculus-history', history);

    renderHistory();

    toast('History cleared');
  });

  // --------------------------------------------------
  // Copy result
  // --------------------------------------------------

  $('copyBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(
        display.textContent
      );

      toast('Result copied to clipboard');

    } catch {
      toast('Clipboard access is unavailable');
    }
  });

  // --------------------------------------------------
  // Theme switch
  // --------------------------------------------------

  $('themeBtn').addEventListener('click', () => {
    document.body.classList.toggle('light');

    const light = document.body.classList.contains('light');

    save(
      'calculus-theme',
      light ? 'light' : 'dark'
    );

    $('themeBtn').textContent = light ? '☾' : '☼';

    drawGraph();
  });

  if (load('calculus-theme', 'dark') === 'light') {
    document.body.classList.add('light');

    $('themeBtn').textContent = '☾';
  }

  // --------------------------------------------------
  // Keyboard support
  // --------------------------------------------------

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const activeElement = document.activeElement;

    const isTyping =
      activeElement &&
      (
        activeElement.tagName === 'INPUT' ||
        activeElement.tagName === 'TEXTAREA'
      );

    if (isTyping) return;

    if (event.key === 'ArrowUp') {
      if (history[0]) {
        expression = history[0].source;
        justEvaluated = false;

        render();
      }

      return;
    }

    if (event.key === 'Enter' || event.key === '=') {
      event.preventDefault();

      calculate();
      return;
    }

    if (event.key === 'Escape') {
      expression = '';
      justEvaluated = false;

      render();
      return;
    }

    if (event.key === 'Backspace') {
      expression = expression.slice(0, -1);
      justEvaluated = false;

      render();
      return;
    }

    if (/^[0-9.]$/.test(event.key)) {
      append(event.key);
      return;
    }

    if ('+-*/^()%'.includes(event.key)) {
      const symbols = {
        '*': '×',
        '/': '÷',
        '-': '−'
      };

      append(symbols[event.key] || event.key);
    }
  });

  // --------------------------------------------------
  // Stopwatch
  // --------------------------------------------------

  let running = false;
  let startAt = 0;
  let elapsed = 0;
  let animationFrame = null;
  let laps = 0;

  const timerText = (milliseconds) => {
    const centiseconds =
      Math.floor(milliseconds / 10) % 100;

    const seconds =
      Math.floor(milliseconds / 1000) % 60;

    const minutes =
      Math.floor(milliseconds / 60000) % 60;

    const hours =
      Math.floor(milliseconds / 3600000);

    return (
      `${String(hours).padStart(2, '0')}:` +
      `${String(minutes).padStart(2, '0')}:` +
      `${String(seconds).padStart(2, '0')}` +
      `<span>.${String(centiseconds).padStart(2, '0')}</span>`
    );
  };

  function tick() {
    const milliseconds =
      elapsed + performance.now() - startAt;

    $('timerDisplay').innerHTML = timerText(milliseconds);

    if (running) {
      animationFrame = requestAnimationFrame(tick);
    }
  }

  $('timerStart').addEventListener('click', () => {
    if (!running) {
      running = true;
      startAt = performance.now();

      $('timerStart').textContent = 'PAUSE';
      $('timerLap').disabled = false;

      tick();

    } else {
      running = false;

      elapsed += performance.now() - startAt;

      cancelAnimationFrame(animationFrame);

      $('timerStart').textContent = 'RESUME';
    }
  });

  $('timerReset').addEventListener('click', () => {
    running = false;
    elapsed = 0;
    laps = 0;

    cancelAnimationFrame(animationFrame);

    $('timerDisplay').innerHTML = timerText(0);
    $('timerStart').textContent = 'START';
    $('timerLap').disabled = true;

    $('lapList').replaceChildren();
  });

  $('timerLap').addEventListener('click', () => {
    if (!running) return;

    laps++;

    const row = document.createElement('div');

    row.className = 'lap-row';

    const label = document.createElement('span');

    label.textContent =
      `LAP ${String(laps).padStart(2, '0')}`;

    const time = document.createElement('span');

    time.textContent = $('timerDisplay').textContent;

    row.append(label, time);

    $('lapList').prepend(row);
  });

  // --------------------------------------------------
  // Graph plotter
  // --------------------------------------------------

  const canvas = $('graphCanvas');
  const ctx = canvas.getContext('2d');

  let plot = {
    fn: 'sin(x)',
    min: -10,
    max: 10
  };

  function drawGraph() {
    const rect = canvas.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    const dpr = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const width = rect.width;
    const height = rect.height;

    const light = document.body.classList.contains('light');

    ctx.clearRect(0, 0, width, height);

    const padding = {
      left: 42,
      right: 16,
      top: 17,
      bottom: 28
    };

    const plotWidth =
      width - padding.left - padding.right;

    const plotHeight =
      height - padding.top - padding.bottom;

    const values = [];

    for (let i = 0; i <= plotWidth; i++) {
      const x =
        plot.min +
        (i / plotWidth) * (plot.max - plot.min);

      try {
        const y = evaluate(plot.fn, x);

        if (
          Number.isFinite(y) &&
          Math.abs(y) < 1e5
        ) {
          values.push(y);
        }
      } catch {
        // Skip invalid samples.
      }
    }

    if (!values.length) {
      $('graphError').textContent =
        'Unable to plot this expression.';

      return;
    }

    $('graphError').textContent = '';

    let minY = Math.min(...values);
    let maxY = Math.max(...values);

    if (minY === maxY) {
      minY -= 1;
      maxY += 1;
    }

    const verticalPadding =
      (maxY - minY) * 0.12;

    minY -= verticalPadding;
    maxY += verticalPadding;

    const X = (x) =>
      padding.left +
      ((x - plot.min) / (plot.max - plot.min)) *
        plotWidth;

    const Y = (y) =>
      padding.top +
      ((maxY - y) / (maxY - minY)) *
        plotHeight;

    // Grid

    ctx.strokeStyle = light
      ? '#d8e0ec'
      : '#25344c';

    ctx.lineWidth = 1;

    ctx.font = '9px DM Mono, monospace';

    ctx.fillStyle = light
      ? '#6c7b92'
      : '#7586a2';

    for (let i = 0; i <= 5; i++) {
      const x =
        padding.left + plotWidth * i / 5;

      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, padding.top + plotHeight);
      ctx.stroke();

      const label =
        plot.min +
        (plot.max - plot.min) * i / 5;

      ctx.fillText(
        Number(label.toFixed(2)).toString(),
        x - 10,
        height - 9
      );
    }

    for (let i = 0; i <= 4; i++) {
      const y =
        padding.top + plotHeight * i / 4;

      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + plotWidth, y);
      ctx.stroke();

      const label =
        maxY - (maxY - minY) * i / 4;

      ctx.fillText(
        label.toPrecision(3),
        4,
        y + 3
      );
    }

    // X and Y axes

    if (minY < 0 && maxY > 0) {
      ctx.strokeStyle = light
        ? '#8998ad'
        : '#52627b';

      ctx.beginPath();
      ctx.moveTo(padding.left, Y(0));
      ctx.lineTo(
        padding.left + plotWidth,
        Y(0)
      );
      ctx.stroke();
    }

    if (plot.min < 0 && plot.max > 0) {
      ctx.strokeStyle = light
        ? '#8998ad'
        : '#52627b';

      ctx.beginPath();
      ctx.moveTo(X(0), padding.top);
      ctx.lineTo(
        X(0),
        padding.top + plotHeight
      );
      ctx.stroke();
    }

    // Function curve

    ctx.beginPath();

    ctx.lineWidth = 2.3;

    ctx.strokeStyle = light
      ? '#4c8d20'
      : '#a5f06b';

    let started = false;

    for (let i = 0; i <= plotWidth; i++) {
      const x =
        plot.min +
        (i / plotWidth) * (plot.max - plot.min);

      let y;

      try {
        y = evaluate(plot.fn, x);
      } catch {
        started = false;
        continue;
      }

      if (
        !Number.isFinite(y) ||
        y < minY ||
        y > maxY
      ) {
        started = false;
        continue;
      }

      const px = X(x);
      const py = Y(y);

      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }

    ctx.stroke();
  }

  $('graphForm').addEventListener('submit', (event) => {
    event.preventDefault();

    const functionText =
      $('graphExpression').value.trim();

    const min = Number($('graphMin').value);
    const max = Number($('graphMax').value);

    if (
      !functionText ||
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      min >= max
    ) {
      $('graphError').textContent =
        'Enter a valid function and a minimum smaller than maximum.';

      return;
    }

    try {
      evaluate(functionText, (min + max) / 2);

      plot = {
        fn: functionText,
        min,
        max
      };

      drawGraph();

    } catch (error) {
      $('graphError').textContent = error.message;
    }
  });

  // --------------------------------------------------
  // Responsive graph redraw
  // --------------------------------------------------

  let resizeTimer;

  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);

    resizeTimer = setTimeout(drawGraph, 100);
  });

  // --------------------------------------------------
  // Initial setup
  // --------------------------------------------------

  render();
  renderHistory();
  drawGraph();

})();
