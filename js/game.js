const gameContainer = document.querySelector('#game');
const branchOrder = ['DGA', 'DGD', 'IGD', 'AFX', 'DEN'];
const scores = Object.fromEntries(branchOrder.map((branch) => [branch, 0]));
const selectedCareers = {};
const passportAnswers = {};
const sceneAnswers = {};
const pendingSceneAnswers = {};
const pendingDistrictSelections = {};
let answer52 = null;
const SOUND_STORAGE_KEY = 'imagineCitySoundEnabled';
let soundEnabled = readSoundPreference();
const backgroundMusic = new Audio('audio/bgm_main.mp3');
backgroundMusic.loop = true;
backgroundMusic.volume = 0.3;
backgroundMusic.preload = 'auto';
backgroundMusic.muted = !soundEnabled;
let audioContext = null;
let masterGain = null;
let soundEffectsGain = null;
let pageTransitionInProgress = false;
let newlyCompletedSceneId = null;
const svgNamespace = 'http://www.w3.org/2000/svg';
const cityBuildings = [
  [0, 30, 51], [30, 30, 69], [60, 29, 44], [89, 30, 91],
  [119, 30, 61], [149, 30, 76], [179, 30, 48], [209, 30, 101],
  [239, 30, 64], [269, 30, 83], [299, 30, 55], [329, 31, 72]
];

function rankBranches(branchScores, tieBreaker) {
  return [...branchOrder].sort((first, second) => {
    const scoreDifference = branchScores[second] - branchScores[first];
    if (scoreDifference !== 0) {
      return scoreDifference;
    }
    if (first === tieBreaker) {
      return -1;
    }
    if (second === tieBreaker) {
      return 1;
    }
    return branchOrder.indexOf(first) - branchOrder.indexOf(second);
  });
}

function calculateResult(branchScores, finalAnswer) {
  const ranking = rankBranches(branchScores, finalAnswer);
  return branchScores[ranking[0]] - branchScores[ranking[1]] <= 1
    ? ranking.slice(0, 2)
    : ranking.slice(0, 1);
}

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function readSoundPreference() {
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) !== 'false';
  } catch (error) {
    console.error('Unable to read sound preference:', error);
    return true;
  }
}

function saveSoundPreference() {
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, String(soundEnabled));
  } catch (error) {
    console.error('Unable to save sound preference:', error);
  }
}

function prefersReducedMotion() {
  return window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function createAudioGraph() {
  if (audioContext) {
    return true;
  }

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    console.error('Web Audio API is not supported in this browser.');
    return false;
  }

  try {
    const context = new AudioContextConstructor();
    const master = context.createGain();
    const effects = context.createGain();

    master.gain.value = soundEnabled ? 1 : 0;
    effects.gain.value = 0.22;

    effects.connect(master);
    master.connect(context.destination);

    audioContext = context;
    masterGain = master;
    soundEffectsGain = effects;
    return true;
  } catch (error) {
    console.error('Unable to initialize game audio:', error);
    return false;
  }
}

function playAudioTone(frequency, startTime, duration, volume, waveform, destination) {
  if (!audioContext || !soundEnabled || !destination) {
    return;
  }

  const oscillator = audioContext.createOscillator();
  const envelope = audioContext.createGain();
  const fadeIn = Math.min(0.025, duration / 4);
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(frequency, startTime);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.linearRampToValueAtTime(volume, startTime + fadeIn);
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(envelope);
  envelope.connect(destination);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.03);
}

function startGameAudio() {
  if (!soundEnabled) {
    return;
  }

  backgroundMusic.muted = false;
  if (backgroundMusic.paused) {
    backgroundMusic.play().catch((error) => {
      if (error.name !== 'AbortError') {
        console.error('Unable to play background music:', error);
      }
    });
  }

  if (!createAudioGraph()) {
    return;
  }

  audioContext.resume().then(() => {
    soundEffectsGain.gain.setValueAtTime(0.22, audioContext.currentTime);
  }).catch((error) => {
    console.error('Unable to resume sound effects:', error);
  });
}

function playSelectionSound() {
  if (!audioContext || !soundEffectsGain || !soundEnabled) {
    return;
  }
  const startTime = audioContext.currentTime;
  playAudioTone(784, startTime, 0.16, 0.11, 'sine', soundEffectsGain);
  playAudioTone(1046.5, startTime + 0.055, 0.24, 0.085, 'sine', soundEffectsGain);
}

function playConfirmationSound(isFinalScene = false) {
  if (!audioContext || !soundEffectsGain || !soundEnabled) {
    return;
  }
  const startTime = audioContext.currentTime;
  const notes = isFinalScene
    ? [[440, 0, 0.3, 0.11], [659.25, 0.09, 0.34, 0.12], [880, 0.18, 0.42, 0.1], [1318.5, 0.3, 0.55, 0.09]]
    : [[523.25, 0, 0.2, 0.1], [783.99, 0.08, 0.24, 0.12], [1046.5, 0.16, 0.32, 0.1]];
  notes.forEach(([frequency, offset, duration, volume]) => {
    playAudioTone(frequency, startTime + offset, duration, volume, 'sine', soundEffectsGain);
  });
}

function playButtonSound() {
  if (!audioContext || !soundEffectsGain || !soundEnabled) {
    return;
  }
  playAudioTone(660, audioContext.currentTime, 0.075, 0.09, 'sine', soundEffectsGain);
}

