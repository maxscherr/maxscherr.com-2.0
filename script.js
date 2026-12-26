// maxscherr.com
//
// Two modes:
//   Form (default)  - shuffled justified grid.
//   Lost form       - items float around with zero-gravity physics (Matter.js) over a
//                     color-cycling background. Opening then closing an item makes it
//                     disappear; clearing everything triggers the easter egg.
// Clicking any item focuses it (photos zoom, films play, essays open).

const gallery = document.querySelector('.gallery');
const overlay = document.getElementById('overlay');
const returnBtn = document.getElementById('return-btn');
const easterEggMsg = document.getElementById('easter-egg-msg');
const socialBtns = document.querySelectorAll('.social-btn');

const GRID_GAP = 12; // must match .grid-container gap in style.css
const DISCO_COLORS = ['#FF5733', '#33FF57', '#3357FF', '#FF33A1', '#FF8F33', '#33FFF5', '#8F33FF', '#F533FF', '#FFF533'];
const GREETINGS = ['welcome', 'hi', 'hello', 'sup', 'ayo', 'privetiki', 'oi'];

let engine, runner, walls = [];
let discoInterval;
let resizeTimeout;
let isFormMode = true;       // mirrors the button: "Lose Form" shown => form mode
let isEasterEggReady = false;

const randomBetween = (min, max) => Math.random() * (max - min) + min;
const randomItem = (list) => list[Math.floor(Math.random() * list.length)];
const randomHsl = (lightness = 50) => `hsl(${Math.random() * 360}, 70%, ${lightness}%)`;
const isGridMode = () => gallery.classList.contains('return-to-form');


// ---------------------------------------------------------------------------
// 1. BUILD THE GALLERY FROM content.js
// ---------------------------------------------------------------------------

function el(tag, className, props = {}) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return Object.assign(node, props);
}

// Each essay has its own link: maxscherr.com/#<file name without .txt>
function essaySlug(file) {
    return file.split('/').pop().replace(/\.txt$/, '');
}

function buildItem(entry) {
    const item = el('div', 'item');

    if (entry.type === 'photo') {
        item.append(el('img', '', { src: entry.src, alt: 'Artwork' }));
        item.addEventListener('click', () => focusMe(item));
    } else if (entry.type === 'film') {
        item.classList.add('film-item');
        item.dataset.videoSrc = entry.video;
        item.append(el('img', 'thumbnail', { src: entry.thumb }), el('div', 'video-container'));
        item.addEventListener('click', () => loadFilm(item));
    } else if (entry.type === 'essay') {
        const box = el('div', 'essay-box');
        box.append(
            el('h2', 'essay-title', { textContent: `"${entry.title}"` }),
            el('p', 'essay-content'),
        );
        item.append(box);
        item.dataset.essay = essaySlug(entry.file);
        item.addEventListener('click', () => loadEssay(item, entry.file));
    }

    if (entry.caption) item.append(el('div', 'caption', { textContent: entry.caption }));
    return item;
}

CONTENT.forEach(entry => gallery.append(buildItem(entry)));


// ---------------------------------------------------------------------------
// 2. STARTUP: greeting screen, favicon, initial grid
// ---------------------------------------------------------------------------

const loadingScreen = document.getElementById('loading-screen');

function hasVisited() {
    try { return sessionStorage.getItem('hasVisited'); } catch (e) { return null; }
}

// First visit in this browser session: show a random greeting until the page loads.
if (!hasVisited()) {
    loadingScreen.classList.remove('hidden');
    loadingScreen.innerText = randomItem(GREETINGS);
    loadingScreen.style.color = randomHsl();
}

function drawRandomFavicon() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const shape = randomItem(['circle', 'square', 'triangle', 'rectangle']);
    ctx.fillStyle = randomHsl();

    if (shape === 'circle') {
        ctx.beginPath();
        ctx.arc(32, 32, 30, 0, Math.PI * 2);
        ctx.fill();
    } else if (shape === 'square') {
        ctx.fillRect(4, 4, 56, 56);
    } else if (shape === 'rectangle') {
        ctx.fillRect(4, 16, 56, 32);
    } else {
        ctx.beginPath();
        ctx.moveTo(32, 4);
        ctx.lineTo(60, 60);
        ctx.lineTo(4, 60);
        ctx.closePath();
        ctx.fill();
    }

    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
        link = el('link', '', { rel: 'icon' });
        document.head.appendChild(link);
    }
    link.href = canvas.toDataURL();
}

