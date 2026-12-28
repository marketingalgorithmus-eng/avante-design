// Avante Lab: mascote da Hera. O pavão é a ave da deusa Hera; as penas abrem em leque e ele leva a logo no peito.
(() => {
  'use strict';
  const FRENTE = 'M15.6 2h7.6c1.2 0 2.2.6 2.8 1.7L39.4 29.1c.2.5-.1.9-.6.9H28.4c-1.4 0-2.6-.8-3.2-2L14.9 3.1c-.2-.5.1-1.1.7-1.1Z';
  const TRAS = 'M10.6 13.7h8.6L11.9 28.2c-.6 1.1-1.7 1.8-3 1.8H.9c-.5 0-.8-.5-.5-.9l8.3-14.1c.4-.8 1.1-1.3 1.9-1.3Z';
  let n = 0;
  const pena = (a, i, id) => `<g class="hp-pena" style="--a:${a}deg;--i:${i}"><path fill="url(#${id}p${i % 2})" d="M0 0C-10-20-17-46-14-62-12-74-6-79 0-79S12-74 14-62C17-46 10-20 0 0Z"/><path class="hp-haste" d="M0-10V-48"/><ellipse class="hp-olho1" cy="-61" rx="9" ry="10.5"/><ellipse class="hp-olho2" cy="-60" rx="6" ry="7.2"/><ellipse class="hp-olho3" cy="-59" rx="3" ry="3.800"/></g>`;
  // As penas de fora vêm primeiro, para as do meio ficarem por cima
  const LEQUE = [[-87, 0], [87, 8], [-65, 1], [65, 7], [-43, 2], [43, 6], [-21, 3], [21, 5], [0, 4]];
  function pavao(rosto) {
    const id = 'hp' + (++n);
    return `<svg class="hera-pavao" viewBox="${rosto ? '36 18 48 54' : '-22 -2 164 120'}" aria-hidden="true">
<defs>
<linearGradient id="${id}p0" x1="0" y1="0" x2="0" y2="1"><stop class="hp-g1"/><stop offset="1" class="hp-g2"/></linearGradient>
<linearGradient id="${id}p1" x1="0" y1="0" x2="0" y2="1"><stop class="hp-g3"/><stop offset="1" class="hp-g4"/></linearGradient>
<radialGradient id="${id}c" cx=".36" cy=".24" r=".9"><stop class="hp-c1"/><stop offset=".55" class="hp-c2"/><stop offset="1" class="hp-c3"/></radialGradient>
<radialGradient id="${id}b" cx=".4" cy=".2" r=".9"><stop class="hp-b1"/><stop offset="1" class="hp-b2"/></radialGradient>
</defs>
<g class="hp-cauda" transform="translate(60 80)">${rosto ? '' : LEQUE.map(([a, i]) => pena(a, i, id)).join('')}</g>
<g class="hp-pes"><ellipse cx="51" cy="113" rx="7" ry="3.6"/><ellipse cx="69" cy="113" rx="7" ry="3.6"/></g>
<path fill="url(#${id}c)" d="M60 62c15 0 24 14 24 28 0 15-11 23-24 23s-24-8-24-23c0-14 9-28 24-28Z"/>
<ellipse cx="60" cy="95" rx="15" ry="15.5" fill="url(#${id}b)"/>
<g class="hp-logo" transform="translate(51.2 88.5) scale(.44)"><path class="hp-l1" d="${FRENTE}"/><path class="hp-l2" d="${TRAS}"/></g>
<path class="hp-asa" fill="url(#${id}c)" d="M38 80c-6 3-10 12-8 20 1 4 6 4 8 0 3-5 5-14 0-20Z"/>
<path class="hp-asa hp-asa-dir" fill="url(#${id}c)" d="M82 80c6 3 10 12 8 20-1 4-6 4-8 0-3-5-5-14 0-20Z"/>
<g class="hp-crista"><path d="M60 34V23M55 35l-4.500-9.500M65 35l4.500-9.500"/><circle cx="60" cy="22" r="2.600"/><circle cx="50" cy="24.500" r="2.200"/><circle cx="70" cy="24.500" r="2.200"/></g>
<ellipse cx="60" cy="51" rx="21.500" ry="20" fill="url(#${id}c)"/>
<g transform="translate(60 51) scale(.9) translate(-60 -50)"><path fill="url(#${id}b)" d="M60 43c3-5 8-7 12-5.500 6 2 8.500 9 6 16-2.500 7.500-10 12.500-18 12.500s-15.500-5-18-12.500c-2.500-7 0-14 6-16 4-1.500 9 .5 12 5.500Z"/>
<g class="hp-olhos"><ellipse cx="50.500" cy="50" rx="3.700" ry="4.900"/><ellipse cx="69.500" cy="50" rx="3.700" ry="4.900"/><circle class="hp-luz" cx="51.800" cy="48" r="1.350"/><circle class="hp-luz" cx="70.800" cy="48" r="1.350"/></g>
<g class="hp-bochecha"><ellipse cx="45.500" cy="57" rx="3.600" ry="2.200"/><ellipse cx="74.500" cy="57" rx="3.600" ry="2.200"/></g>
<path class="hp-bico" d="M56.200 54.500c2.400-1.500 5.200-1.500 7.600 0 .7.500.7 1.200.2 1.900l-2.800 3.900c-.6.800-1.800.8-2.400 0L56 56.400c-.5-.7-.5-1.400.2-1.900Z"/></g>
</svg>`;
  }
  window.heraPavao = pavao;
  const aplicar = () => { for (const m of document.querySelectorAll('.hera-companion:not(:has(>.hera-pavao))')) m.insertAdjacentHTML('beforeend', pavao(!m.closest('.aerp-assistant-identity'))); };
  new MutationObserver(aplicar).observe(document.body, { childList: true, subtree: true }); aplicar();
})();