function createSoundIcon(isEnabled) {
  const icon = document.createElementNS(svgNamespace, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');

  const speaker = document.createElementNS(svgNamespace, 'path');
  speaker.setAttribute('d', 'M4 9v6h4l5 4V5L8 9H4z');
  speaker.setAttribute('fill', 'currentColor');
  icon.append(speaker);

  const soundMark = document.createElementNS(svgNamespace, 'path');
  soundMark.setAttribute('fill', 'none');
  soundMark.setAttribute('stroke', 'currentColor');
  soundMark.setAttribute('stroke-linecap', 'round');
  soundMark.setAttribute('stroke-width', '2');
  soundMark.setAttribute(
    'd',
    isEnabled ? 'M16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12' : 'm16 9 5 6m0-6-5 6'
  );
  icon.append(soundMark);
  return icon;
}

function updateSoundButton(button) {
  button.setAttribute('aria-label', soundEnabled ? 'ปิดเสียง' : 'เปิดเสียง');
  button.setAttribute('aria-pressed', String(soundEnabled));
  button.title = soundEnabled ? 'ปิดเสียง' : 'เปิดเสียง';
  button.replaceChildren(createSoundIcon(soundEnabled));
}

function setSoundEnabled(enabled) {
  soundEnabled = enabled;
  saveSoundPreference();
  backgroundMusic.muted = !soundEnabled;
  const button = gameContainer.querySelector('.sound-toggle');
  if (button) {
    updateSoundButton(button);
  }

  if (audioContext && masterGain) {
    masterGain.gain.setTargetAtTime(
      soundEnabled ? 1 : 0,
      audioContext.currentTime,
      0.08
    );
  }
  if (soundEnabled) {
    startGameAudio();
  } else {
    backgroundMusic.pause();
  }
}

function addFinalSceneSparkles(illustrationSpace) {
  if (prefersReducedMotion()) {
    return;
  }

  const sparkles = createElement('div', 'final-scene-sparkles');
  sparkles.setAttribute('aria-hidden', 'true');
  const positions = [
    ['12%', '58%'], ['24%', '76%'], ['29%', '55%'],
    ['72%', '70%'], ['84%', '56%'], ['91%', '78%']
  ];
  positions.forEach(([left, top], index) => {
    const sparkle = createElement('span', 'final-scene-sparkle');
    sparkle.style.left = left;
    sparkle.style.top = top;
    sparkle.style.animationDelay = `${index * 20}ms`;
    sparkles.append(sparkle);
  });
  illustrationSpace.append(sparkles);
}

function createCharacterImage(imageName, altText) {
  const image = createElement('img', 'character-image');
  image.src = `images/${imageName}.png`;
  image.alt = altText;
  return image;
}

function createLayeredCityIllustration(cityFile, foregroundFile, className) {
  const illustration = createElement('div', `scene-illustration ${className}`);
  illustration.setAttribute('aria-hidden', 'true');

  const city = createElement('img', 'scene-city-layer');
  city.src = `images/${cityFile}`;
  city.alt = '';

  const foreground = createElement('img', 'scene-foreground-layer');
  foreground.src = `images/${foregroundFile}`;
  foreground.alt = '';

  illustration.append(city, foreground);
  return illustration;
}

function createCityscape() {
  const city = document.createElementNS(svgNamespace, 'svg');
  city.setAttribute('class', 'city');
  city.setAttribute('viewBox', '0 0 360 112');
  city.setAttribute('role', 'img');
  city.setAttribute('aria-label', 'ภาพเมือง Imagine City');
  city.setAttribute('focusable', 'false');

  cityBuildings.forEach(([x, width, height], index) => {
    const branch = branchOrder[index % branchOrder.length];
    const y = 112 - height;
    const building = document.createElementNS(svgNamespace, 'rect');
    building.setAttribute('x', String(x));
    building.setAttribute('y', String(y));
    building.setAttribute('width', String(width));
    building.setAttribute('height', String(height));
    building.setAttribute('fill', `var(--${branch.toLowerCase()})`);
    building.setAttribute('rx', '2');
    city.append(building);

    for (let row = y + 9; row < 105; row += 15) {
      for (let column = x + 7; column < x + width - 5; column += 12) {
        const window = document.createElementNS(svgNamespace, 'rect');
        window.setAttribute('x', String(column));
        window.setAttribute('y', String(row));
        window.setAttribute('width', '4');
        window.setAttribute('height', '6');
        window.setAttribute('fill', 'var(--bg)');
        window.setAttribute('opacity', '0.55');
        city.append(window);
      }
    }
  });

  return city;
}

function updateCityProgress(data) {
  const totalScenes = data.flow.filter((step) => step.scored === true).length;
  const answeredScenes = Object.values(scores).reduce((total, score) => total + score, 0);
  const progress = totalScenes === 0 ? 0 : Math.min(answeredScenes / totalScenes, 1);
  const startColor = [0x45, 0x45, 0x4f];
  const middleColor = [0x77, 0x73, 0x86];
  const endColor = [0x58, 0x67, 0x7d];
  const middleScene = Math.ceil(totalScenes / 2);
  let fromColor = startColor;
  let toColor = middleColor;
  let segmentProgress = middleScene === 0 ? 0 : answeredScenes / middleScene;

  if (totalScenes > 0 && answeredScenes >= totalScenes) {
    fromColor = endColor;
    toColor = endColor;
    segmentProgress = 0;
  } else if (answeredScenes > middleScene) {
    fromColor = middleColor;
    toColor = endColor;
    segmentProgress = (answeredScenes - middleScene) / (totalScenes - middleScene);
  }

  const backgroundColor = fromColor.map((start, index) => {
    const channel = Math.round(start + (toColor[index] - start) * segmentProgress);
    return channel.toString(16).padStart(2, '0');
  }).join('');

  document.documentElement.style.setProperty('--bg', `#${backgroundColor}`);
  document.documentElement.style.setProperty('--progress', String(progress));
}

function addCityscape(screen) {
  const city = createCityscape();
  city.classList.add('is-entering');
  screen.prepend(city);
  requestAnimationFrame(() => city.classList.remove('is-entering'));
  return screen;
}

function setCurrentPage() {
  const pageElement = gameContainer.firstElementChild;
  if (pageElement) {
    pageElement.classList.add('game-page', 'is-entering');
    window.setTimeout(() => pageElement.classList.remove('is-entering'), 350);
  }

  const soundButton = createElement('button', 'sound-toggle');
  soundButton.type = 'button';
  updateSoundButton(soundButton);
  soundButton.addEventListener('click', () => setSoundEnabled(!soundEnabled));
  gameContainer.append(soundButton);
}

function transitionToPage(data, page) {
  const outgoingPage = gameContainer.firstElementChild;
  if (prefersReducedMotion() || !outgoingPage) {
    renderPage(data, page);
    return;
  }

  pageTransitionInProgress = true;
  outgoingPage.classList.remove('is-entering');
  outgoingPage.classList.add('is-leaving');
  outgoingPage.querySelectorAll('button, input, select, textarea').forEach((control) => {
    control.disabled = true;
  });
  window.setTimeout(() => {
    renderPage(data, page);
    pageTransitionInProgress = false;
  }, 200);
}

function navigateToPage(data, page) {
  if (pageTransitionInProgress) {
    return;
  }

  transitionToPage(data, page);
}

function renderPage(data, page) {
  if (page.type === 'start') {
    renderStartPage(data);
  } else if (page.type === 'intro') {
    renderIntro(data);
  } else if (page.type === 'step') {
    renderStep(data, page.stepIndex, page.districtIndex || 0);
  } else if (page.type === 'result') {
    renderResult(data);
  }
}

function showError(message) {
  const content = createElement('section', 'game-card');
  content.append(createElement('p', 'game-error', message));
  gameContainer.replaceChildren(addCityscape(content));
}

function renderStartPage(data) {
  updateCityProgress(data);
  gameContainer.classList.remove(
    'story-layout',
    'scene-one-one-layout',
    'passport-layout',
    'result-layout'
  );
  gameContainer.classList.add('start-layout');
  const startPage = createElement('section', 'start-page');
  const stars = createElement('div', 'start-stars');
  stars.setAttribute('aria-hidden', 'true');
  const starPositions = [
    ['8%', '22%', '#F6DB91'],
    ['17%', '68%', '#A99BCB'],
    ['26%', '38%', '#F6DB91'],
    ['38%', '14%', '#A99BCB'],
    ['48%', '70%', '#F6DB91'],
    ['59%', '28%', '#A99BCB'],
    ['69%', '62%', '#F6DB91'],
    ['78%', '16%', '#A99BCB'],
    ['88%', '45%', '#F6DB91'],
    ['95%', '74%', '#A99BCB'],
    ['4%', '52%', '#A99BCB'],
    ['31%', '84%', '#F6DB91'],
    ['73%', '89%', '#A99BCB'],
    ['98%', '58%', '#F6DB91']
  ];
  starPositions.forEach(([left, top, color], index) => {
    const star = createElement('span', 'start-star');
    star.style.left = left;
    star.style.top = top;
    star.style.backgroundColor = color;
    star.style.color = color;
    star.style.animationDelay = `${index * 0.21}s`;
    stars.append(star);
  });
  startPage.append(stars);

  const brand = createElement('div', 'start-brand');
  const logo = createElement('img', 'start-logo');
  logo.src = 'images/Logo%20Imagine%20City.png';
  logo.alt = data.intro.title;
  brand.append(logo);

  const tagline = data.intro.title.split(':').slice(1).join(':').trim();
  brand.append(createElement('h1', 'game-title start-tagline', tagline));
  startPage.append(brand);

  const city = createElement('img', 'start-city');
  city.src = 'images/city.png';
  city.alt = 'ภาพเมือง Imagine City';
  startPage.append(city);

  const startButton = createElement('button', 'game-button start-button', 'START');
  startButton.type = 'button';
  startButton.addEventListener('click', () => {
    startGameAudio();
    navigateToPage(data, { type: 'intro' });
  });
  startPage.append(startButton);

  gameContainer.replaceChildren(startPage);
  setCurrentPage();
}

function renderIntro(data) {
  updateCityProgress(data);
  gameContainer.classList.remove(
    'start-layout',
    'scene-one-one-layout',
    'passport-layout',
    'result-layout'
  );
  gameContainer.classList.add('story-layout');
  const intro = data.intro;
  const content = createElement('section', 'story-page');
  const storyCopy = createElement('div', 'story-copy');

  storyCopy.append(createElement('p', 'game-hook', intro.hook));

  intro.story.forEach((paragraph) => {
    storyCopy.append(createElement('p', 'game-story', paragraph));
  });

  intro.howToPlay.forEach((instruction) => {
    storyCopy.append(createElement('p', 'intro-emphasis', instruction));
  });
  content.append(storyCopy);

  const illustration = createLayeredCityIllustration(
    'city-01.png',
    'scene-01-foreground.png',
    'story-scene'
  );
  content.append(illustration);

  const nextButton = createElement('button', 'game-button start-button story-next', 'NEXT');
  nextButton.type = 'button';
  nextButton.addEventListener('click', () => navigateToPage(data, {
    type: 'step',
    stepIndex: 0
  }));
  content.append(nextButton);

  gameContainer.replaceChildren(content);
  setCurrentPage();
}

function renderProgress(data, stepIndex) {
  const scoredSteps = data.flow.filter((step) => step.scored === true);
  const visibleScoredSteps = data.flow
    .slice(0, stepIndex + 1)
    .filter((step) => step.scored === true);
  const answeredCount = visibleScoredSteps
    .filter((step) => Object.prototype.hasOwnProperty.call(sceneAnswers, step.id))
    .length;
  const progress = createElement('div', 'game-progress');
  progress.setAttribute('role', 'img');
  progress.setAttribute(
    'aria-label',
    `ความคืบหน้า ${answeredCount} จาก ${scoredSteps.length} ฉาก`
  );

  scoredSteps.forEach((step, index) => {
    const star = createElement(
      'span',
      index < answeredCount ? 'progress-star is-complete' : 'progress-star'
    );
    if (step.id === newlyCompletedSceneId) {
      star.classList.add('is-just-completed');
      newlyCompletedSceneId = null;
    }
    star.setAttribute('aria-hidden', 'true');
    progress.append(star);
  });

  return progress;
}

function shuffleOptions(options) {
  const shuffled = [...options];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}

function renderResult(data) {
  const resultBranches = calculateResult(scores, answer52);
  const isMixed = resultBranches.length === 2;
  const mixedKey = isMixed ? [...resultBranches].sort().join('+') : null;
  const resultTitle = isMixed
    ? data.mixed[mixedKey]
    : data.results[resultBranches[0]].title;

  if (isMixed && !resultTitle) {
    showError(`ไม่พบชื่อผลลัพธ์แบบผสม ${mixedKey}`);
    return;
  }

  gameContainer.classList.remove(
    'start-layout',
    'story-layout',
    'scene-one-one-layout',
    'passport-layout'
  );
  gameContainer.classList.add('result-layout');

  const content = createElement('section', 'game-card game-result-card');
  content.style.setProperty(
    '--result-primary',
    `var(--${resultBranches[0].toLowerCase()})`
  );
  if (isMixed) {
    content.style.setProperty(
      '--result-secondary',
      `var(--${resultBranches[1].toLowerCase()})`
    );
  }
  document.documentElement.style.setProperty('--progress', '1');

  content.append(createElement('h1', 'game-title result-title', resultTitle));

  const characters = createElement(
    'div',
    isMixed ? 'result-characters is-mixed' : 'result-characters'
  );
  resultBranches.forEach((branch) => {
    const image = createCharacterImage(branch, data.results[branch].title);
    image.classList.add('result-character-image');
    characters.append(image);
  });
  content.append(characters);

  const details = createElement('div', 'result-details');
  if (isMixed) {
    details.append(createElement('p', 'game-story result-mixed-intro', data.mixedIntro));
    resultBranches.forEach((branch) => {
      const result = data.results[branch];
      const branchDetails = createElement('section', 'result-branch-details');
      branchDetails.style.setProperty(
        '--result-branch-color',
        `var(--${branch.toLowerCase()})`
      );
      branchDetails.append(
        createElement('h2', 'game-title', result.title),
        createElement('p', 'game-story', result.text),
        createElement('p', 'game-story result-major', `เรียนได้ที่ สาขา ${result.major}`)
      );
      details.append(branchDetails);
    });
  } else {
    details.append(
      createElement('p', 'game-story result-description', data.results[resultBranches[0]].text)
    );
  }
  content.append(details);

  const careers = new Set(Object.values(selectedCareers));
  resultBranches.forEach((branch) => {
    data.results[branch].careers.forEach((career) => careers.add(career));
  });
  const careerList = createElement('ul', 'game-careers result-careers');
  careers.forEach((career) => {
    careerList.append(createElement('li', '', career));
  });
  content.append(careerList);

  if (!isMixed) {
    content.append(createElement(
      'p',
      'game-story result-major',
      `เรียนได้ที่ สาขา ${data.results[resultBranches[0]].major}`
    ));
  }

  const outro = createElement('div', 'result-outro');
  outro.append(
    createElement('p', 'game-story', data.outro.text),
    createElement('p', 'game-story', data.outro.cta)
  );
  content.append(outro);

  const restartButton = createElement('button', 'game-button', 'เล่นอีกครั้ง');
  restartButton.type = 'button';
  restartButton.addEventListener('click', () => {
    branchOrder.forEach((branch) => {
      scores[branch] = 0;
      delete selectedCareers[branch];
    });
    Object.keys(passportAnswers).forEach((fieldId) => {
      delete passportAnswers[fieldId];
    });
    Object.keys(sceneAnswers).forEach((sceneId) => {
      delete sceneAnswers[sceneId];
    });
    Object.keys(pendingSceneAnswers).forEach((sceneId) => {
      delete pendingSceneAnswers[sceneId];
    });
    Object.keys(pendingDistrictSelections).forEach((branch) => {
      delete pendingDistrictSelections[branch];
    });
    answer52 = null;
    newlyCompletedSceneId = null;
    transitionToPage(data, { type: 'start' });
  });
  content.append(restartButton);

  const sparkles = createElement('div', 'game-sparkles');
  sparkles.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < 7; index += 1) {
    const sparkle = createElement('span', 'game-sparkle');
    sparkle.style.left = `${10 + index * 13}%`;
    sparkle.style.animationDelay = `${index * 0.12}s`;
    sparkle.style.setProperty(
      '--sparkle-color',
      `var(--${resultBranches[index % resultBranches.length].toLowerCase()})`
    );
    sparkles.append(sparkle);
  }
  content.prepend(sparkles);
  gameContainer.replaceChildren(content);
  setCurrentPage();
}

