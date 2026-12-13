# Calculus — Advanced Scientific Calculator

A responsive scientific calculator and math workspace built with vanilla HTML, CSS and JavaScript. Designed with a dark, focused interface and a lightweight client-side calculation engine.

## Features

- **Scientific calculator:** arithmetic, parentheses, powers, factorial, percentages, constants (`π`, `e`, `ans`), roots, logarithms, trigonometric and inverse trigonometric functions, hyperbolic functions, and common numeric utilities.
- **Safe expression parser:** expressions are tokenized and parsed locally. The app does not use `eval()` or `Function()` to execute user input.
- **Degree / radian modes:** switch angle units at any time.
- **Standard / scientific layouts:** hide advanced keys for a simpler keypad.
- **Memory controls:** MC, MR, M+, M− and MS.
- **Function plotter:** plot `f(x)` with adjustable x-range and automatic y-scaling.
- **Calculation history:** up to 40 recent calculations, persisted in local storage. Select an entry to restore its expression.
- **Stopwatch:** pause, resume, lap and reset, using elapsed-time tracking to minimize timer drift.
- **Keyboard support:** digits, operators, Enter, Escape, Backspace and ↑ hint (the last expression can be selected from history).
- **Responsive UI:** desktop, tablet and mobile layouts; light/dark theme preference is saved locally.
- **No framework or build step:** runs as a static website. Google Fonts are optional; system fonts remain as fallback.

## Supported expression syntax

| Type | Examples |
|---|---|
| Arithmetic | `12 + 5 * 3`, `(8 - 2) / 3` |
| Powers | `2^10`, `sqrt(81)`, `cbrt(27)` |
| Trigonometry | `sin(30)`, `asin(0.5)` (DEG by default) |
| Logs | `log(1000)`, `ln(e)` |
| Factorial / percent | `5!`, `25%` |
| Constants | `pi`, `e`, `ans` |
| Implicit multiplication | `2pi`, `3(4+1)` |
| Plotter | `sin(x)`, `x^2`, `log(abs(x))` |

Available functions: `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `sinh`, `cosh`, `tanh`, `sqrt`, `cbrt`, `abs`, `log`, `ln`, `exp`, `floor`, `ceil`, `round`, `sign`, `fact`.

## Run locally

1. Download or clone this repository.
2. Open `index.html` in a modern browser.
3. For a local web server, run `python -m http.server 8000` in the project directory and visit `http://localhost:8000`.

No package installation, API key, account or backend is required.

## Project structure

```text
Calculator_Pro-main/
├── index.html       # App structure and controls
├── style.css        # Responsive interface and themes
├── script.js        # Expression parser, calculator, plotter and stopwatch
├── favicon.svg      # App icon
├── README.md        # Documentation
├── LICENSE          # MIT license
└── screenshot/      # Original project screenshot
```

## Privacy

Calculations, theme selection and history stay in the browser's local storage. No calculation is sent to a server. Clipboard access is only used when the user presses the copy button. The optional Google Fonts connection only loads typography.

## License

MIT — see [LICENSE](./LICENSE).