window.addEventListener('load', () => {
    const linkedEssay = location.hash.slice(1); // read before arrangeGrid clears it
    drawRandomFavicon();
    arrangeGrid();
    if (linkedEssay) openEssayFromLink(linkedEssay);
    randomizeButtonColors();
    setupSocialButtons();

    if (!loadingScreen.classList.contains('hidden')) {
        loadingScreen.style.opacity = '0';
        setTimeout(() => loadingScreen.classList.add('hidden'), 500);
        try { sessionStorage.setItem('hasVisited', 'true'); } catch (e) { /* private mode */ }
    }
});

returnBtn.addEventListener('click', toggleLayout);
window.addEventListener('hashchange', () => openEssayFromLink(location.hash.slice(1)));
overlay.addEventListener('click', () => closeAll());

window.addEventListener('resize', () => {
    // Don't re-layout while something is open (prevents a background flash)
    if (document.querySelector('.is-focused')) return;

    if (isGridMode()) {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(calculateJustifiedLayout, 50);
    } else {
        updatePhysicsBounds();
    }
});


// ---------------------------------------------------------------------------
// 3. OPENING ITEMS: films, essays, focus/close
// ---------------------------------------------------------------------------

function loadFilm(item) {
    if (item.classList.contains('is-focused')) return;

    const videoUrl = item.dataset.videoSrc;
    if (!videoUrl) return;

    focusMe(item);

    const container = item.querySelector('.video-container');
    container.innerHTML = '';

    const video = el('video', '', { id: 'active-video', controls: true, autoplay: true, playsInline: true });
    video.style.width = '100%';
    video.style.height = 'auto';
    container.appendChild(video);

    const isHls = videoUrl.endsWith('.m3u8');
    if (isHls && window.Hls && Hls.isSupported()) {
        const hls = new Hls({ startFragPrefetch: true, enableWorker: true });
        hls.loadSource(videoUrl);
        hls.attachMedia(video);
        video.hls = hls; // kept for cleanup in closeAll
        hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
    } else {
        // Safari plays HLS natively; anything else is a plain video file
        video.src = videoUrl;
        video.play().catch(() => {});
    }

    // Clicking the player controls shouldn't close the item
    video.addEventListener('click', e => e.stopPropagation());

    item.querySelector('.thumbnail').style.display = 'none';
    container.style.display = 'block';
}

async function loadEssay(item, filePath) {
    if (item.classList.contains('is-focused')) return;

    const content = item.querySelector('.essay-content');
    if (content.innerText === '') {
        try {
            const response = await fetch(filePath);
            content.innerText = await response.text();
        } catch (e) {
            content.innerText = 'Error loading text.';
        }
    }
    focusMe(item);
    history.replaceState(null, '', '#' + item.dataset.essay);
}

function openEssayFromLink(slug) {
    const item = slug && Array.from(gallery.querySelectorAll('.item')).find(i => i.dataset.essay === decodeURIComponent(slug));
    if (item) item.click();
}

function findBody(element) {
    if (!engine) return null;
    return Matter.Composite.allBodies(engine.world).find(b => b.plugin && b.plugin.domElement === element);
}