function renderDistrictStep(data, stepIndex, content, districtIndex) {
  const ranking = rankBranches(scores);
  const shownBranches = [ranking[0]];
  if (scores[ranking[0]] - scores[ranking[1]] <= 1) {
    shownBranches.push(ranking[1]);
  }
  const missingBranch = shownBranches.find((branch) => !data.districts[branch]);
  if (missingBranch) {
    content.append(createElement('p', 'game-error', `ไม่พบข้อมูลย่าน ${missingBranch}`));
    return;
  }

  const branch = shownBranches[districtIndex];
  if (!branch) {
    content.append(createElement('p', 'game-error', 'ไม่พบข้อมูลย่านที่เลือก'));
    return;
  }

  const district = data.districts[branch];
  const districtSelections = new Map(
    [[branch, pendingDistrictSelections[branch] || selectedCareers[branch]]]
      .filter(([, career]) => district.options.some((option) => option.career === career))
  );
  content.append(renderProgress(data, stepIndex));
  content.append(createElement('p', 'game-story scene-one-two-lead', data.flow[stepIndex].text));
  content.append(createElement('h2', 'game-title district-title', district.name));
  content.append(createElement('p', 'game-story scene-one-two-lead', district.npc));

  const illustrationSpace = createElement(
    'div',
    'scene-illustration scene-one-two-placeholder'
  );
  illustrationSpace.setAttribute('aria-hidden', 'true');
  const illustration = createElement('img', 'scene-city-layer');
  illustration.src = `images/scene-08-${branch.toLowerCase()}.png`;
  illustration.alt = '';
  illustrationSpace.append(illustration);
  content.append(illustrationSpace);

  const confirmButton = createElement(
    'button',
    'game-button start-button answer-confirm-button',
    'ยืนยันคำตอบ'
  );
  confirmButton.type = 'button';
  confirmButton.disabled = districtSelections.size !== 1;
  confirmButton.addEventListener('click', () => {
    if (districtSelections.size !== 1) {
      return;
    }

    playConfirmationSound();
    const selectedCareer = districtSelections.get(branch);
    selectedCareers[branch] = selectedCareer;
    pendingDistrictSelections[branch] = selectedCareer;
    const nextDistrictIndex = districtIndex + 1;
    navigateToPage(
      data,
      nextDistrictIndex < shownBranches.length
        ? { type: 'step', stepIndex, districtIndex: nextDistrictIndex }
        : { type: 'step', stepIndex: stepIndex + 1 }
    );
  });

  const options = createElement('div', 'game-options');
  const optionButtons = [];
  district.options.forEach((option) => {
    const optionButton = createElement('button', 'game-button game-option', option.text);
    optionButton.type = 'button';
    const isSelected = districtSelections.get(branch) === option.career;
    optionButton.setAttribute('aria-pressed', String(isSelected));
    if (isSelected) {
      optionButton.classList.add('is-selected');
    }
    optionButtons.push({ button: optionButton, career: option.career });
    optionButton.addEventListener('click', () => {
      districtSelections.set(branch, option.career);
      pendingDistrictSelections[branch] = option.career;
      optionButtons.forEach(({ button, career }) => {
        const selected = career === option.career;
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', String(selected));
      });
      confirmButton.disabled = districtSelections.size !== 1;
    });
    options.append(optionButton);
  });
  content.append(options, confirmButton);
}

