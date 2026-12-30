// Кнопки и подсказки поверх карты.

const $ = (id) => document.getElementById(id);

export function createUi(build, { onCloseInfo }) {
  $('build').textContent = `сборка ${build}`;
  $('info-close').addEventListener('click', () => {
    $('info').hidden = true;
    onCloseInfo();
  });

  const standalone = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  // На iPhone браузер не умеет разворачивать страницу на весь экран.
  if (!document.documentElement.requestFullscreen || (standalone && !document.fullscreenElement)) {
    $('btn-full').hidden = true;
  }

  return {
    bind(actions) {
      for (const [id, action] of Object.entries(actions)) $(id).addEventListener('click', action);
    },
    setFps(fps) {
      $('fps').textContent = `${fps} кадр/с`;
    },
    setSeed(seed) {
      $('seed').textContent = `карта ${seed}`;
    },
    setReveal(on) {
      $('btn-reveal').textContent = on ? 'Вернуть туман' : 'Вся карта';
    },
    setUndo(possible) {
      $('btn-undo').hidden = !possible;
    },
    showInfo(title, text) {
      $('info-title').textContent = title;
      $('info-text').textContent = text;
      $('info').hidden = false;
    },
    hideInfo() {
      $('info').hidden = true;
    },
    /** Панель выбранного инструмента. */
    showTool({ name, hint, bad, action, turn, undo, danger }) {
      $('tool-name').textContent = name;
      $('tool-hint').textContent = hint;
      $('tool-hint').classList.toggle('bad', bad);
      $('tool-ok').hidden = !action;
      $('tool-ok').textContent = action ?? '';
      $('tool-ok').disabled = bad;
      $('tool-ok').classList.toggle('danger', !!danger);
      $('tool-rotate').hidden = !turn;
      $('tool-rotate').textContent = turn ?? '';
      $('tool-undo').hidden = !undo;
      $('tool').hidden = false;
    },
    hideTool() {
      $('tool').hidden = true;
    },
    /** Вопрос «да или нет». */
    confirm(text, yes) {
      $('confirm-text').textContent = text;
      $('confirm-yes').textContent = yes;
      $('confirm').hidden = false;
      return new Promise((resolve) => {
        const answer = (value) => () => {
          $('confirm').hidden = true;
          $('confirm-yes').onclick = $('confirm-no').onclick = null;
          resolve(value);
        };
        $('confirm-yes').onclick = answer(true);
        $('confirm-no').onclick = answer(false);
      });
    },
    ready() {
      $('loading').hidden = true;
    },
    fail(error) {
      $('loading').hidden = false;
      $('loading').textContent = `Не получилось запустить игру: ${error?.message ?? error}`;
    },
  };
}
