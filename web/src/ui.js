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
    showInfo(title, text) {
      $('info-title').textContent = title;
      $('info-text').textContent = text;
      $('info').hidden = false;
    },
    hideInfo() {
      $('info').hidden = true;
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