function renderPassportStep(data, stepIndex, content) {
  content.classList.add('game-passport-page');
  content.append(createElement('h1', 'game-title game-passport-title', data.flow[stepIndex].title));
  content.append(createElement('p', 'game-story game-passport-description', data.flow[stepIndex].text));

  const city = createElement('img', 'passport-city-illustration');
  city.src = 'images/city-01.png';
  city.alt = '';
  content.append(city);

  const form = createElement('form', 'game-passport-form');
  form.addEventListener('submit', (event) => event.preventDefault());

  data.passport.fields.forEach((field) => {
    if (field.type === 'text') {
      const label = createElement('label', 'game-passport-label', field.label);
      label.htmlFor = `passport-${field.id}`;
      const input = document.createElement('input');
      input.className = 'game-passport-input';
      input.id = `passport-${field.id}`;
      input.name = field.id;
      input.type = 'text';
      input.autocomplete = 'off';
      if (typeof passportAnswers[field.id] === 'string') {
        input.value = passportAnswers[field.id];
      }
      input.addEventListener('input', () => {
        if (input.value) {
          passportAnswers[field.id] = input.value;
        } else {
          delete passportAnswers[field.id];
        }
      });
      const fieldContainer = createElement('div', 'game-passport-field');
      fieldContainer.append(label, input);
      form.append(fieldContainer);
      return;
    }

    if (field.type === 'single' || field.type === 'multi') {
      const group = document.createElement('fieldset');
      group.classList.add('game-passport-group');
      const legend = createElement('legend', 'game-passport-question', field.label);
      group.append(legend);

      const controls = [];
      field.options.forEach((option, optionIndex) => {
        const optionLabel = createElement('label', 'game-passport-option');
        const input = document.createElement('input');
        input.className = 'game-passport-control';
        input.type = field.type === 'single' ? 'radio' : 'checkbox';
        input.name = field.type === 'single' ? field.id : `${field.id}[]`;
        input.value = option;
        input.id = `passport-${field.id}-${optionIndex}`;
        const savedAnswer = passportAnswers[field.id];
        input.checked = field.type === 'single'
          ? savedAnswer === option
          : Array.isArray(savedAnswer) && savedAnswer.includes(option);
        optionLabel.classList.toggle('is-selected', input.checked);
        optionLabel.htmlFor = input.id;
        optionLabel.append(input, document.createTextNode(` ${option}`));
        group.append(optionLabel);
        controls.push(input);

        input.addEventListener('change', () => {
          if (field.type === 'single') {
            if (input.checked) {
              passportAnswers[field.id] = input.value;
            }
            controls.forEach((control) => {
              control.closest('.game-passport-option')
                .classList.toggle('is-selected', control.checked);
            });
            return;
          }

          const selected = controls.filter((control) => control.checked);
          if (field.max && selected.length > field.max) {
            input.checked = false;
            optionLabel.classList.remove('is-selected');
            return;
          }

          controls.forEach((control) => {
            control.closest('.game-passport-option')
              .classList.toggle('is-selected', control.checked);
          });
          if (selected.length > 0) {
            passportAnswers[field.id] = selected.map((control) => control.value);
          } else {
            delete passportAnswers[field.id];
          }

          if (field.max) {
            const atLimit = selected.length >= field.max;
            controls.forEach((control) => {
              control.disabled = atLimit && !control.checked;
              control.closest('.game-passport-option')
                .classList.toggle('is-disabled', control.disabled);
            });
          }
        });
      });

      if (field.type === 'multi' && field.max) {
        const atLimit = controls.filter((control) => control.checked).length >= field.max;
        controls.forEach((control) => {
          control.disabled = atLimit && !control.checked;
          control.closest('.game-passport-option')
            .classList.toggle('is-disabled', control.disabled);
        });
      }

      form.append(group);
    }
  });

  const actions = createElement('div', 'game-passport-actions');
  const skipButton = createElement('button', 'game-button game-passport-skip', 'ข้าม');
  skipButton.type = 'button';
  skipButton.addEventListener('click', () => navigateToPage(data, {
    type: 'step',
    stepIndex: stepIndex + 1
  }));
  const continueButton = createElement(
    'button',
    'game-button start-button answer-confirm-button',
    'ไปต่อ'
  );
  continueButton.type = 'button';
  continueButton.addEventListener('click', () => navigateToPage(data, {
    type: 'step',
    stepIndex: stepIndex + 1
  }));
  actions.append(skipButton, continueButton);
  form.append(actions);
  content.append(form);
}