function focusMe(item) {
    if (item.classList.contains('is-focused')) {
        closeAll();
        return;
    }

    // FLIP animation: record where the item starts...
    const firstRect = item.getBoundingClientRect();

    // ...hold its spot in the grid so the layout doesn't jump...
    const placeholder = el('div', 'grid-placeholder');
    placeholder.style.width = item.offsetWidth + 'px';
    placeholder.style.height = item.offsetHeight + 'px';
    placeholder.style.flex = '0 0 auto';
    item.parentNode.insertBefore(placeholder, item);
    item._placeholder = placeholder;

    closeAll(item);

    // ...move it to its focused position...
    item.classList.add('is-focused');
    overlay.classList.add('active');
    document.querySelectorAll('.social-btn, #return-btn').forEach(b => b.style.opacity = '0.15');

    const media = item.querySelector('img, video, .thumbnail');
    if (media) {
        media.style.removeProperty('height');
        media.style.removeProperty('width');
    }
    const essayBox = item.querySelector('.essay-box');
    if (essayBox) {
        essayBox.style.removeProperty('height');
        essayBox.style.removeProperty('width');
    }

    // ...and animate from the start position to there.
    const lastRect = item.getBoundingClientRect();
    const dx = firstRect.left - lastRect.left;
    const dy = firstRect.top - lastRect.top;
    const sw = firstRect.width / lastRect.width;
    const sh = firstRect.height / lastRect.height;

    // Freeze its physics body while it's open
    const body = findBody(item);
    if (body) Matter.Body.setStatic(body, true);

    item.animate([
        { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sw}, ${sh})`, borderRadius: '0px' },
        { transformOrigin: 'top left', transform: 'none', borderRadius: '0px' },
    ], {
        duration: 400,
        easing: 'cubic-bezier(0.2, 0, 0.2, 1)',
        fill: 'both',
    });
}

function closeAll(except = null) {
    const isDiscoMode = !isGridMode();

    document.querySelectorAll('.item').forEach(item => {
        if (item === except) return;

        const wasFocused = item.classList.contains('is-focused');

        // Release the transform held by the focus animation
        item.getAnimations().forEach(anim => anim.cancel());
        item.classList.remove('is-focused');

        if (item._placeholder) {
            item._placeholder.remove();
            item._placeholder = null;
        }

        if (isDiscoMode) {
            const body = findBody(item);
            if (body && wasFocused) {
                // Closing an opened item in lost-form mode makes it disappear
                Matter.Composite.remove(engine.world, body);
                item.style.display = 'none';
            } else if (body) {
                Matter.Body.setStatic(body, false);
            }
        }

        // Films go back to their GIF and the player is torn down
        if (item.classList.contains('film-item')) {
            const container = item.querySelector('.video-container');
            const video = container.querySelector('video');
            if (video) {
                video.pause();
                if (video.hls) video.hls.destroy();
            }
            container.innerHTML = '';
            container.style.display = 'none';
            item.querySelector('.thumbnail').style.display = 'block';
        }
    });

    overlay.classList.remove('active');
    // Drop the essay link from the address bar once nothing's open
    if (location.hash && !(except && except.dataset.essay)) history.replaceState(null, '', location.pathname + location.search);
    document.querySelectorAll('.social-btn, #return-btn').forEach(b => b.style.opacity = '');

    checkEasterEgg();

    // Focusing strips the grid sizes, so put them back
    if (isGridMode()) calculateJustifiedLayout();
}


// ---------------------------------------------------------------------------
// 4. SWITCHING MODES
// ---------------------------------------------------------------------------

function toggleLayout() {
    // Easter egg finale: the button itself disappears
    if (isEasterEggReady) {
        returnBtn.style.display = 'none';
        easterEggMsg.innerText = 'you did it! email me and say so';
        return;
    }

    randomizeButtonColors();
    if (isFormMode) {
        loseForm();
        returnBtn.innerText = 'Return to Form';
    } else {
        arrangeGrid();
        returnBtn.innerText = 'Lose Form';
    }
    isFormMode = !isFormMode;
}

// Triadic color scheme: three hues 120° apart for Instagram / center button / email
function randomizeButtonColors() {
    const baseHue = Math.floor(Math.random() * 360);
    const hsl = (h) => `hsl(${h}, 70%, 45%)`;
    document.getElementById('insta-btn').style.backgroundColor = hsl(baseHue);
    returnBtn.style.backgroundColor = hsl((baseHue + 120) % 360);
    document.getElementById('email-btn').style.backgroundColor = hsl((baseHue + 240) % 360);
}

function startDiscoMode() {
    clearInterval(discoInterval);
    document.body.style.backgroundColor = randomItem(DISCO_COLORS);
    discoInterval = setInterval(() => {
        document.body.style.transition = 'background-color 1.5s ease';
        document.body.style.backgroundColor = randomItem(DISCO_COLORS);
    }, 1500);
}

function stopDiscoMode() {
    clearInterval(discoInterval);
    document.body.style.transition = 'background-color 0.5s ease';
    document.body.style.backgroundColor = '#ffffff';
    easterEggMsg.classList.remove('visible');
    isEasterEggReady = false;
}

function arrangeGrid() {
    stopDiscoMode();

    if (runner) Matter.Runner.stop(runner);
    if (engine) {
        Matter.World.clear(engine.world);
        Matter.Engine.clear(engine);
    }
    walls = [];

    closeAll();

    socialBtns.forEach(btn => {
        btn.classList.remove('floating');
        ['position', 'top', 'left', 'transform', 'zIndex', 'opacity', 'display'].forEach(p => btn.style[p] = '');
    });

    // Pull items out of any previous grid so it can be re-shuffled
    const oldGrid = gallery.querySelector('.grid-container');
    if (oldGrid) {
        oldGrid.querySelectorAll('.item').forEach(i => gallery.appendChild(i));
        oldGrid.remove();
    }

    const items = Array.from(gallery.querySelectorAll('.item'));
    for (let i = items.length - 1; i > 0; i--) { // Fisher-Yates shuffle
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }

    const grid = el('div', 'grid-container');
    gallery.appendChild(grid);
    gallery.classList.add('return-to-form');

    items.forEach(item => {
        item.style.removeProperty('top');
        item.style.removeProperty('left');
        item.style.removeProperty('transform');
        item.style.opacity = '';
        item.style.display = '';
        item.classList.remove('is-focused');

        const media = item.querySelector('img, video, .thumbnail');
        if (media) {
            media.style.removeProperty('height');
            media.style.removeProperty('width');
        }
        const essayBox = item.querySelector('.essay-box');
        if (essayBox) essayBox.style.removeProperty('height');

        grid.appendChild(item);
    });

    // Lay out now, and again once every image knows its size
    calculateJustifiedLayout();
    const pending = Array.from(document.images).filter(img => !img.complete);
    Promise.all(pending.map(img => new Promise(resolve => { img.onload = img.onerror = resolve; })))
        .then(calculateJustifiedLayout);
}

// With lots of work on the site, full-size items fill the screen and can't move.
// Shrink them all evenly so together they cover about LOST_FILL of the screen.
const LOST_FILL = 0.22;      // share of the screen the items should cover
const LOST_MIN_SCALE = 0.4;  // never smaller than this, so things stay readable

function fitItemsToScreen() {
    gallery.style.setProperty('--lost-scale', 1);
    void gallery.offsetWidth; // force reflow so sizes are measured at full size

    const items = Array.from(gallery.querySelectorAll('.item'));
    const itemsArea = items.reduce((sum, item) => sum + item.offsetWidth * item.offsetHeight, 0);
    const screenArea = window.innerWidth * window.innerHeight;
    if (!itemsArea) return;

    const scale = Math.min(1, Math.max(LOST_MIN_SCALE, Math.sqrt(LOST_FILL * screenArea / itemsArea)));
    gallery.style.setProperty('--lost-scale', scale.toFixed(3));
    void gallery.offsetWidth; // reflow again so physics bodies get the new sizes
}

function loseForm() {
    startDiscoMode();
    closeAll();
    if (!isGridMode()) return;

    socialBtns.forEach(btn => btn.classList.add('floating'));

    const grid = gallery.querySelector('.grid-container');
    if (grid) {
        grid.querySelectorAll('.item').forEach(item => {
            gallery.appendChild(item);

            const media = item.querySelector('img, video, .thumbnail');
            if (media) {
                media.style.removeProperty('max-height');
                media.style.removeProperty('width');
                media.style.height = 'auto';
            }
            const essayBox = item.querySelector('.essay-box');
            if (essayBox) essayBox.style.height = 'auto';
        });
        grid.remove();
    }

    gallery.classList.remove('return-to-form');
    fitItemsToScreen();
    startPhysics();
}


// ---------------------------------------------------------------------------
// 5. GRID LAYOUT (justified rows with randomized heights)
// ---------------------------------------------------------------------------

function calculateJustifiedLayout() {
    if (!isGridMode()) return;
    const grid = gallery.querySelector('.grid-container');
    if (!grid) return;

    const items = Array.from(grid.children);
    const containerWidth = grid.clientWidth;

    let row = [];
    let aspectSum = 0;
    let targetRowHeight = 250;

    items.forEach((item, index) => {
        let aspectRatio = 1;
        const media = item.querySelector('img, video, .thumbnail');
        const essay = item.querySelector('.essay-box');

        if (media && media.naturalWidth > 0) {
            aspectRatio = media.naturalWidth / media.naturalHeight;
        } else if (essay) {
            aspectRatio = (essay.scrollWidth + 100) / 250;
        }

        row.push(item);
        aspectSum += aspectRatio;

        // Vertical artwork pushes its row much taller so it reads large
        if (aspectRatio < 0.95 && targetRowHeight < 600) targetRowHeight = 600;

        const totalGap = (row.length - 1) * GRID_GAP;
        const isLast = index === items.length - 1;

        if (targetRowHeight * aspectSum + totalGap >= containerWidth || isLast) {
            // Height that makes this row exactly fill the width
            let height = (containerWidth - totalGap) / aspectSum;
            if (height > 700) height = 700;
            if (isLast && height > targetRowHeight) height = targetRowHeight; // don't blow up the last row

            row.forEach(rowItem => {
                const m = rowItem.querySelector('img, video, .thumbnail');
                if (m) {
                    m.style.height = `${height}px`;
                    m.style.width = 'auto';
                }
                const eb = rowItem.querySelector('.essay-box');
                if (eb) eb.style.height = `${height}px`;
            });

            row = [];
            aspectSum = 0;
            targetRowHeight = Math.floor(randomBetween(180, 321)); // 180–320px for variety
        }
    });
}


// ---------------------------------------------------------------------------
// 6. PHYSICS (lost-form mode)
// ---------------------------------------------------------------------------

const WALL_THICKNESS = 1000; // thick walls so fast items can't tunnel through
const WALL_OPTIONS = { isStatic: true, friction: 0, frictionStatic: 0, restitution: 1.0 };

function makeWalls(width, height) {
    const t = WALL_THICKNESS;
    return [
        Matter.Bodies.rectangle(width / 2, -t / 2, width + t * 2, t, WALL_OPTIONS),          // top
        Matter.Bodies.rectangle(width / 2, height + t / 2, width + t * 2, t, WALL_OPTIONS), // bottom
        Matter.Bodies.rectangle(width + t / 2, height / 2, t, height + t * 2, WALL_OPTIONS), // right
        Matter.Bodies.rectangle(-t / 2, height / 2, t, height + t * 2, WALL_OPTIONS),        // left
    ];
}

function randomVelocity(scale) {
    return { x: (Math.random() - 0.5) * scale, y: (Math.random() - 0.5) * scale };
}

function startPhysics() {
    const { Engine, Runner, Bodies, Composite, Events, Body } = Matter;

    engine = Engine.create();
    engine.world.gravity.x = 0;
    engine.world.gravity.y = 0;
    runner = Runner.create();

    const width = window.innerWidth;
    const height = window.innerHeight;

    walls = makeWalls(width, height);
    Composite.add(engine.world, walls);

    document.querySelectorAll('.item, .social-btn.floating').forEach(item => {
        const w = item.offsetWidth;
        const h = item.offsetHeight;

        // Keep the whole (rotating) item on screen: use half its diagonal plus padding
        const margin = Math.sqrt(w * w + h * h) / 2 + 25;
        const minX = margin, maxX = width - margin;
        const minY = margin, maxY = height - margin;

        // Falls back to the center if the item is bigger than the screen
        const x = minX > maxX ? width / 2 : randomBetween(minX, maxX);
        const y = minY > maxY ? height / 2 : randomBetween(minY, maxY);

        item.style.position = 'absolute';
        item.style.left = '0';
        item.style.top = '0';
        item.style.transition = 'none';
        item.style.opacity = '1';
        if (item.classList.contains('social-btn')) item.style.zIndex = '60';

        const body = Bodies.rectangle(x, y, w, h, {
            restitution: 1.0, // perfectly bouncy
            friction: 0,
            frictionAir: 0,   // keeps moving forever
            angle: Math.random() * Math.PI * 2,
            plugin: { domElement: item },
        });
        Body.setVelocity(body, randomVelocity(8));
        Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.05);
        Composite.add(engine.world, body);
    });

    Runner.run(runner, engine);
    Events.on(engine, 'afterUpdate', syncDomToPhysics);
}

const EDGE_ZONE = 100;    // px from an edge that counts as "near the edge"
const STUCK_SPEED = 0.5;  // slower than this counts as stuck
const STUCK_FRAMES = 30;  // ~0.5s stuck before it gets a kick

// Every physics tick: move each element to match its body, and rescue stuck bodies
function syncDomToPhysics() {
    if (isGridMode()) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    Matter.Composite.allBodies(engine.world).forEach(body => {
        const el = body.plugin && body.plugin.domElement;
        if (!el) return;

        const { x, y } = body.position;
        const speed = Math.hypot(body.velocity.x, body.velocity.y);

        // A frozen body whose item isn't open shouldn't stay frozen
        if (body.isStatic && !el.classList.contains('is-focused')) {
            Matter.Body.setStatic(body, false);
            Matter.Body.setSleeping(body, false);
            // If it ended up off-screen, put it back near the center
            if (x < 50 || x > width - 50 || y < 50 || y > height - 50) {
                Matter.Body.setPosition(body, { x: width / 2 + (Math.random() - 0.5) * 100, y: height / 2 + (Math.random() - 0.5) * 100 });
                Matter.Body.setVelocity(body, randomVelocity(8));
            }
        }
        if (body.isStatic) return;

        const nearLeft = x < EDGE_ZONE;
        const nearRight = x > width - EDGE_ZONE;
        const nearTop = y < EDGE_ZONE;
        const nearBottom = y > height - EDGE_ZONE;

        if (speed < STUCK_SPEED) {
            body.stuckFrames = (body.stuckFrames || 0) + 1;
            if (body.stuckFrames > STUCK_FRAMES) {
                // Kick it, biased away from whichever edges it's against
                let kickX = (Math.random() - 0.5) * 10;
                let kickY = (Math.random() - 0.5) * 10;
                if (nearLeft) kickX = Math.abs(kickX) + 3;
                if (nearRight) kickX = -Math.abs(kickX) - 3;
                if (nearTop) kickY = Math.abs(kickY) + 3;
                if (nearBottom) kickY = -Math.abs(kickY) - 3;
                Matter.Body.setVelocity(body, { x: kickX, y: kickY });
                Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.1);
                body.stuckFrames = 0;
            }
        } else {
            body.stuckFrames = 0;
        }

        if (el.classList.contains('is-focused')) {
            body.stuckFrames = 0;
            return;
        }

        el.style.transform = `translate(${x - el.offsetWidth / 2}px, ${y - el.offsetHeight / 2}px) rotate(${body.angle}rad)`;
    });
}

// Rebuild the walls on resize and pull anything outside back in
function updatePhysicsBounds() {
    if (!engine) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const pad = 50;

    if (walls.length) Matter.Composite.remove(engine.world, walls);
    walls = makeWalls(width, height);
    Matter.Composite.add(engine.world, walls);

    Matter.Composite.allBodies(engine.world).forEach(body => {
        if (body.isStatic) return;

        const x = Math.min(Math.max(body.position.x, pad), width - pad);
        const y = Math.min(Math.max(body.position.y, pad), height - pad);
        if (x === body.position.x && y === body.position.y) return;

        Matter.Body.setPosition(body, { x, y });
        Matter.Body.setSleeping(body, false);
        if (body.speed < 0.5) Matter.Body.setVelocity(body, randomVelocity(5));
    });
}


// ---------------------------------------------------------------------------
// 7. SOCIAL BUTTONS & EASTER EGG
// ---------------------------------------------------------------------------

function setupSocialButtons() {
    socialBtns.forEach(btn => {
        const isFloating = () => btn.classList.contains('floating');

        // In lost-form mode, clicking a button makes it disappear instead of following the link
        btn.addEventListener('click', e => {
            if (!isFloating()) return;
            e.preventDefault();
            btn.style.display = 'none';
            const body = findBody(btn);
            if (body) Matter.Composite.remove(engine.world, body);
            checkEasterEgg();
        });

        // Pause on hover/touch to make it easier to click
        const freeze = () => {
            const body = isFloating() && findBody(btn);
            if (body) Matter.Body.setStatic(body, true);
        };
        const unfreeze = () => {
            const body = isFloating() && btn.style.display !== 'none' && findBody(btn);
            if (!body) return;
            Matter.Body.setStatic(body, false);
            Matter.Body.setSleeping(body, false);
            Matter.Body.setVelocity(body, randomVelocity(4));
        };

        btn.addEventListener('mouseenter', freeze);
        btn.addEventListener('touchstart', freeze, { passive: true });
        btn.addEventListener('mouseleave', unfreeze);
        btn.addEventListener('touchend', unfreeze);
    });
}

// Everything cleared in lost-form mode => "congrats"
function checkEasterEgg() {
    if (isGridMode()) return;

    const anythingLeft = [...document.querySelectorAll('.item, .social-btn')]
        .some(node => node.style.display !== 'none');
    if (anythingLeft) return;

    isEasterEggReady = true;
    easterEggMsg.innerText = 'congrats';
    easterEggMsg.classList.add('visible');
    easterEggMsg.style.zIndex = '9999';
    returnBtn.style.display = 'block';
}