function renderStep(data, stepIndex, districtIndex = 0) {
  gameContainer.classList.remove(
    'start-layout',
    'story-layout',
    'scene-one-one-layout',
    'passport-layout',
    'result-layout'
  );
  const step = data.flow[stepIndex];
  if (!step) {
    renderResult(data);
    return;
  }

  const content = createElement('section', 'game-card');
  const isFirstScene = step.type === 'scene' && step.id === '1.1';
  const isDistrictStep = step.type === 'district';
  const isPassportStep = step.type === 'passport';
  if (isPassportStep) {
    gameContainer.classList.add('passport-layout');
  }
  const usesSharedIllustratedLayout = step.type === 'scene'
    && ['1.2', '1.3', '2.1', '2.2', '2.3', 'gate', '4.1', '4.2', '5.1', '5.2'].includes(step.id);
  const usesIllustratedLayout = isFirstScene || usesSharedIllustratedLayout || isDistrictStep;
  if (usesIllustratedLayout) {
    gameContainer.classList.add('scene-one-one-layout');
    content.classList.add(isFirstScene ? 'game-scene-one-one' : 'game-scene-one-two');
  }

  if (step.type === 'chapter') {
    content.append(createElement('h1', 'game-title', step.title));
    content.append(createElement('p', 'game-story', step.text));
    const nextButton = createElement('button', 'game-button', 'ไปต่อ');
    nextButton.type = 'button';
    nextButton.addEventListener('click', () => navigateToPage(data, {
      type: 'step',
      stepIndex: stepIndex + 1
    }));
    content.append(nextButton);
  } else if (step.type === 'scene') {
    content.append(renderProgress(data, stepIndex));
    if (isFirstScene) {
      content.append(createElement('p', 'game-story scene-one-one-lead', step.text));
      content.append(createElement('p', 'scene-one-one-dialogue', step.dialogue));
      content.append(createElement('p', 'scene-one-one-question', step.question));
      const illustration = createLayeredCityIllustration(
        'city-02.png',
        'scene-02-foreground.png',
        'scene-one-one-image'
      );
      content.append(illustration);
    } else if (usesSharedIllustratedLayout) {
      let storyText = step.text;
      if (step.id === '2.1') {
        const chapterTwo = data.flow.find((flowStep) => (
          flowStep.type === 'chapter' && flowStep.id === 'ch2'
        ));
        if (!chapterTwo) {
          showError('ไม่พบเนื้อเรื่องบทที่ 2');
          return;
        }
        storyText = `${chapterTwo.text} ${step.text}`;
      } else if (step.id === '4.1') {
        const chapterFour = data.flow.find((flowStep) => (
          flowStep.type === 'chapter' && flowStep.id === 'ch4'
        ));
        if (!chapterFour) {
          showError('ไม่พบเนื้อเรื่องบทที่ 4');
          return;
        }
        storyText = `${chapterFour.text} ${step.text}`;
      } else if (step.id === '5.1') {
        const chapterFive = data.flow.find((flowStep) => (
          flowStep.type === 'chapter' && flowStep.id === 'ch5'
        ));
        if (!chapterFive) {
          showError('ไม่พบเนื้อเรื่องบทที่ 5');
          return;
        }
        storyText = `${chapterFive.text} ${step.text}`;
      }
      content.append(createElement('p', 'game-story scene-one-two-lead', storyText));
      const illustrationSpace = createElement(
        'div',
        'scene-illustration scene-one-two-placeholder'
      );
      illustrationSpace.setAttribute('aria-hidden', 'true');
      const usesCityColorRestoration = ['1.3', '2.1', '2.3', 'gate', '4.1', '5.1'].includes(step.id);
      if (step.id === '2.2') {
        const characterScene = createElement('img', 'scene-two-two-base');
        characterScene.src = 'images/scene-06.png';
        characterScene.alt = '';

        const mutedChild = createElement('img', 'scene-two-two-muted-child');
        mutedChild.src = 'images/scene-06.png';
        mutedChild.alt = '';
        illustrationSpace.append(characterScene, mutedChild);
      } else if (step.id === '4.2') {
        const characterScene = createElement('img', 'scene-four-two-base');
        characterScene.src = 'images/scene-11.png';
        characterScene.alt = '';

        const mutedFriends = createElement('img', 'scene-four-two-muted-friends');
        mutedFriends.src = 'images/scene-11.png';
        mutedFriends.alt = '';
        illustrationSpace.append(characterScene, mutedFriends);
      } else if (step.id === '5.2') {
        const scene = createElement('img', 'scene-final-scene-base');
        scene.src = 'images/scene-13.png';
        scene.alt = '';

        const leftCity = createElement('img', 'scene-final-city-left');
        leftCity.src = 'images/scene-13.png';
        leftCity.alt = '';

        const rightCity = createElement('img', 'scene-final-city-right');
        rightCity.src = 'images/scene-13.png';
        rightCity.alt = '';
        illustrationSpace.append(scene, leftCity, rightCity);
      } else {
        const sceneImages = {
          '1.2': 'scene-03.png',
          '1.3': 'scene-04.png',
          '2.1': 'scene-05.png',
          '2.3': 'scene-07.png',
          gate: 'scene-09.png',
          '4.1': 'scene-10.png',
          '5.1': 'scene-12.png'
        };
        const illustration = createElement(
          'img',
          usesCityColorRestoration ? 'scene-city-layer' : 'scene-one-two-image'
        );
        illustration.src = `images/${sceneImages[step.id]}`;
        illustration.alt = '';
        illustrationSpace.append(illustration);
      }
      content.append(illustrationSpace);
    } else {
      content.append(createElement('h1', 'game-title', step.title));
      content.append(createElement('p', 'game-story', step.text));
    }

    const options = createElement('div', 'game-options');
    const optionButtons = [];
    const showDebug = new URLSearchParams(window.location.search).get('debug') === '1';
    shuffleOptions(step.options).forEach((option) => {
      const optionButton = createElement('button', 'game-button game-option', option.text);
      optionButton.type = 'button';
      const isSelected = pendingSceneAnswers[step.id] === option.branch;
      optionButton.setAttribute('aria-pressed', String(isSelected));
      if (isSelected) {
        optionButton.classList.add('is-selected');
      }
      optionButtons.push({ button: optionButton, branch: option.branch });
      if (showDebug) {
        optionButton.append(document.createTextNode(' '));
        const branchCode = createElement('small', 'game-branch-code', option.branch);
        branchCode.style.fontSize = '0.75em';
        optionButton.append(branchCode);
      }
      optionButton.addEventListener('click', () => {
        pendingSceneAnswers[step.id] = option.branch;
        optionButtons.forEach(({ button, branch }) => {
          const selected = branch === option.branch;
          button.classList.toggle('is-selected', selected);
          button.setAttribute('aria-pressed', String(selected));
        });
        confirmButton.disabled = false;
      });
      options.append(optionButton);
    });

    const confirmButton = createElement(
      'button',
      'game-button start-button answer-confirm-button',
      'ยืนยันคำตอบ'
    );
    confirmButton.type = 'button';
    confirmButton.disabled = !pendingSceneAnswers[step.id];
    confirmButton.addEventListener('click', () => {
      const selectedBranch = pendingSceneAnswers[step.id];
      if (!selectedBranch) {
        return;
      }

      playConfirmationSound(step.id === '5.2');
      optionButtons.forEach(({ button }) => {
        button.disabled = true;
      });
      confirmButton.disabled = true;

      if (step.scored === true) {
        if (!Object.prototype.hasOwnProperty.call(scores, selectedBranch)) {
          showError(`ไม่พบรหัสสาขา ${selectedBranch}`);
          return;
        }

        const previousBranch = sceneAnswers[step.id];
        if (previousBranch !== selectedBranch) {
          if (previousBranch && Object.prototype.hasOwnProperty.call(scores, previousBranch)) {
            scores[previousBranch] = Math.max(0, scores[previousBranch] - 1);
          }
          scores[selectedBranch] += 1;
        }
        if (step.id === '5.2') {
          answer52 = selectedBranch;
        }
        updateCityProgress(data);
      }

      sceneAnswers[step.id] = selectedBranch;
      if (step.scored === true) {
        newlyCompletedSceneId = step.id;
      }
      const nextStep = data.flow[stepIndex + 1];
      const nextStepIndex = nextStep
        && nextStep.type === 'chapter'
        && ['ch2', 'ch4', 'ch5'].includes(nextStep.id)
        ? stepIndex + 2
        : stepIndex + 1;
      if (step.id === '5.2') {
        const totalScoredSteps = data.flow.filter((flowStep) => flowStep.scored === true).length;
        const progress = content.querySelector('.game-progress');
        progress.querySelectorAll('.progress-star').forEach((star) => {
          star.classList.add('is-complete');
        });
        if (progress.lastElementChild) {
          progress.lastElementChild.classList.add('is-just-completed');
        }
        newlyCompletedSceneId = null;
        const illustrationSpace = content.querySelector('.scene-one-two-placeholder');
        if (illustrationSpace) {
          addFinalSceneSparkles(illustrationSpace);
        }
        progress.setAttribute(
          'aria-label',
          `ความคืบหน้า ${totalScoredSteps} จาก ${totalScoredSteps} ฉาก`
        );

        const continueToNextPage = () => {
          navigateToPage(data, { type: 'step', stepIndex: nextStepIndex });
        };
        if (prefersReducedMotion()) {
          window.requestAnimationFrame(continueToNextPage);
        } else {
          window.setTimeout(continueToNextPage, 600);
        }
        return;
      }
      navigateToPage(data, { type: 'step', stepIndex: nextStepIndex });
    });
    content.append(options, confirmButton);
  } else if (step.type === 'district') {
    renderDistrictStep(data, stepIndex, content, districtIndex);
  } else if (step.type === 'passport') {
    renderPassportStep(data, stepIndex, content);
  } else {
    showError('ยังไม่รองรับฉากประเภทนี้');
    return;
  }

  gameContainer.replaceChildren(
    usesIllustratedLayout || isPassportStep ? content : addCityscape(content)
  );
  setCurrentPage();
}

function addButtonSparkles(button) {
  if (prefersReducedMotion()) {
    return;
  }

  const bounds = button.getBoundingClientRect();
  const burst = createElement('span', 'button-sparkle-burst');
  burst.setAttribute('aria-hidden', 'true');
  burst.style.left = `${bounds.left + bounds.width / 2}px`;
  burst.style.top = `${bounds.top + bounds.height / 2}px`;

  const sparkles = [
    [-36, -28, 12, '#F6DB91'],
    [-2, -42, 10, '#FFF1D6'],
    [39, -25, 16, '#FFF1D6'],
    [-40, 18, 18, '#F6DB91'],
    [2, 40, 14, '#F6DB91'],
    [40, 27, 11, '#FFF1D6']
  ];
  sparkles.forEach(([x, y, size, color], index) => {
    const sparkle = createElement('span', 'button-sparkle');
    sparkle.style.setProperty('--sparkle-x', `${x}px`);
    sparkle.style.setProperty('--sparkle-y', `${y}px`);
    sparkle.style.setProperty('--sparkle-size', `${size}px`);
    sparkle.style.setProperty('--sparkle-color', color);
    sparkle.style.animationDelay = `${index * 20}ms`;
    burst.append(sparkle);
  });

  document.body.append(burst);
  window.setTimeout(() => burst.remove(), 950);
}

gameContainer.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const button = target ? target.closest('button') : null;
  if (!button) {
    return;
  }

  const isSparkleButton = button.classList.contains('game-option')
    || button.classList.contains('story-next')
    || (
      button.classList.contains('start-button')
      && !button.classList.contains('answer-confirm-button')
    );
  if (isSparkleButton) {
    addButtonSparkles(button);
  }
}, true);

gameContainer.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const button = target ? target.closest('button') : null;
  if (!button) {
    return;
  }

  if (button.classList.contains('game-option')) {
    playSelectionSound();
  } else if (!button.classList.contains('answer-confirm-button')) {
    playButtonSound();
  }
});

function initializeCursorGlow() {
  const supportsMouseHover = window.matchMedia
    && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!supportsMouseHover || prefersReducedMotion()) {
    return;
  }

  const glow = createElement('div', 'cursor-glow');
  glow.setAttribute('aria-hidden', 'true');
  document.body.append(glow);

  let x = 0;
  let y = 0;
  let frameId = 0;
  let pointerInside = false;

  function hideGlow() {
    pointerInside = false;
    if (frameId) {
      window.cancelAnimationFrame(frameId);
      frameId = 0;
    }
    glow.classList.remove('is-visible');
  }

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') {
      return;
    }

    pointerInside = true;
    x = event.clientX;
    y = event.clientY;
    if (frameId) {
      return;
    }

    frameId = window.requestAnimationFrame(() => {
      frameId = 0;
      if (!pointerInside) {
        return;
      }

      glow.style.setProperty('--cursor-x', `${x}px`);
      glow.style.setProperty('--cursor-y', `${y}px`);
      glow.classList.add('is-visible');
    });
  }, { passive: true });

  window.addEventListener('pointerout', (event) => {
    if (event.pointerType === 'mouse' && !event.relatedTarget) {
      hideGlow();
    }
  });
  window.addEventListener('blur', hideGlow);
}

async function loadGame() {
  try {
    const response = await fetch('data/scenes.json');
    if (!response.ok) {
      throw new Error(`โหลดข้อมูลเกมไม่สำเร็จ (${response.status})`);
    }

    const data = await response.json();
    renderStartPage(data);
  } catch (error) {
    console.error('Unable to load game data:', error);
    showError('โหลดเกมไม่สำเร็จ กรุณาเปิดเว็บผ่าน Live Server');
  }
}

initializeCursorGlow();
loadGame();
